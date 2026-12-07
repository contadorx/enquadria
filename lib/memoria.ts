/**
 * ═══════════════════════════════════════════════════════════════════════════
 * A MEMÓRIA DE CÁLCULO — a conta em seis passos, de quem quer que seja a conta.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * POR QUE ESTE MÓDULO EXISTE, e é consequência de uma decisão de escopo de
 * 07/12/2026: o instrumento da pesquisa passa a ser só a ABERTURA, em
 * regimenaabertura.com.br, separado do SaaS de carteira.
 *
 * Isto vivia em `lib/laudo.ts`, que é módulo de carteira. O estudo de abertura
 * importava de lá — decisão certa quando foi tomada, porque a alternativa era
 * escrever uma segunda memória de cálculo e ter duas verdades divergindo na
 * primeira correção de motor.
 *
 * Com a separação, aquela importação passa a significar outra coisa: o
 * instrumento arrastava 1.322 linhas de laudo de carteira para usar ~190. E,
 * pior para a pesquisa, o fechamento de dependências do instrumento continha
 * um módulo do produto comercial — o que é exatamente o que a seção 5 pede que
 * não aconteça ("sem ligação com atividade comercial do autor").
 *
 * Então a peça MUDOU DE CASA. Não foi copiada: a regra das duas verdades
 * continua valendo, e depois da mudança existe uma casa só.
 *
 * ───────────────────────────────────────────────────────────────────────────
 * O PARÂMETRO É DECLARADO AQUI, e não emprestado da carteira.
 *
 * `memoriaDeCalculo` recebia `Pick<AnaliseGravada, ...>` — e `AnaliseGravada`
 * mora em `lib/laudo.ts`. Importar o tipo de volta recolocaria a carteira no
 * fechamento, pelo tipo em vez da função: a dependência sairia da medição e
 * continuaria existindo.
 *
 * `BaseDaMemoria` declara a forma que a função LÊ. A análise gravada da
 * carteira a satisfaz estruturalmente, sem que nenhum dos dois conheça o outro
 * — é o mesmo raciocínio de 04/12 ("o parâmetro é o que a função lê"), um passo
 * adiante. `saida` saiu da lista porque a função não a lê: conferi antes de
 * escrever.
 */
import { pct, moeda, ANEXOS_SIMPLES, type DDAS, type SegmentoCalculado as SegmentoImpresso } from "./motor";

/**
 * O QUE A MEMÓRIA DE CÁLCULO PRECISA LER — e nada além disso.
 *
 * Os números já calculados e congelados, mais os parâmetros com o dDAS. Nenhum
 * `id`, nenhuma `prioridade`, nenhum `calculado_em`: a função não os toca, e
 * exigi-los obrigaria o estudo de abertura a inventar três campos para
 * satisfazer o compilador. Campo inventado passa a parecer dado.
 */
export interface BaseDaMemoria {
  rq: number | null;
  ch: number | null;
  cl: number | null;
  re: number | null;
  fc: number | null;
  respostas: Record<string, number> | null;
  /* `| null` porque a análise gravada vem do banco, onde JSONB ausente é null e
     não undefined — e o tipo que ela satisfaz tem de aceitar o que ela é */
  parametros?: {
    ddas?: DDAS & { segmentos?: SegmentoImpresso[]; normalizado?: boolean; somaInformada?: number };
    aliquota?: number;
    das?: number;
  } | null;
}

/**
 * OS DOIS NÚMEROS QUE NÃO PRECISARAM DE COLUNA NOVA.
 *
 * `re_liquido` e `re_unico` derivam do que a análise JÁ grava — `re`, `cl` e a
 * alíquota congelada em `parametros`. Guardá-los seria criar duas colunas que
 * podem divergir do resto da linha no dia em que alguém corrigir uma e esquecer
 * a outra. Derivando, as análises antigas também passam a imprimir os dois, com
 * o mesmo número que o motor produziria hoje.
 *
 * `re_liquido`: quando o preço sobe, o IBS/CBS incide sobre o preço maior e o
 * comprador credita esse valor maior — parte do reajuste volta para ele. É este
 * número que se compara com o ganho dele, não o `re` cheio.
 *
 * `re_unico`: o reajuste necessário se a empresa praticar UMA tabela de preço.
 * O custo se espalha por toda a receita, então é o próprio `cl` — sempre menor
 * que `re`, porque `rq < 1`.
 */
/* o parâmetro é o que a função lê — ver a nota de `BaseDaMemoria` */
export function reLiquidoDe(a: Pick<BaseDaMemoria, "re" | "parametros">): number | null {
  const aliq = a.parametros?.aliquota;
  if (a.re == null || aliq == null) return null;
  return Number(a.re) * (1 - Number(aliq));
}

export function reUnicoDe(a: Pick<BaseDaMemoria, "cl">): number | null {
  return a.cl == null ? null : Number(a.cl);
}

export interface PassoCalculo {
  passo: string;
  formula: string;
  substituicao: string;
  resultado: string;
}

/**
 * Seção 4 — MEMÓRIA DE CÁLCULO.
 *
 * O critério é um só: um fiscal precisa conseguir refazer no papel. Por isso
 * cada linha traz fórmula, substituição numérica e resultado — e não apenas o
 * resultado, que é o que um relatório de sistema entrega.
 */
/**
 * O PARÂMETRO É O QUE A FUNÇÃO LÊ, não a linha inteira do banco — 04/12/2026.
 *
 * Era `AnaliseGravada`, que exige `id`, `prioridade` e `calculado_em` — três
 * campos que esta função não toca. O estudo de ABERTURA precisa da mesma
 * memória de cálculo (T2) e não tem nenhum dos três: a empresa não existe
 * ainda, não há análise gravada, não há prioridade de carteira.
 *
 * A alternativa era um cast por `unknown` do lado da abertura, com três campos
 * inventados para satisfazer o compilador. Campo inventado passa a parecer
 * dado: `calculado_em` com data falsa num objeto que alimenta documento é
 * exatamente o tipo de mentira que ninguém revisa depois. Declarar o que a
 * função usa é mais honesto e mais curto.
 */


export function memoriaDeCalculo(a: BaseDaMemoria): PassoCalculo[] {
  const p = a.parametros ?? {};
  const d = p.ddas;
  const r = a.respostas ?? {};
  const passos: PassoCalculo[] = [];
  const n = (x: number | null | undefined, casas = 4) =>
    x == null || !isFinite(x) ? "—" : x.toFixed(casas).replace(".", ",");

  /**
   * RECEITA SEGREGADA. Quando a empresa tem atividade em mais de um anexo, o
   * passo 1 deixa de ser UMA alíquota e vira uma composição: cada anexo tem a
   * sua tabela e a sua partilha de PIS/Cofins, e o dDAS é a soma ponderada
   * pela receita de cada um. Sem imprimir a composição, o laudo traria um dDAS
   * que ninguém consegue refazer com a tabela de um anexo só — que é
   * exatamente o defeito que esta seção existe para não ter.
   */
  const segs = d?.segmentos;
  if (d && segs && segs.length > 1) {
    segs.forEach((s, i) => {
      const t = ANEXOS_SIMPLES[s.anexo]?.[s.faixa - 1];
      passos.push({
        passo: `1.${i + 1} Anexo ${s.anexo} — ${pct(s.share, 1)} da receita`,
        formula:
          s.fonte === "efetiva"
            ? "[(RBT12 × nominal − deduzir) ÷ RBT12] × partilha de PIS/Cofins do anexo"
            : "alíquota nominal do topo da faixa × partilha de PIS/Cofins do anexo",
        substituicao:
          s.fonte === "efetiva" && s.rbt12 && t
            ? `[(${moeda(s.rbt12)} × ${pct(t.nominal, 2)} − ${moeda(t.deduzir)}) ÷ ${moeda(s.rbt12)}] × ${pct(s.sharePC, 2)}`
            : `Anexo ${s.anexo}, faixa ${s.faixa} — RBT12 não informada`,
        resultado: `${pct(s.aliquota, 2)} de Simples · ${pct(s.das, 3)} de PIS/Cofins no anexo`,
      });
    });
    passos.push({
      passo: "2. Parcela de PIS/Cofins embutida no DAS (receita segregada)",
      formula: "dDAS = Σ (participação do anexo × PIS/Cofins do anexo)",
      substituicao: segs.map((s) => `${pct(s.share, 1)} × ${pct(s.das, 3)}`).join("  +  "),
      resultado: `dDAS = ${pct(d.das, 3)} da receita total`,
    });
  } else if (d) {
    /* A SUBSTITUIÇÃO LÊ O QUE FOI CONGELADO — 08/08/2026.
       Isto ia buscar a linha em `ANEXOS_SIMPLES` na hora de renderizar, e a
       tabela é constante viva (mudou na 6ª faixa em 05/08). Um laudo de julho
       reaberto hoje imprimia a nominal de hoje dentro de uma conta cuja
       alíquota foi congelada ontem — a substituição parava de fechar com o
       resultado, justamente na tabela que existe para ser refeita no papel.
       A tabela viva fica como reserva para as análises anteriores a esta data,
       que não têm as células gravadas. */
    const tabela =
      d.nominal != null && d.deduzir != null
        ? { nominal: d.nominal, deduzir: d.deduzir }
        : ANEXOS_SIMPLES[d.anexo]?.[d.faixa - 1];
    if (d.fonte === "efetiva" && d.rbt12 && tabela) {
      passos.push({
        passo: "1. Alíquota efetiva do Simples Nacional",
        formula: "(RBT12 × alíquota nominal − parcela a deduzir) ÷ RBT12",
        substituicao: `(${moeda(d.rbt12)} × ${pct(tabela.nominal, 2)} − ${moeda(tabela.deduzir)}) ÷ ${moeda(d.rbt12)}`,
        resultado: `${pct(d.aliquota, 2)}  (Anexo ${d.anexo}, faixa ${d.faixa})`,
      });
    } else {
      passos.push({
        passo: "1. Alíquota do Simples Nacional (estimada)",
        formula: "alíquota nominal do topo da faixa",
        substituicao: `Anexo ${d.anexo}, faixa ${d.faixa} — RBT12 não informada`,
        resultado: `${pct(d.aliquota, 2)}  (estimativa conservadora)`,
      });
    }
    passos.push({
      passo: "2. Parcela de PIS/Cofins embutida no DAS",
      formula: "alíquota do Simples × partilha de PIS/Cofins da faixa",
      substituicao: `${pct(d.aliquota, 2)} × ${pct(d.sharePC, 2)}`,
      resultado: `dDAS = ${pct(d.das, 3)} da receita`,
    });
  }

  if (r.b2b != null && r.qual != null) {
    passos.push({
      passo: "3. Receita qualificada",
      formula: "rq = vendas a PJ × PJ que aproveitam crédito",
      substituicao: `${n(r.b2b, 3)} × ${n(r.qual, 3)}`,
      resultado: `rq = ${pct(a.rq ?? 0)}`,
    });
  }
  if (p.aliquota != null && r.cred != null) {
    passos.push({
      passo: "4. Carga híbrida sobre a base",
      formula: "ch = alíquota IBS+CBS × (1 − compras com crédito)",
      substituicao: `${n(p.aliquota, 4)} × (1 − ${n(r.cred, 3)})`,
      resultado: `ch = ${pct(a.ch ?? 0)}`,
    });
  }
  if (a.ch != null && p.das != null) {
    passos.push({
      passo: "5. Custo líquido da empresa",
      formula: "cl = ch − dDAS",
      substituicao: `${n(Number(a.ch), 4)} − ${n(p.das, 5)}`,
      resultado: `cl = ${pct(Number(a.cl ?? 0))}`,
    });
  }
  if (a.cl != null && a.rq != null) {
    passos.push({
      passo: "6. Repasse de equilíbrio",
      formula: "re = cl ÷ rq",
      substituicao: `${n(Number(a.cl), 4)} ÷ ${n(Number(a.rq), 3)}`,
      resultado: `re = ${pct(Number(a.re ?? 0))}`,
    });
  }
  if (p.aliquota != null && p.das != null) {
    passos.push({
      passo: "7. Folga do adquirente",
      formula: "fc = alíquota IBS+CBS − dDAS",
      substituicao: `${n(p.aliquota, 4)} − ${n(p.das, 5)}`,
      resultado: `fc = ${pct(Number(a.fc ?? 0))}`,
    });
  }
  /**
   * O PASSO 8 É NOVO, e existe para o laudo não parecer errado.
   *
   * A comparação da decisão não é `re` contra `fc` — é `re × (1 − alíquota)`
   * contra `fc`. Sem este passo escrito, quem confere a conta encontra um
   * número na seção da recomendação que não sai de nenhuma linha da memória, e
   * conclui que o documento errou.
   *
   * A razão: quando o preço sobe, o IBS/CBS incide sobre o preço maior e o
   * comprador credita esse valor maior. Parte do reajuste volta para ele.
   */
  const liqM = reLiquidoDe(a);
  if (liqM != null && p.aliquota != null) {
    const liq = liqM;
    passos.push({
      passo: "8. O reajuste como o comprador sente",
      formula: "re líquido = re × (1 − alíquota IBS+CBS)",
      substituicao: `${n(Number(a.re), 4)} × (1 − ${n(Number(p.aliquota), 4)})`,
      resultado: `${pct(liq)} — parte do reajuste volta a ele como crédito`,
    });
  }
  if (a.fc != null && liqM != null) {
    const liq = liqM;
    passos.push({
      passo: "9. Folga da negociação",
      formula: "folga = fc − re líquido",
      substituicao: `${n(Number(a.fc), 4)} − ${n(liq, 4)}`,
      /* uma casa, como nas seções 5 e 7 — "4,16" aqui contra "4,2" lá era o
         mesmo número parecendo dois */
      resultado: `${((Number(a.fc) - liq) * 100).toFixed(1).replace(".", ",")} pontos percentuais`,
    });
  }
  /**
   * O CENÁRIO DE TABELA ÚNICA — o caminho que o motor não usa e o empresário
   * pode ter. Medido: em 636 de 1.694 combinações a tabela única fecha onde a
   * diferenciada não fecha, e em nenhuma o contrário.
   */
  const unicoM = reUnicoDe(a);
  if (unicoM != null && unicoM > 0) {
    passos.push({
      passo: "10. E se a empresa tiver uma tabela só",
      formula: "re único = cl (o custo se espalha por toda a receita)",
      substituicao: `${n(unicoM, 4)}`,
      resultado: `${pct(unicoM)} de reajuste em TODOS os preços`,
    });
  }
  return passos;
}
