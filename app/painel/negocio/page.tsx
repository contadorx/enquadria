import Link from "next/link";
import { carregarNegocio, brl, type Acao } from "@/lib/negocio";
import { BotaoFoto } from "@/components/NegocioUI";
import { BlocoContas } from "@/components/BlocoContas";

export const dynamic = "force-dynamic";

const URGENCIA: Record<string, string> = {
  alta: "bg-vermelhowash text-vermelho",
  media: "bg-amarelowash text-amarelo",
  baixa: "bg-neutrowash text-neutro",
};

function Bloco({ titulo, valor, nota, cor }: { titulo: string; valor: string; nota?: string; cor?: string }) {
  return (
    <div className="rounded border border-line bg-surface p-4">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">{titulo}</p>
      <p className={`mt-1 font-mono text-[22px] font-semibold ${cor || ""}`}>{valor}</p>
      {nota && <p className="mt-0.5 text-[11.5px] leading-snug text-muted">{nota}</p>}
    </div>
  );
}

export default async function NegocioVisao() {
  const n = await carregarNegocio();

  if (n.erro) {
    return (
      <div className="rounded-lg border border-amarelo/40 bg-amarelowash p-5">
        <p className="text-[15px] font-bold">Não consegui ler os dados do negócio</p>
        <p className="mt-2 text-[13px]">{n.erro}</p>
      </div>
    );
  }


  const porTipo: Record<string, Acao[]> = {};
  for (const a of n.acoes) (porTipo[a.tipo] = porTipo[a.tipo] || []).push(a);

  return (
    <div className="space-y-7">
      {/* ───────────────────────────────────────────── a janela manda no ritmo */}
      <div className="rounded-lg border border-accent/30 bg-accentwash px-4 py-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-[13px] font-bold text-accentdeep">
            {n.janela.dias > 0
              ? `Faltam ${n.janela.dias} dias para a janela fechar (${new Date(n.janela.fecha + "T12:00:00").toLocaleDateString("pt-BR")})`
              : "A janela de setembro já fechou"}
          </p>
          <p className="text-[11.5px] text-accentdeep">
            {n.uso.laudos} laudo(s) emitido(s) na base · {n.uso.assinados} termo(s) assinado(s)
          </p>
        </div>
        <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/70">
          <div className="h-full rounded-full bg-accent" style={{ width: `${n.janela.pct}%` }} />
        </div>
        <p className="mt-1.5 text-[11px] text-accentdeep/80">
          O prazo é o motor da demanda. Enquanto ele corre, todo escritório na base tem uma razão
          concreta para usar o produto — e, fechado o prazo, a conversa muda de urgência para recorrência.
        </p>
      </div>

      {/* zero por falha de leitura não pode passar por zero de verdade */}
      {n.avisos.length > 0 && (
        <div className="rounded border border-amarelo/40 bg-amarelowash p-4">
          <p className="text-[13px] font-bold text-amarelo">Parte dos números não pôde ser lida</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[12.5px] text-slate2">
            {n.avisos.map((a) => <li key={a}>{a}</li>)}
          </ul>
          <p className="mt-1.5 text-[11.5px] text-muted">
            Os cartões abaixo mostram zero onde a leitura falhou — não trate como receita zerada.
          </p>
        </div>
      )}

      {/* ═══════════════════════════════════════════════════════════════════
          AS TRÊS SEÇÕES DE RECEITA SAÍRAM EM 04/12/2026 (A2): "Receita
          recorrente" (MRR, ARR, MRR em risco), "Caixa" (recebido, em aberto,
          vencido) e a "Meta de MRR".

          Não é limpeza de código morto — o cálculo continua em lib/negocio.ts
          e continuaria rodando. É que sem cobrança todos esses blocos mostram
          R$ 0,00, e painel que mostra zero com cara de número apurado é pior
          que painel sem o bloco: quem olha não sabe se a base não vale nada ou
          se a medida parou de existir.

          O QUE FICA É A METADE QUE INTERESSA À PESQUISA, logo abaixo: empresas
          nas carteiras importadas, análises, laudos, termos e ASSINADOS. Essa
          última linha é a proposição 3 do protocolo — a taxa de formalização
          da ciência — e já estava sendo contada aqui antes de a pesquisa
          existir.

          A tabela de Contas ainda traz as colunas "Plano", "No MRR" e "Último
          pagamento". Elas ficam de propósito até a trilha V: decidir o que o
          painel do pesquisador deve mostrar é desenho, não remoção, e arrancar
          coluna agora seria reescrever a linha de ContaLinha para um layout
          que ninguém desenhou.
          ═══════════════════════════════════════════════════════════════════ */}


      {/* "Receita mês a mês" e "Receita por plano" saíram junto, 04/12/2026.
          Dois gráficos de MRR: um histórico que seria uma fila de zeros, e uma
          composição por plano sem plano nenhum para compor. */}

      {/* ─────────────────────────────────────────────────────────── funil */}
      <section className="rounded border border-line bg-surface p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-[13px] font-bold">Funil de ativação</p>
          <p className="text-[12px] text-muted">
            {n.provaram} escritório(s) já emitiram laudo
          </p>
        </div>
        {/* O segundo número desta linha era "X% desses assinam", e a frase
            abaixo explicava que a conversão que importa é provou→pago. As duas
            saíram em 04/12/2026 (A2): não há pago.

            O degrau que importa passou a ser outro, e é o do protocolo:
            emitiu laudo → o fundador ASSINOU o termo. É a proposição 3, e a
            esteira abaixo já conta "pararam aqui" por degrau — que é
            exatamente a medida de fidelidade que a Etapa 2 vai querer. Ligar o
            termo assinado como último degrau é trabalho da trilha V. */}
        <p className="mt-0.5 max-w-[80ch] text-[11.5px] text-muted">
          Cada escritório aparece no degrau mais avançado que alcançou. A coluna{" "}
          <b>pararam aqui</b> é a que gera trabalho.
        </p>
        {/* ══════════════════════════════════════════════ A ESTEIRA
            Cada escritório aparece em UM degrau só — o mais avançado que ele
            alcançou. A versão anterior contava cada etapa isoladamente e
            produzia a leitura mais enganosa possível: "38 importaram, 12
            analisaram" faz parecer que 26 estão analisando agora. Não estão.
            Pararam. A coluna "pararam aqui" é a que gera trabalho. */}
        <div className="mt-3 overflow-x-auto rounded border border-line bg-surface">
          <table className="w-full text-[13px]">
            <thead className="border-b border-line text-left text-[11px] uppercase tracking-wide text-muted">
              <tr>
                <th className="px-3 py-2.5 font-semibold">Degrau</th>
                <th className="px-3 py-2.5 font-semibold">Chegaram até aqui</th>
                <th className="px-3 py-2.5 text-right font-semibold">Passagem</th>
                <th className="px-3 py-2.5 text-right font-semibold">Pararam aqui</th>
              </tr>
            </thead>
            <tbody>
              {n.esteira.map((d) => (
                <tr
                  key={d.chave}
                  className={`border-b border-linesoft last:border-0 ${
                    n.ondeTrava?.chave === d.chave ? "bg-amarelowash" : ""
                  }`}
                >
                  <td className="px-3 py-2 font-medium">{d.titulo}</td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      <div className="h-4 w-40 overflow-hidden rounded-sm bg-linesoft">
                        <div
                          className="h-full rounded-sm bg-accent"
                          style={{ width: `${Math.max((d.chegaram / Math.max(1, n.esteira[0].chegaram)) * 100, 4)}%` }}
                        />
                      </div>
                      <span className="font-mono text-[12.5px]">{d.chegaram}</span>
                    </div>
                  </td>
                  <td className="px-3 py-2 text-right font-mono text-[12.5px]">
                    {d.passagem == null ? <span className="text-muted">—</span> : `${d.passagem}%`}
                  </td>
                  <td className={`px-3 py-2 text-right font-mono text-[12.5px] ${d.pararam > 0 ? "font-semibold" : "text-muted"}`}>
                    {d.pararam}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* O GARGALO — e a lista de quem contactar. Sem a lista isto vira
            painel de contemplação: o número aponta o problema e não diz com
            quem falar. */}
        {n.ondeTrava ? (
          <div className="mt-3 rounded border border-amarelo/40 bg-amarelowash p-4">
            <p className="text-[13px] font-bold text-amarelo">
              Onde a base trava: {n.ondeTrava.titulo.toLowerCase()} — só {n.ondeTrava.passagem}% passam
            </p>
            <p className="mt-1 max-w-[85ch] text-[12.5px] leading-relaxed text-slate2">
              O degrau com mais gente parada quase sempre é o primeiro, porque todo mundo passa por
              ele. O que interessa é onde a <b>passagem</b> despenca: é ali que a tela, o texto ou o
              produto estão pedindo algo que a pessoa não consegue dar.
            </p>
            {n.paradosNoGargalo.length > 0 && (
              <>
                <p className="mt-2.5 text-[12px] font-semibold text-slate2">
                  Parados logo antes, do mais antigo para o mais novo:
                </p>
                <ul className="mt-1 space-y-0.5 text-[12.5px] text-slate2">
                  {n.paradosNoGargalo.map((e) => (
                    <li key={e.tenant_id} className="flex flex-wrap items-baseline gap-2">
                      <b>{e.nome}</b>
                      <span className="text-muted">
                        {e.empresas} empresa(s) · {e.analises} análise(s) ·{" "}
                        <span className={e.diasParado >= 7 ? "text-amarelo" : ""}>
                          há {e.diasParado} dia(s)
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-[11.5px] text-muted">
                  Esta é a lista do suporte proativo: uma mensagem curta com UM próximo passo vale
                  mais que um e-mail explicando o produto inteiro.
                </p>
              </>
            )}
          </div>
        ) : (
          <p className="mt-3 text-[11.5px] text-muted">
            Base ainda pequena para apontar gargalo — com poucos escritórios, qualquer percentual é
            ruído, e agir sobre ruído é pior do que não agir.
          </p>
        )}
      </section>

      {/* ────────────────────────────────────────────────────────────── uso */}
      <section>
        <h2 className="mb-2 text-[15px] font-bold">O que a base produziu</h2>
        <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
          <Bloco titulo="Empresas" valor={n.uso.empresas.toLocaleString("pt-BR")} nota="nas carteiras importadas" />
          <Bloco titulo="Análises" valor={n.uso.analises.toLocaleString("pt-BR")} />
          <Bloco titulo="Laudos" valor={n.uso.laudos.toLocaleString("pt-BR")} nota="o entregável cobrável" />
          <Bloco titulo="Termos" valor={n.uso.termos.toLocaleString("pt-BR")} />
          <Bloco titulo="Assinados" valor={n.uso.assinados.toLocaleString("pt-BR")} nota="ciência formalizada" cor="text-verde" />
        </div>
      </section>

      {/* ────────────────────────────────────────────────────── fila de ação */}
      <section>
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-[15px] font-bold">O que fazer hoje</h2>
          <div className="flex gap-2">
            <Link href="/painel/negocio/cobrancas" className="text-[12.5px] font-semibold text-accentdeep hover:underline">Cobranças →</Link>
            <Link href="/painel/negocio/emails" className="text-[12.5px] font-semibold text-accentdeep hover:underline">Réguas →</Link>
          </div>
        </div>

        {!n.acoes.length ? (
          <div className="rounded-lg border border-line bg-surface p-7 text-center">
            <p className="text-[15px] font-bold text-verde">Nada pendente.</p>
            <p className="mt-1 text-[13px] text-muted">
              Ninguém no limite do gratuito, nenhuma assinatura vencendo e nenhum assinante parado.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {Object.entries(porTipo).map(([tipo, itens]) => (
              <div key={tipo} className="overflow-hidden rounded border border-line bg-surface">
                <div className="flex items-center justify-between border-b border-linesoft px-4 py-2.5">
                  <p className="text-[12.5px] font-bold">{tipo}</p>
                  <span className="text-[11.5px] text-muted">{itens.length} caso(s)</span>
                </div>
                <div className="divide-y divide-linesoft">
                  {itens.map((a, i) => (
                    <div key={i} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-[12.5px] font-semibold">{a.escritorio}</p>
                        <p className="text-[11.5px] text-muted">{a.detalhe}</p>
                      </div>
                      <div className="flex items-center gap-3">
                        {a.valor ? <span className="font-mono text-[12.5px] font-semibold">{brl(a.valor)}</span> : null}
                        <span className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${URGENCIA[a.urgencia]}`}>
                          {a.urgencia}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* A LISTA VEM DEPOIS DO AGREGADO. Quem entra para decidir lê o topo;
          quem entra para mexer numa conta rola até aqui — e não em outro clique. */}
      <BlocoContas n={n} />

      <p className="text-[11.5px] leading-relaxed text-muted">
        O MRR é normalizado: assinatura mensal entra pelo valor cheio, anual entra dividido por 12. Um escritório
        só conta como assinante se a assinatura está ativa <i>e</i> dentro da validade — status &ldquo;ativa&rdquo;
        com data vencida aparece na fila de ação, não na receita.
      </p>
    </div>
  );
}
