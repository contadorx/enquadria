import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase-server";
import { createAdminClient } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * O endpoint único da aba Negócio.
 *
 * Um POST com `{ acao, ... }` em vez de sete rotas — o app inteiro conversa
 * assim (ver /api/analise, /api/laudo), e concentrar aqui deixa o guard num
 * lugar só: quem decide se você é dono da plataforma é o SERVIDOR, sempre.
 */

async function guard() {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { supabase, ok: false as const };
  const { data: perfil } = await supabase
    .from("profiles")
    .select("is_superadmin")
    .eq("id", user.id)
    .maybeSingle();
  return { supabase, ok: !!(perfil as { is_superadmin?: boolean } | null)?.is_superadmin };
}

/** Para escrever em tabelas com RLS por escritório (assinaturas, tenants). */
function dbEscrita(supabase: ReturnType<typeof createClient>) {
  return createAdminClient() ?? supabase;
}

const brl = (c: number) =>
  ((Number(c) || 0) / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL", minimumFractionDigits: 2 });

export async function POST(req: Request) {
  const { supabase, ok } = await guard();
  if (!ok) return NextResponse.json({ erro: "acesso restrito ao dono da plataforma" }, { status: 403 });

  let corpo: Record<string, unknown>;
  try {
    corpo = await req.json();
  } catch {
    return NextResponse.json({ erro: "corpo inválido" }, { status: 400 });
  }

  const acao = String(corpo.acao || "");

  switch (acao) {
    // ─────────────────────────────────────────────────────── configuração
    case "config": {
      const chave = String(corpo.chave || "");
      const valor = corpo.valor;
      if (!chave || valor === undefined) return NextResponse.json({ erro: "chave e valor" }, { status: 400 });
      /**
       * MERGE, NÃO SUBSTITUIÇÃO — e isto religava e-mail sozinho.
       *
       * A tela manda `{...base, campo}`, com `base` congelado no render. Quem
       * desligava "Réguas ligadas" e em seguida ajustava "Limite por execução"
       * mandava o `base` ANTIGO junto — com `ativas: true` — e o upsert
       * gravava o objeto inteiro. As réguas voltavam a ligar, o checkbox na
       * tela continuava desmarcado (estado local), aparecia o ✓ verde, e o
       * cron voltava a disparar para a base. Bastava dar foco e sair de um
       * campo para reverter a decisão anterior.
       *
       * Mesclando com o que está no banco, cada campo só muda quando é ele que
       * está sendo salvo.
       */
      const { data: atual } = await supabase
        .from("plataforma_config").select("valor").eq("chave", chave).maybeSingle();
      const anterior = ((atual as { valor?: Record<string, unknown> } | null)?.valor ?? {}) as Record<string, unknown>;
      const mesclado =
        valor && typeof valor === "object" && !Array.isArray(valor)
          ? { ...anterior, ...(valor as Record<string, unknown>) }
          : valor;

      const { error } = await supabase
        .from("plataforma_config")
        .upsert({ chave, valor: mesclado, atualizado_em: new Date().toISOString() }, { onConflict: "chave" });
      if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
      return NextResponse.json({ ok: true });
    }

    // ──────────────────────────────────────────────────────────── réguas
    case "salvar_regua": {
      const chave = String(corpo.chave || "");
      if (!chave) return NextResponse.json({ erro: "regra inválida" }, { status: 400 });
      const patch: Record<string, unknown> = { atualizado_em: new Date().toISOString() };
      for (const c of ["ativa", "dias", "assunto", "corpo"]) if (corpo[c] !== undefined) patch[c] = corpo[c];
      if (patch.assunto !== undefined && !String(patch.assunto).trim())
        return NextResponse.json({ erro: "o assunto não pode ficar vazio" }, { status: 400 });
      if (patch.corpo !== undefined && !String(patch.corpo).trim())
        return NextResponse.json({ erro: "o corpo não pode ficar vazio" }, { status: 400 });

      const { error } = await supabase.from("plataforma_reguas").update(patch).eq("chave", chave);
      if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
      return NextResponse.json({ ok: true });
    }

    case "testar_regua": {
      const chave = String(corpo.chave || "");
      const para = String(corpo.para || "");
      if (!para.includes("@")) return NextResponse.json({ erro: "informe um e-mail válido" }, { status: 400 });

      const { data: r } = await supabase
        .from("plataforma_reguas").select("chave, nome, assunto, corpo").eq("chave", chave).maybeSingle();
      if (!r) return NextResponse.json({ erro: "regra não encontrada" }, { status: 404 });

      const { aplicar, htmlRegua, APP_URL } = await import("@/lib/reguas");
      const exemplo = {
        nome: "Oliveira",
        escritorio: "Oliveira Contabilidade",
        plano: "PRO",
        valor: "R$ 47,00",
        vencimento: new Date(Date.now() + 3 * 86_400_000).toLocaleDateString("pt-BR"),
        dias: 3,
        empresas: 143,
        faixa_a: 19,
        laudos: 2,
        restantes: 0,
        link_pagamento: "https://exemplo.asaas.com/i/000000000000",
        link_app: APP_URL,
        link_planos: `${APP_URL}/painel/planos`,
        link_carteira: `${APP_URL}/painel`,
      };

      const rr = r as { nome: string; assunto: string; corpo: string };
      const assunto = `[TESTE] ${aplicar(rr.assunto, exemplo)}`;
      const corpoTexto =
        aplicar(rr.corpo, exemplo) +
        `\n\n—\nTeste da régua "${rr.nome}". Os dados acima são fictícios.`;

      const { enviarEmail } = await import("@/lib/email");
      const envio = await enviarEmail({ para, assunto, html: htmlRegua(corpoTexto) });
      if (!envio.enviado) return NextResponse.json({ erro: envio.motivo || "falha no envio" }, { status: 502 });

      await supabase.from("plataforma_envios").insert({
        tenant_id: null, regra: chave, chave_unica: `teste:${chave}:${Date.now()}`,
        para, assunto, status: "teste",
      });
      return NextResponse.json({ ok: true });
    }

    case "liberar_reenvio": {
      const chave = String(corpo.chave_unica || "");
      if (!chave) return NextResponse.json({ erro: "chave" }, { status: 400 });
      const { error } = await supabase.from("plataforma_envios").delete().eq("chave_unica", chave);
      if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
      return NextResponse.json({ ok: true });
    }

    /**
     * FORÇAR O CRON — o mesmo código que roda sozinho, com o dedo.
     *
     * "Enviar agora" (abaixo) chama só as réguas. O cron faz mais três coisas:
     * conta as assinaturas vencidas, respeita a trava de horário comercial e
     * tira a foto da receita. Duas execuções com nomes parecidos e
     * comportamentos diferentes é como se investiga o problema errado.
     *
     * `forcar` atravessa a trava de horário. É o que o botão usa às 22h, e o
     * nome admite que está passando por cima de uma regra — o resultado diz
     * "envio FORÇADO fora do horário comercial", para o batimento não mentir
     * depois.
     *
     * Reparar que aqui NÃO se exige CRON_SECRET: quem autoriza é o guard de
     * superadmin no topo desta rota. O segredo existe para a porta pública do
     * Vercel, não para quem já está logado como dono da plataforma.
     */
    case "rodar_cron": {
      const { rodarCronNegocio } = await import("@/lib/cron-negocio");
      const db = dbEscrita(supabase);
      const r = await rodarCronNegocio(db, {
        simular: corpo.simular === true,
        forcar: corpo.forcar === true,
      });
      return NextResponse.json(r);
    }

    case "rodar_reguas": {
      const simular = corpo.simular === true;
      const { executarReguas } = await import("@/lib/reguas");
      const db = dbEscrita(supabase);
      const r = await executarReguas(db, { simular });

      /* o MESMO batimento que o cron grava: rodar à mão pela tela também é
         execução, e o painel precisa refletir isso na hora */
      await db.from("plataforma_config").upsert(
        {
          chave: "reguas_execucao",
          valor: {
            em: new Date().toISOString(),
            modo: simular ? "teste pela tela (nada foi enviado)" : "envio manual pela tela",
            planejados: r.planejados,
            enviados: r.enviados,
            travados: r.semEmail,
            erros: r.erros.slice(0, 3),
          },
          descricao: "Última execução do motor de réguas — diagnóstico do painel de e-mails.",
        },
        { onConflict: "chave" }
      );

      return NextResponse.json({
        ok: true,
        planejados: r.planejados,
        enviados: r.enviados,
        semEmail: r.semEmail,
        erros: r.erros.slice(0, 5),
        lista: simular ? r.lista.slice(0, 60).map((e) => ({
          escritorio: e.escritorio, regra: e.nome_regra, motivo: e.motivo, para: e.para, assunto: e.assunto,
        })) : undefined,
      });
    }

    /**
     * ═════════════════════════════════════════════════════════════════════
     * APAGAR UMA CONTA — em dois passos, e o primeiro não apaga nada.
     *
     * `previa_exclusao` é um ENSAIO: pergunta ao banco exatamente o que o
     * delete faria e devolve as contagens, os avisos e os impedimentos. É a
     * MESMA função que a exclusão chama depois, de propósito — se a prévia e a
     * exclusão fossem dois códigos, o dia em que divergissem seria o dia em
     * que a tela mostraria uma coisa e o banco faria outra.
     *
     * Reparar que a RPC é chamada com a sessão do usuário, NÃO com a chave de
     * serviço. Parece detalhe e não é: a trava "esta é a sua própria conta"
     * depende de `auth.uid()`, e para a service role `auth.uid()` é NULL. Com
     * o cliente admin, essa trava sumiria em silêncio — o mesmo mecanismo que
     * derrubou o cron das réguas em 0042. A função é SECURITY DEFINER, então
     * ela não precisa de service role para escrever.
     * ═════════════════════════════════════════════════════════════════════
     */
    case "previa_exclusao": {
      const tenantId = String(corpo.tenant_id || "");
      if (!tenantId) return NextResponse.json({ erro: "tenant_id" }, { status: 400 });
      const { data, error } = await supabase.rpc("previa_exclusao_conta", { p_tenant: tenantId });
      if (error) {
        return NextResponse.json(
          {
            erro: /does not exist|not find|schema cache/i.test(error.message)
              ? "A migration 0045 ainda não foi rodada neste banco."
              : error.message,
          },
          { status: 500 }
        );
      }
      /* O bloco do gateway saiu em 04/12/2026 (A2): a prévia lia as
         assinaturas e mostrava o que seria cancelado no Asaas. Sem cobrança
         não há o que cancelar. O que a prévia faz continua sendo o que
         importa — perguntar ao banco, com a MESMA função que a exclusão
         chama, o que o delete faria. */
      return NextResponse.json({ ok: true, ...(data as object) });
    }

    case "excluir_conta": {
      const tenantId = String(corpo.tenant_id || "");
      const confirmacao = typeof corpo.confirmacao === "string" ? corpo.confirmacao : "";
      const motivo = typeof corpo.motivo === "string" && corpo.motivo.trim() ? corpo.motivo.trim() : null;
      if (!tenantId) return NextResponse.json({ erro: "tenant_id" }, { status: 400 });

      /* o banco confere o nome, as três recusas e grava a auditoria na mesma
         transação do delete. Aqui não se repete nenhuma dessas regras: regra
         repetida é regra que um dia diverge. */
      /**
       * A ETAPA DO GATEWAY SAIU EM 04/12/2026 (A2), e vale registrar o que ela
       * protegia, porque a proteção deixou de ser necessária e não de ser
       * verdadeira.
       *
       * Antes de apagar, a rota cancelava as cobranças no Asaas e PARAVA a
       * exclusão se sobrasse qualquer coisa viva lá — porque apagar as linhas
       * primeiro levaria embora os `asaas_id`, deixando cobrança viva e sem
       * como achá-la. Sem cobrança nenhuma, não há "lá".
       *
       * O que fica é o que a exclusão sempre foi, e que a versão de pesquisa
       * torna mais importante, não menos: é por aqui que um escritório sai da
       * amostra levando os dados dele.
       */
      const { data, error } = await supabase.rpc("excluir_conta", {
        p_tenant: tenantId,
        p_confirmacao: confirmacao,
        p_motivo: motivo,
      });
      if (error) {
        return NextResponse.json(
          {
            erro: /does not exist|not find|schema cache/i.test(error.message)
              ? "A migration 0045 ainda não foi rodada neste banco."
              : error.message,
          },
          { status: 400 }
        );
      }

      const r = (data ?? {}) as {
        nome?: string;
        total_linhas?: number;
        contagens?: Record<string, number>;
        usuarios?: { id: string; email?: string | null }[];
      };

      /**
       * O LOGIN, que o banco não pode apagar.
       *
       * `profiles` some pelo cascade, mas a linha em `auth.users` continua. Sem
       * apagar, a pessoa consegue entrar de novo, chega num app sem perfil e
       * sem escritório — e o cadastro dela ficaria num limbo pior do que
       * simplesmente não existir. Também é o que impede o e-mail de ser
       * reaproveitado num cadastro novo.
       *
       * SÓ apaga quem ficou sem NENHUM perfil: um usuário que também pertence
       * a outro escritório continua com o login dele.
       */
      const admin = createAdminClient();
      const removidos: string[] = [];
      const mantidos: string[] = [];
      const falhas: string[] = [];

      for (const u of r.usuarios ?? []) {
        if (!u?.id) continue;
        const rotulo = u.email || u.id;
        const { data: aindaTem, error: eLer } = await supabase
          .from("profiles").select("id").eq("id", u.id).maybeSingle();
        if (eLer) { falhas.push(`${rotulo}: ${eLer.message}`); continue; }
        if (aindaTem) { mantidos.push(rotulo); continue; }

        if (!admin) { falhas.push(`${rotulo}: sem SUPABASE_SERVICE_ROLE_KEY, o login não pôde ser apagado`); continue; }
        const { error: eDel } = await admin.auth.admin.deleteUser(u.id);
        if (eDel) falhas.push(`${rotulo}: ${eDel.message}`);
        else removidos.push(rotulo);
      }

      return NextResponse.json({
        ok: true,
        nome: r.nome ?? null,
        total_linhas: r.total_linhas ?? 0,
        contagens: r.contagens ?? {},
        logins_apagados: removidos,
        logins_mantidos: mantidos,
        /* a conta foi apagada de qualquer jeito — o que falhou aqui é o login
           sobrando, e isso tem de aparecer na tela em vez de virar sucesso */
        falhas,
      });
    }
    /**
     * ═════════════════════════════════════════════════════════════════════
     * REPROCESSA OS CADASTROS NO CONTATIA.
     *
     * O aviso automático só existe a partir de agora — quem se cadastrou
     * antes nunca foi avisado, e um envio que falhe (Contatia fora do ar,
     * segredo trocado) também precisa de segunda chance.
     *
     * É SEGURO RODAR QUANTAS VEZES QUISER: a chave de idempotência é
     * `cadastro_ativo:<tenant_id>`, então o Contatia reconhece o reenvio e
     * responde "já recebi" em vez de inscrever a pessoa de novo na cadência.
     * Sem essa garantia, um botão destes seria uma arma apontada para a
     * própria base.
     * ═════════════════════════════════════════════════════════════════════
     */
    case "avisar_contatia": {
      const { avisarContatia, chaveDe } = await import("@/lib/contatia");
      const db = dbEscrita(supabase);

      const { data: contas, error: eLer } = await db
        .from("tenants")
        .select("id, nome, is_teste");
      if (eLer) return NextResponse.json({ erro: eLer.message }, { status: 500 });

      let enviados = 0;
      let pulados = 0;
      const falhas: string[] = [];

      for (const t of ((contas ?? []) as { id: string; nome?: string; is_teste?: boolean }[])) {
        /* conta de teste não entra no CRM: marcar "teste" tem que valer aqui
           também, senão a régua do Contatia recebe o que o painel exclui */
        if (t.is_teste) { pulados++; continue; }

        const { data: p } = await db
          .from("profiles").select("email").eq("tenant_id", t.id).order("email").limit(1);
        const email = ((p ?? []) as { email?: string }[])[0]?.email;
        /* escritório órfão (sem nenhum usuário) não tem e-mail para avisar —
           é o mesmo entulho que trava a fila de réguas */
        if (!email) { pulados++; continue; }

        const r = await avisarContatia({
          evento: "cadastro_ativo",
          chave: chaveDe("cadastro_ativo", t.id),
          email,
          empresa: t.nome ?? null,
          extra: { origem: "reprocesso_painel" },
        });
        if (r.enviado) enviados++;
        else falhas.push(`${email}: ${r.motivo ?? "sem motivo"}`);
      }

      return NextResponse.json({
        ok: true,
        enviados,
        pulados,
        falhas: falhas.slice(0, 10),
        total_falhas: falhas.length,
      });
    }

    case "snapshot": {
      const { data, error } = await supabase.rpc("negocio_snapshot");
      if (error) return NextResponse.json({ erro: error.message }, { status: 500 });
      const r = Array.isArray(data) ? data[0] : data;
      return NextResponse.json({ ok: true, ...(r as object) });
    }

    default:
      return NextResponse.json({ erro: `ação desconhecida: ${acao}` }, { status: 400 });
  }
}
