import { BotaoImprimir } from "@/components/BotaoImprimir";
import { assinaturaTecnica, mostrarNomeEscrito, type Escritorio } from "@/lib/escritorio";
import { CSS_IMPRESSAO } from "@/lib/impressao";
import { ROTULO_SETOR } from "@/lib/comparativo";
import type { EstudoAbertura } from "@/lib/abertura";
import {
  termoDaAbertura, custoDeAdiarNaAbertura, ROTULO_ADIAR_ABERTURA,
} from "@/lib/termo-abertura";

/**
 * A FOLHA DO TERMO DA ABERTURA — e ela é de ASSINAR NO PAPEL, de propósito.
 *
 * POR QUE NÃO É ASSINATURA ELETRÔNICA, como a da carteira. A assinatura própria
 * do termo de carteira depende de tabela, token público, hash do conteúdo
 * canônico e trilha de auditoria (lib/esign.ts, migration 0001, /api/assinar).
 * Nada disso existe para a abertura, e meia-implementação disso é pior que
 * nenhuma: um token que não expira, ou um hash que não cobre a decisão, produz
 * documento que PARECE prova e não é. A rota do termo de carteira tem essa
 * frase escrita nela desde 05/08 — "um hash feito antes de a decisão existir
 * não cobre a decisão, e é ela que o termo prova".
 *
 * Então esta folha faz a coisa honesta no tempo que há: imprime o termo
 * completo, com as três decisões como CAIXAS A MARCAR e o campo do motivo em
 * branco. Quem decide escreve e assina à mão. Para o campo da pesquisa
 * (ago/2027 a mar/2028) isso é evidência suficiente da proposição 3 — e é
 * exatamente como o termo circula hoje na maioria dos escritórios.
 *
 * ───────────────────────────────────────────────────────────────────────────
 * A FOLHA SE RECUSA A IMPRIMIR quando há impedimento, e isto não é detalhe de
 * interface: é a trava do documento. Ver `impedimentoDoTermo`. Imprimir o termo
 * com a premissa decisiva em branco colocaria "não compensa" num papel que
 * alguém assina, sobre um negócio em que ninguém verificou se compensa — e
 * papel assinado não se corrige com deploy.
 */

export interface DadosTermoAbertura {
  numero: number;
  emitido_em: string;
  /** OPCIONAL desde a M7, seção 4.3 — o código é que identifica o caso */
  nome_negocio: string | null;
  codigo: string;
  responsavel?: string | null;
  estudo: EstudoAbertura;
  escritorio: Escritorio | null;
  /** o link do estudo que embasa — termo sem o estudo ao lado é opinião */
  estudo_url?: string | null;
}

export function FolhaTermoAbertura({ dados }: { dados: DadosTermoAbertura }) {
  const { escritorio: t, estudo } = dados;
  const termo = termoDaAbertura(estudo, dados.codigo, dados.nome_negocio);
  const e = estudo.entrada;
  const dataEmissao = new Date(dados.emitido_em).toLocaleDateString("pt-BR");

  if (termo.impedimento) {
    return (
      <div className="doc">
        <div className="sheet">
          <h1>Este termo não pode ser emitido</h1>
          <p className="imp">{termo.impedimento}</p>
          <p>
            O estudo nº {dados.numero} continua disponível e válido como análise. O que falta é a
            resposta que o termo precisa afirmar — e um termo assinado afirmando o que ninguém
            verificou é o único documento deste produto que não tem conserto depois.
          </p>
        </div>
        <style dangerouslySetInnerHTML={{ __html: ESTILO }} />
      </div>
    );
  }

  return (
    <div className="doc">
      <div className="no-print acao">
        <BotaoImprimir rotulo="Imprimir para assinatura" />
      </div>

      <div className="sheet">
        <div className="brand">
          <div className="firmwrap">
            {t?.logo_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={t.logo_url} alt="" className="logo" />
            )}
            <div>
              {mostrarNomeEscrito(t) && <div className="firm">{t?.nome ?? "Escritório"}</div>}
              {t?.crc && <div className="crc">{t.crc}</div>}
            </div>
          </div>
          <div className="wm">TERMO Nº {String(dados.numero).padStart(4, "0")}</div>
        </div>

        <h1>Termo de ciência e decisão — abertura de empresa</h1>
        <div className="meta">
          {termo.titulo} · {ROTULO_SETOR[e.setor]} · prazo: {termo.prazo}
        </div>

        {/* A RECOMENDAÇÃO VEM ANTES DA DECISÃO, e não é o título. Mesma ordem do
            termo de carteira, pelo mesmo motivo escrito em lib/termo.ts: se a
            recomendação virar o destaque, o papel passa a parecer que quem
            decidiu foi o contador — o oposto do objetivo. */}
        <div className="sec">O que o estudo recomenda</div>
        <p className="rec">
          <b>{termo.recomendacao.decisao === "optar" ? "Optar" : "Permanecer"}</b> — {termo.recomendacao.titulo}
        </p>
        <div className="sec">Com base em</div>
        <ul>
          {termo.recomendacao.baseado_em.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        {dados.estudo_url && (
          <p className="tiny">
            A memória de cálculo completa está no estudo nº {dados.numero}, emitido em {dataEmissao}
            {" "}e arquivado no escritório.
          </p>
        )}

        {/* OS GATILHOS: a parte que só este termo tem. Quem acabou de abrir não
            tem histórico com que conferir a projeção — precisa saber a partir de
            que valor em reais a resposta deixa de valer. */}
        {termo.gatilhos.length > 0 && (
          <>
            <div className="sec">O que acompanhar — e a partir de quanto me avisar</div>
            <ul>
              {termo.gatilhos.map((g) => (
                <li key={g}>{g}</li>
              ))}
            </ul>
          </>
        )}

        <div className="sec">Ciência dos efeitos</div>
        <ol className="cie">
          {termo.clausulas.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ol>

        <div className="sec">O custo de não decidir nesta janela</div>
        <p>{custoDeAdiarNaAbertura()}</p>

        {/*
          A DECISÃO É DE QUEM ABRE, e o papel sai em branco nesse campo.
          Preencher a decisão na emissão é o defeito que o termo de carteira
          levou meses para corrigir: o cliente assinava embaixo de uma decisão
          que nunca declarou. Aqui as três caixas saem vazias e o motivo é linha
          para escrever à mão — inclusive porque as razões reais costumam ser
          coisas que o sistema não conhece nem deve fingir que conhece.
        */}
        <div className="sec">A decisão de quem está abrindo o negócio</div>
        <div className="dec">
          {(["seguir", "divergir", "adiar"] as const).map((k) => (
            <div className="opt" key={k}>
              <span className="box" aria-hidden="true" /> {ROTULO_ADIAR_ABERTURA[k]}
            </div>
          ))}
          <div className="motivo">
            Motivo, quando a decisão for diferente da recomendada (escreva com as suas palavras —
            é a sua razão que o documento registra, não a interpretação do contador):
            <div className="linha" />
            <div className="linha" />
          </div>
        </div>

        <div className="assin">
          <div className="col">
            <div className="rubrica" />
            <div className="rot">Quem está abrindo o negócio — nome e assinatura</div>
            <div className="rot">Data: ____ / ____ / ________</div>
          </div>
          <div className="col">
            <div className="rubrica" />
            <div className="rot">{assinaturaTecnica(t)}</div>
          </div>
        </div>

        <div className="foot">
          Termo de ciência lavrado a partir do estudo de abertura nº {dados.numero}. Os valores são
          projeção informada por quem está abrindo o negócio, não apuração: não há escrituração a
          conferir na data deste termo. Não constitui garantia de resultado nem consideração de
          substituição tributária, benefícios setoriais, Imposto Seletivo, regimes específicos ou
          custo de conformidade. A responsabilidade técnica do cálculo é do profissional que assina;
          a decisão e o resultado comercial da negociação de preço são de quem abre o negócio.
        </div>
      </div>

      <style dangerouslySetInnerHTML={{ __html: ESTILO }} />
    </div>
  );
}

const ESTILO = `
  ${CSS_IMPRESSAO}
  .doc { max-width: 820px; margin: 0 auto; padding: 24px; }
  .acao { display: flex; justify-content: flex-end; margin-bottom: 14px; }
  .sheet { background: #fff; border: 1px solid #E2E8F0; border-radius: 8px; padding: 44px 46px; color: #334155; font-size: 12.5px; line-height: 1.62; }
  .brand { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #0B1220; padding-bottom: 12px; margin-bottom: 22px; }
  .firmwrap { display: flex; align-items: center; gap: 12px; }
  .logo { max-height: 40px; max-width: 140px; object-fit: contain; }
  .firm { font-weight: 800; font-size: 17px; color: #0F172A; letter-spacing: -.01em; }
  .crc { font-size: 11px; color: #64748B; text-transform: uppercase; letter-spacing: .06em; margin-top: 3px; }
  .wm { font-family: 'IBM Plex Mono', monospace; font-size: 10px; color: #94A3B8; text-align: right; letter-spacing: .08em; }
  h1 { font-size: 19px; color: #0F172A; letter-spacing: -.02em; margin: 0 0 4px; }
  .meta { font-family: 'IBM Plex Mono', monospace; font-size: 11px; color: #64748B; margin-bottom: 18px; }
  .sec { font-family: 'IBM Plex Mono', monospace; font-size: 9.5px; letter-spacing: .14em; text-transform: uppercase; color: #0E7490; margin: 22px 0 7px; }
  .rec { font-size: 14px; color: #0F172A; margin: 0; }
  ul, ol { margin: 0 0 4px 18px; padding: 0; }
  li { margin-bottom: 6px; }
  ol.cie li { margin-bottom: 8px; }
  .tiny { font-size: 11px; color: #64748B; margin-top: 8px; }
  .imp { background: #FEF3C7; border-left: 3px solid #B45309; padding: 12px 14px; color: #78350F; }
  .dec { border: 1px solid #CBD5E1; border-radius: 6px; padding: 14px 16px; }
  .opt { display: flex; align-items: center; gap: 10px; margin-bottom: 9px; font-size: 13px; color: #0F172A; }
  .box { display: inline-block; width: 13px; height: 13px; border: 1.5px solid #334155; border-radius: 2px; flex: none; }
  .motivo { margin-top: 12px; font-size: 11.5px; color: #64748B; }
  .linha { border-bottom: 1px solid #94A3B8; height: 22px; margin-top: 10px; }
  .assin { display: flex; gap: 40px; margin-top: 34px; }
  .col { flex: 1; }
  .rubrica { border-bottom: 1px solid #334155; height: 46px; }
  .rot { font-size: 10.5px; color: #64748B; margin-top: 5px; }
  .foot { margin-top: 30px; border-top: 1px solid #E2E8F0; padding-top: 12px; font-size: 10.5px; color: #64748B; line-height: 1.55; }
`;
