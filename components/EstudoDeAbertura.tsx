"use client";

import { useMemo, useState } from "react";
import { moeda, pct } from "@/lib/motor";
import { ROTULO_SETOR, type Setor } from "@/lib/comparativo";
import {
  ENTRADA_PADRAO,
  conclusaoDaAbertura,
  estudarAbertura,
  qualRespondido,
  fraseDaVirada,
  FATOR_R_LIMITE,
  type EntradaAbertura,
} from "@/lib/abertura";

/**
 * A TELA DO ESTUDO DE ABERTURA.
 *
 * Ela é feita para ser usada COM O PROSPECTO DO OUTRO LADO DA MESA — por isso
 * o resultado recalcula a cada tecla e cabe numa tela só. A conversa é
 * "e se você faturar menos?", e a resposta precisa aparecer enquanto a
 * pergunta ainda está no ar.
 *
 * OS CAMPOS SÃO MENSAIS porque é assim que quem abre empresa pensa. O motor
 * trabalha em valores anuais; a conversão é problema nosso, não dele.
 *
 * O DOCUMENTO E A SIMULAÇÃO SÃO LIVRES. Até 04/12/2026 o documento era o
 * produto pago e a simulação a isca. Na versão de pesquisa não há pago: sem o
 * documento não há termo de ciência, e o termo é a proposição 3 do protocolo.
 */
export function EstudoDeAbertura() {
  const [e, setE] = useState<EntradaAbertura>(ENTRADA_PADRAO);
  const [responsavel, setResponsavel] = useState("");
  const [email, setEmail] = useState("");
  const [emitindo, setEmitindo] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  /* o `codigo` entra aqui porque o TERMO depende dele: a rota do termo devolve
     404 sem código (estudo anterior a 04/12/2026), e oferecer um botão que cai
     em 404 é pior que não oferecer. Ver app/doc/abertura/[id]/termo. */
  const [emitido, setEmitido] = useState<{ id: string; numero: number; codigo: string | null } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [avisoEnvio, setAvisoEnvio] = useState<{ ok: boolean; texto: string } | null>(null);
  const [linkCopiado, setLinkCopiado] = useState(false);

  const estudo = useMemo(() => estudarAbertura(e), [e]);
  /* a conta em seis passos, AO VIVO — T2. Vem do próprio estudo, que já a
     calcula: na TELA ela é recomputada a cada tecla de propósito, e é o mesmo
     objeto que vai congelado para o documento na emissão. */
  const memoria = estudo.memoria;
  const base = estudo.cenarios.find((c) => c.chave === "base");
  const fr = estudo.fator_r;

  const num = (v: string) => Number(v.replace(/\./g, "").replace(",", ".").replace(/[^\d.]/g, "")) || 0;

  async function emitir() {
    setEmitindo(true);
    setErro(null);
    try {
      const r = await fetch("/api/abertura", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entrada: e, responsavel, email }),
      });
      const j = (await r.json().catch(() => ({}))) as {
        erro?: string;
        abertura_id?: string;
        numero?: number;
        codigo?: string | null;
      };
      if (!r.ok || !j.abertura_id) {
        setErro(j.erro ?? "não consegui emitir o estudo");
        return;
      }
      setEmitido({ id: j.abertura_id, numero: j.numero ?? 0, codigo: j.codigo ?? null });
    } finally {
      setEmitindo(false);
    }
  }

  async function enviar() {
    if (!emitido) return;
    setEnviando(true);
    setAvisoEnvio(null);
    try {
      const r = await fetch("/api/abertura/enviar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ abertura_id: emitido.id, para: email, nome: responsavel }),
      });
      const j = (await r.json().catch(() => ({}))) as { erro?: string; para?: string };
      setAvisoEnvio(
        r.ok && !j.erro
          ? { ok: true, texto: `Estudo enviado para ${j.para}. A resposta cai no seu e-mail.` }
          : { ok: false, texto: j.erro ?? "não consegui enviar" }
      );
    } finally {
      setEnviando(false);
    }
  }

  const campo = "w-full rounded-sm border border-line px-3 py-2 text-[16px] outline-none focus:border-accent sm:text-[13.5px]";

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
      {/* ------------------------------------------------------------ ENTRADA */}
      <div className="space-y-3 rounded border border-line bg-surface p-4">
        <div className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-muted">
          O negócio que vai abrir
        </div>

        {/* O NOME É OPCIONAL — M7, 04/12/2026, seção 4.3 ("registrar sem nome
            nem CNPJ"). O rótulo diz isso, porque campo sem marca de opcional é
            lido como obrigatório, e o aviso abaixo explica o que acontece
            quando fica vazio: o documento se identifica pelo código do caso.
            Sem essa frase, deixar vazio parece descuido e não escolha. */}
        <label className="block">
          <span className="mb-1 block text-[12.5px] font-semibold">
            Nome do negócio <span className="font-normal text-muted">(opcional)</span>
          </span>
          <input
            value={e.nome_negocio}
            onChange={(ev) => setE({ ...e, nome_negocio: ev.target.value })}
            placeholder="Deixe em branco para o estudo sair identificado só pelo código"
            className={campo}
          />
          {!e.nome_negocio.trim() && (
            <span className="mt-1 block text-[11.5px] leading-relaxed text-muted">
              Sem nome, o documento é identificado por um <b>código de caso</b> — é assim que a
              pesquisa registra, sem nome nem CNPJ.
            </span>
          )}
        </label>

        <label className="block">
          <span className="mb-1 block text-[12.5px] font-semibold">Atividade</span>
          <select
            value={e.setor}
            onChange={(ev) => setE({ ...e, setor: ev.target.value as Setor })}
            className={campo}
          >
            {(Object.keys(ROTULO_SETOR) as Setor[]).map((s) => (
              <option key={s} value={s}>
                {ROTULO_SETOR[s]}
              </option>
            ))}
          </select>
        </label>

        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="mb-1 block text-[12.5px] font-semibold">Faturamento/mês</span>
            <input
              inputMode="numeric"
              value={e.receita_mensal ? String(e.receita_mensal) : ""}
              onChange={(ev) => setE({ ...e, receita_mensal: num(ev.target.value) })}
              className={campo}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[12.5px] font-semibold">Pró-labore/mês</span>
            <input
              inputMode="numeric"
              value={e.prolabore_mensal ? String(e.prolabore_mensal) : ""}
              onChange={(ev) => setE({ ...e, prolabore_mensal: num(ev.target.value) })}
              className={campo}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[12.5px] font-semibold">Salários/mês</span>
            <input
              inputMode="numeric"
              value={e.folha_mensal ? String(e.folha_mensal) : ""}
              onChange={(ev) => setE({ ...e, folha_mensal: num(ev.target.value) })}
              className={campo}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-[12.5px] font-semibold">Lucro esperado (%)</span>
            <input
              inputMode="numeric"
              value={String(Math.round(e.margem_lucro * 100))}
              onChange={(ev) => setE({ ...e, margem_lucro: num(ev.target.value) / 100 })}
              className={campo}
            />
          </label>
        </div>

        <label className="block">
          <span className="mb-1 block text-[12.5px] font-semibold">
            Compras com crédito de IBS/CBS (% da receita)
          </span>
          <input
            inputMode="numeric"
            value={String(Math.round(e.compras_credito * 100))}
            onChange={(ev) => setE({ ...e, compras_credito: num(ev.target.value) / 100 })}
            className={campo}
          />
        </label>

        {/* A PERGUNTA QUE NENHUMA CALCULADORA DE REGIME FAZ, e que em 04/12/2026
            parou de ser sim-ou-não.
            Eram dois botões: "Outras empresas" e "Consumidor final". Quem abre
            oficina que atende 60% frota e 40% carro de pessoa física tinha de
            escolher uma das duas e ler um documento que afirmava o contrário da
            empresa dele.
            O controle é uma faixa, não um campo livre, porque ninguém que está
            abrindo sabe dizer "47%" — sabe dizer "mais da metade". Cada faixa
            grava o ponto médio dela, e o número gravado aparece ao lado para a
            conversa não ficar sobre o rótulo. */}
        <div>
          <span className="mb-1 block text-[12.5px] font-semibold">
            Quanto da receita vai para outras empresas?{" "}
            <span className="font-mono font-normal text-muted">{Math.round(e.venda_pj * 100)}%</span>
          </span>
          <div className="flex gap-1.5">
            {[
              { v: 0, r: "Quase nada" },
              { v: 0.15, r: "Uma parte" },
              { v: 0.5, r: "Metade" },
              { v: 0.85, r: "A maior parte" },
              { v: 1, r: "Quase tudo" },
            ].map((o) => (
              <button
                key={o.v}
                onClick={() => setE({ ...e, venda_pj: o.v })}
                className={`flex-1 rounded-sm border px-1.5 py-2 text-[11.5px] font-semibold leading-tight ${
                  e.venda_pj === o.v
                    ? "border-ink bg-ink text-white"
                    : "border-line bg-surface text-slate2"
                }`}
              >
                {o.r}
              </button>
            ))}
          </div>
          <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
            Abaixo de 30% o crédito de IBS/CBS não pesa na decisão — nem no melhor caso de
            aproveitamento pelos clientes.
          </p>
        </div>

        {/* ═══════════════════════════════════════════════════════════════════
            AS DUAS PERGUNTAS DA M3 (04/12/2026), sem as quais `decidir()` não
            podia ser chamado com honestidade.

            A primeira só aparece quando a parcela de PJ passa do piso: sem
            ninguém do outro lado, "quantos deles aproveitam crédito" é pergunta
            sem objeto, e fazê-la ensina o contador que ela importa sempre.
            ═══════════════════════════════════════════════════════════════════ */}
        {e.venda_pj >= 0.3 && (
          <div>
            <span className="mb-1 block text-[12.5px] font-semibold">
              Desses clientes empresa, quantos aproveitam crédito integral?{" "}
              {qualRespondido(e) ? (
                <span className="font-mono font-normal text-muted">
                  {Math.round(e.clientes_credito * 100)}%
                </span>
              ) : (
                <span className="font-normal text-amarelo">sem resposta</span>
              )}
            </span>
            <div className="flex gap-1.5">
              {/* "NENHUM" ENTROU EM 04/12/2026, e a falta dele era um defeito.
                  O texto de ajuda abaixo diz que cliente do Simples, MEI ou
                  órgão público normalmente NÃO aproveita crédito — e o contador
                  cuja carteira é toda assim não tinha onde clicar. A única forma
                  de dizer "nenhum" era deixar em branco, e aí o estudo
                  respondia "não recomendei por falta de dado" sobre um caso em
                  que o dado existe e é decisivo. Ver `qual_respondido`. */}
              {[
                { v: 0, r: "Nenhum" },
                { v: 0.2, r: "Poucos" },
                { v: 0.5, r: "Metade" },
                { v: 0.8, r: "A maior parte" },
                { v: 1, r: "Todos" },
              ].map((o) => (
                <button
                  key={o.v}
                  onClick={() => setE({ ...e, clientes_credito: o.v, qual_respondido: true })}
                  className={`flex-1 rounded-sm border px-1.5 py-2 text-[11.5px] font-semibold leading-tight ${
                    qualRespondido(e) && e.clientes_credito === o.v
                      ? "border-ink bg-ink text-white"
                      : "border-line bg-surface text-slate2"
                  }`}
                >
                  {o.r}
                </button>
              ))}
            </div>
            <p className="mt-1 text-[11.5px] leading-relaxed text-muted">
              Cliente do Simples, MEI ou órgão público normalmente <b>não</b> aproveita — se for o
              caso de todos, <b>Nenhum</b> é a resposta, e o estudo conclui com ela. Enquanto a
              pergunta ficar <i>sem resposta</i>, o estudo não recomenda optar e diz que não
              recomendou por falta de dado — que é coisa diferente.
            </p>
          </div>
        )}

        <div>
          <span className="mb-1 block text-[12.5px] font-semibold">
            O negócio vai conseguir renegociar preço com os clientes?
          </span>
          <div className="flex gap-1.5">
            {[
              { v: true, r: "Sim, com esforço" },
              { v: false, r: "Não, preço travado" },
            ].map((o) => (
              <button
                key={String(o.v)}
                onClick={() => setE({ ...e, poder_preco: o.v })}
                className={`flex-1 rounded-sm border px-2 py-2 text-[12.5px] font-semibold ${
                  e.poder_preco === o.v
                    ? "border-ink bg-ink text-white"
                    : "border-line bg-surface text-slate2"
                }`}
              >
                {o.r}
              </button>
            ))}
          </div>
          {/* duas opções e não quatro: a árvore do motor lê uma divisa só.
              Ver o comentário de `poder_preco` em lib/abertura.ts. */}
        </div>

        <div className="border-t border-linesoft pt-3">
          <div className="mb-2 font-mono text-[9.5px] uppercase tracking-[0.14em] text-muted">
            Para quem é o estudo (opcional)
          </div>
          <input
            value={responsavel}
            onChange={(ev) => setResponsavel(ev.target.value)}
            placeholder="Nome de quem vai abrir"
            className={`${campo} mb-2`}
          />
          <input
            value={email}
            onChange={(ev) => setEmail(ev.target.value)}
            placeholder="email@dele.com"
            inputMode="email"
            className={campo}
          />
        </div>
      </div>

      {/* ---------------------------------------------------------- RESULTADO */}
      <div className="space-y-4">
        <div className="rounded border border-accentdeep bg-accentwash p-4">
          <div className="font-mono text-[9.5px] uppercase tracking-[0.14em] text-accentdeep">
            A resposta
          </div>
          <p className="mt-1 text-[14px] font-semibold leading-relaxed text-ink">
            {conclusaoDaAbertura(estudo)}
          </p>
        </div>

        <div className="overflow-hidden rounded border border-line bg-surface">
          <table className="w-full border-collapse text-[13px]">
            <thead>
              <tr>
                {["Cenário", "Faturamento/ano", "Menor carga", "Anual", "%"].map((h) => (
                  <th
                    key={h}
                    className="border-b border-line px-2.5 pb-2 pt-2.5 text-left font-mono text-[9px] font-medium uppercase tracking-[0.1em] text-muted"
                  >
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {estudo.cenarios.map((c) => (
                <tr key={c.chave} className={c.chave === "base" ? "bg-verdewash" : undefined}>
                  <td className="border-b border-linesoft px-2.5 py-2 font-semibold">{c.rotulo}</td>
                  <td className="border-b border-linesoft px-2.5 py-2 font-mono text-[12px]">
                    {moeda(c.receita_anual)}
                  </td>
                  <td className="border-b border-linesoft px-2.5 py-2">{c.menor?.nome ?? "—"}</td>
                  <td className="border-b border-linesoft px-2.5 py-2 text-right font-mono text-[12px]">
                    {c.menor ? moeda(c.menor.total) : "—"}
                  </td>
                  <td className="border-b border-linesoft px-2.5 py-2 text-right font-mono text-[12px]">
                    {c.menor ? pct(c.menor.sobre_receita) : "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {base && (
          <div className="rounded border border-line bg-surface p-4">
            <div className="mb-2 font-mono text-[9.5px] uppercase tracking-[0.14em] text-muted">
              No faturamento projetado · Anexo {base.anexo}
            </div>
            <table className="w-full border-collapse text-[13px]">
              <tbody>
                {base.comparativo.regimes.map((r) => (
                  <tr key={r.regime}>
                    <td className="border-b border-linesoft py-1.5 pr-2">
                      {r.nome}
                      {r.impedimento && (
                        <div className="text-[11px] text-vermelho">{r.impedimento}</div>
                      )}
                    </td>
                    <td className="border-b border-linesoft py-1.5 text-right font-mono text-[12px]">
                      {moeda(r.total)}
                    </td>
                    <td className="border-b border-linesoft py-1.5 pl-2 text-right font-mono text-[12px] text-muted">
                      {pct(r.sobre_receita)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {fr.aplicavel && (
          <div className="rounded border border-line bg-surface p-4">
            <div className="mb-1 font-mono text-[9.5px] uppercase tracking-[0.14em] text-muted">
              Fator R · folha em {pct(fr.atual)} da receita (limite {pct(FATOR_R_LIMITE)})
            </div>
            <p className="text-[13px] leading-relaxed text-slate2">{fr.frase}</p>
          </div>
        )}

        {estudo.alertas.length > 0 && (
          <ul className="space-y-1.5">
            {estudo.alertas.map((a, i) => (
              <li
                key={i}
                className="rounded-sm border border-linesoft bg-surface px-3 py-2 text-[12.5px] leading-relaxed text-slate2"
              >
                {a}
              </li>
            ))}
          </ul>
        )}

        {/* ONDE A RESPOSTA MUDA — M4. Aqui, ao contrário do documento, o valor
            é o que o contador usa AO VIVO: ele mexe no campo e vê a fronteira
            se mover. É por isso que a seção fica logo abaixo dos campos e não
            no fim da página. */}
        {estudo.viradas.length > 0 && (
          <div className="rounded-sm border border-linesoft bg-surface2 px-3 py-2.5">
            <p className="text-[11.5px] font-semibold uppercase tracking-wide text-muted">
              A partir de onde a resposta muda
            </p>
            <ul className="mt-1.5 space-y-1">
              {estudo.viradas.map((ex) => (
                <li key={ex.eixo} className="text-[12.5px] leading-relaxed text-slate2">
                  {fraseDaVirada(ex)}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/*
          A CONTA, PASSO A PASSO, NA TELA — T2, 04/12/2026.
          ───────────────────────────────────────────────────────────────────
          O documento já imprime isto. Na tela ela serve a outra coisa: é aqui
          que o contador simula NA FRENTE de quem está abrindo, e "esse número
          saiu de onde?" é a pergunta que ele ouve ao vivo. Mostrar fórmula e
          substituição transforma a objeção em demonstração.

          A nota do RBT12 repete a do documento de propósito. A função é a da
          carteira — para não haver duas memórias divergindo — e ela rotula o
          divisor como RBT12; aqui o número é a receita anual projetada. Omitir
          a nota na tela porque "no papel está escrito" é confiar que quem lê a
          tela vai ler o papel.
        */}
        {memoria.length > 0 && (
          <details className="rounded-sm border border-linesoft bg-surface2 px-3 py-2.5">
            <summary className="cursor-pointer text-[11.5px] font-semibold uppercase tracking-wide text-muted">
              A conta, passo a passo
            </summary>
            <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
              Onde se lê <b>RBT12</b>, o valor é a <b>receita anual projetada</b> — o negócio não
              tem doze meses de faturamento para apurar. A fórmula do Simples é a mesma; a origem
              do número é projeção.
            </p>
            <ol className="mt-2 space-y-2">
              {memoria.map((p) => (
                <li key={p.passo} className="border-b border-linesoft pb-2 last:border-0">
                  <div className="text-[12.5px] font-semibold text-ink">{p.passo}</div>
                  <div className="text-[11.5px] text-muted">{p.formula}</div>
                  <div className="font-mono text-[11px] text-slate2">{p.substituicao}</div>
                  <div className="font-mono text-[12px] font-semibold text-accentdeep">
                    = {p.resultado}
                  </div>
                </li>
              ))}
            </ol>
          </details>
        )}

        {/* ------------------------------------------------------- EMISSÃO */}
        <div className="rounded border border-line bg-surface p-4">
          {emitido ? (
            <>
              <div className="text-[13.5px] font-semibold text-verde">
                ✓ Estudo nº {String(emitido.numero).padStart(4, "0")} emitido
              </div>
              <p className="mt-1 text-[12.5px] leading-relaxed text-slate2">
                Documento numerado, com a sua marca e verificação pública. Abra para salvar em PDF
                ou copie o link para mandar a quem pediu — e, se a decisão for tomada agora, imprima
                o termo de ciência para assinar na mesa.
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <a
                  href={`/doc/abertura/${emitido.id}`}
                  target="_blank"
                  rel="noreferrer"
                  className="rounded-sm bg-ink px-3.5 py-2 text-[13px] font-semibold text-white"
                >
                  Abrir e baixar em PDF
                </a>
                {/* O TERMO, NO MOMENTO EM QUE ELE IMPORTA — 04/12/2026.
                    Ele existia e só era alcançável pela página do estudo
                    emitido, a um clique de distância. O momento de imprimir o
                    termo é AGORA, com quem está abrindo na frente: o estudo
                    acabou de sair, a conversa está na mesa, e é o único
                    instante em que a assinatura acontece sem remarcar nada.
                    Só aparece com código — sem ele a rota é 404. */}
                {emitido.codigo && (
                  <a
                    href={`/doc/abertura/${emitido.id}/termo`}
                    target="_blank"
                    rel="noreferrer"
                    className="rounded-sm border border-ink px-3.5 py-2 text-[13px] font-semibold text-ink"
                  >
                    Termo de ciência para assinar
                  </a>
                )}
                <button
                  // ux-ok: o aviso do envio aparece logo abaixo destes botões
                  onClick={() => void enviar()}
                  disabled={enviando || !email.trim()}
                  title={!email.trim() ? "Informe o e-mail de quem vai receber" : undefined}
                  className="rounded-sm border border-accentdeep px-3.5 py-2 text-[13px] font-semibold text-accentdeep disabled:opacity-40"
                >
                  {enviando ? "Enviando…" : "Enviar por e-mail"}
                </button>
                <button
                  onClick={() => {
                    navigator.clipboard?.writeText(`${window.location.origin}/doc/abertura/${emitido.id}`);
                    setLinkCopiado(true);
                    setTimeout(() => setLinkCopiado(false), 2500);
                  }}
                  className="rounded-sm border border-line px-3.5 py-2 text-[13px] font-semibold text-slate2"
                >
                  {linkCopiado ? "Copiado ✓" : "Copiar link"}
                </button>
                <button
                  onClick={() => {
                    setEmitido(null);
                    setAvisoEnvio(null);
                  }}
                  className="rounded-sm border border-line px-3.5 py-2 text-[13px] font-semibold text-slate2"
                >
                  Fazer outro estudo
                </button>
              </div>

              {avisoEnvio && (
                <p
                  className={`mt-2 rounded-sm px-3 py-2 text-[12.5px] ${
                    avisoEnvio.ok ? "bg-verdewash text-verde" : "bg-amarelowash text-amarelo"
                  }`}
                >
                  {avisoEnvio.texto}
                </p>
              )}
            </>
          ) : (
            <>
              <button
                // ux-ok: o resultado (documento ou erro) aparece nesta caixa
                onClick={() => void emitir()}
                disabled={emitindo || !(e.receita_mensal > 0)}
                title={
                  !(e.receita_mensal > 0) ? "Informe o faturamento mensal esperado" : undefined
                }
                className="rounded-sm bg-ink px-4 py-2.5 text-[13.5px] font-semibold text-white disabled:opacity-40"
              >
                {emitindo ? "Emitindo…" : "Emitir o estudo com a minha marca"}
              </button>
              <p className="mt-2 text-[11.5px] leading-relaxed text-muted">
                A simulação acima é livre. O documento numerado, com o seu logo, o seu CRC e
                verificação pública é o que você entrega — e cobra.
              </p>
            </>
          )}

          {erro && (
            <div className="mt-3 rounded-sm border border-amarelo bg-amarelowash p-2.5">
              <p className="text-[12.5px] leading-relaxed text-slate2">{erro}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
