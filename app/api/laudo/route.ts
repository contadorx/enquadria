import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase-server";
import { garantirAnaliseCoerente } from "@/lib/recalculo-server";
import { COLUNAS_ESCRITORIO, type Escritorio } from "@/lib/escritorio";
import { responsavelDoTenant } from "@/lib/escritorio-server";
import { ORIGEM_LOTE } from "@/lib/premissas-padrao";
import { erroDeBanco } from "@/lib/erro-banco";

/**
 * TEMPO DE FUNÇÃO — declarado em 08/08/2026.
 *
 * Nenhuma rota de lote declarava `maxDuration`: rodavam no default da
 * plataforma, enquanto os crons — que ninguém espera na frente da tela — já
 * pediam 60 s. Esta rota trabalha por item (RPC, gravação, e às vezes um
 * e-mail que pode levar segundos), e estourar no meio não é uma tela lenta: é
 * documento criado e e-mail já enviado, com "falha de rede" escrito para o
 * contador. Sessenta segundos não resolvem uma carteira de 400 de uma vez —
 * resolvem a maioria dos lotes reais, e o que passa disso agora é interrompido
 * com aviso honesto em vez de silêncio.
 */
export const maxDuration = 60;


/**
 * Emite o laudo de uma análise (RPC atômica que numera por tenant).
 *
 * GATE DO FREEMIUM: a trava vive AQUI, no servidor. Esconder o botão na tela não
 * é gate — é sugestão. O limite incide sobre a emissão, nunca sobre analisar:
 * o contador vê a carteira inteira de graça e só esbarra no muro quando vai
 * transformar a análise em documento com a marca dele.
 */
export async function POST(req: Request) {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ erro: "não autenticado" }, { status: 401 });

  let corpo: { analise_id: string };
  try {
    corpo = await req.json();
  } catch {
    return NextResponse.json({ erro: "corpo inválido" }, { status: 400 });
  }
  if (!corpo.analise_id) {
    return NextResponse.json({ erro: "analise_id obrigatório" }, { status: 400 });
  }

  /**
   * A ROTA INDIVIDUAL TAMBÉM NÃO EMITE SOBRE PREMISSA ESTIMADA — 08/08/2026.
   *
   * O comentário do lote afirma que "esta rota era a única porta que furava a
   * regra". Não era: sobrou esta. `PainelEmpresa` mostra o botão "Emitir laudo"
   * ativo assim que existe análise, inclusive a estimada pelo CNAE na
   * importação, com apenas um aviso amarelo embaixo — e aviso não é trava. Saía
   * documento numerado, com o CRC do contador na capa, sobre premissa que
   * ninguém conferiu.
   *
   * A recusa é 409 (conflito de estado), não 400: não é o pedido que está
   * malformado, é a análise que ainda não está pronta. E a mensagem diz o que
   * fazer, porque o contador resolve isso sozinho em dois cliques.
   */
  const { data: analiseAlvo } = await supabase
    .from("analises")
    .select("parametros")
    .eq("id", corpo.analise_id)
    .maybeSingle();
  const origem = (analiseAlvo?.parametros as { origem_premissas?: string } | null)
    ?.origem_premissas;
  if (origem === ORIGEM_LOTE) {
    return NextResponse.json(
      {
        erro:
          "As premissas desta empresa ainda são a estimativa do CNAE. Abra a análise, confira os números e salve — aí o laudo sai com a sua assinatura em cima de dado conferido.",
        premissas_estimadas: true,
      },
      { status: 409 }
    );
  }

  /**
   * NÃO HÁ COTA, E NÃO HÁ MURO — removido em 04/12/2026 (rodada A2).
   *
   * Aqui havia o gate do freemium: dois laudos de degustação e, no terceiro,
   * uma tela de conversão que punha o honorário do contador ao lado do preço
   * do plano anual. Saiu inteiro, com a maquinaria de preço que o alimentava
   * (consulta à tabela `planos`, honorário sugerido, `montarMuro`).
   *
   * A razão não é comercial, é de método. A ferramenta é o instrumento de uma
   * pesquisa, e o protocolo exige que o fundador receba o DOCUMENTO: o estudo
   * e o termo de ciência assinado são a proposição 3. Um teto de emissão
   * decidiria quais casos entram na amostra por capacidade de pagar — e isso
   * não é ruído, é viés com nome: os escritórios menores sairiam primeiro.
   *
   * Também havia uma consequência que eu não tinha visto até mapear: em
   * `abertura` e `comparativo` o gate bloqueava o documento no plano grátis de
   * forma TOTAL, não após duas emissões. Quem não pagasse nunca recebia o
   * estudo impresso — ou seja, o instrumento nunca rodava completo.
   */
  /**
   * ANTES DE CONGELAR, CONFERE SE A ANÁLISE AINDA SE SUSTENTA.
   *
   * `emitir_laudo` monta o snapshot a partir da linha de `analises`. Se ela foi
   * calculada por um motor anterior e a decisão de hoje é outra, o documento
   * nasce congelando a saída velha — e o texto do laudo, que é gerado pelo
   * código de hoje, discute a saída nova. Refazer AQUI, antes da RPC, é o único
   * ponto em que os dois passam a falar do mesmo caso.
   */
  const recalculada = await garantirAnaliseCoerente(supabase, corpo.analise_id);

  const { data, error } = await supabase
    .rpc("emitir_laudo", { p_analise: corpo.analise_id })
    .single();

  if (error) return NextResponse.json({ erro: erroDeBanco(error, "laudo") }, { status: 500 });
  const laudo = data as { id: string; numero: number };

  /**
   * COMPLETA A IDENTIDADE NO SNAPSHOT.
   *
   * O snapshot do laudo é montado dentro da RPC `emitir_laudo`, em SQL, e ela
   * congela o escritório com os três campos que existiam quando foi escrita:
   * nome, CRC e logotipo. Dois campos novos ficam de fora — a preferência de
   * imprimir (ou não) o nome ao lado do logo, e o nome de quem assina — e a
   * VIA PÚBLICA do laudo lê SÓ o snapshot, de propósito: recompor ao vivo
   * deixaria de ser prova.
   *
   * Sem este trecho, o contador veria o laudo de um jeito na tela dele e o
   * cliente receberia outro cabeçalho. Preencher aqui, na emissão, custa uma
   * leitura e uma escrita e mantém a RPC intocada — alterá-la exigiria
   * reescrever uma função que não está neste repositório.
   *
   * Falha aqui não derruba a emissão: melhor um cabeçalho conservador do que
   * um laudo perdido.
   */
  try {
    const { data: perfil } = await supabase
      .from("profiles")
      .select(`tenant_id, tenants(${COLUNAS_ESCRITORIO})`)
      .eq("id", user.id)
      .maybeSingle();
    const tenant = perfil?.tenants as Escritorio | null;
    const responsavel = await responsavelDoTenant(supabase, (perfil?.tenant_id as string) ?? null);

    if (tenant) {
      const { data: atual } = await supabase
        .from("laudos")
        .select("snapshot")
        .eq("id", laudo.id)
        .maybeSingle();
      const snap = (atual?.snapshot ?? null) as Record<string, unknown> | null;
      if (snap) {
        const antigo = (snap.escritorio ?? {}) as Escritorio;
        snap.escritorio = {
          ...antigo,
          logo_com_nome: tenant.logo_com_nome ?? false,
          responsavel: antigo.responsavel ?? responsavel,
        };
        await supabase.from("laudos").update({ snapshot: snap }).eq("id", laudo.id);
      }
    }
  } catch (e) {
    console.error("[laudo] identidade não entrou no snapshot:", e instanceof Error ? e.message : e);
  }

  return NextResponse.json({
    ok: true,
    laudo_id: laudo.id,
    numero: laudo.numero,
    recalculada,
  });
}
