/**
 * O CALENDÁRIO DA OPÇÃO — fonte única das datas, e agora com SOBREPOSIÇÃO.
 *
 * ATUALIZADO EM 03/12/2026 pela Resolução CGSN nº 194/2026 (assinada em 25/09,
 * publicada no DOU de 28/09/2026), que alterou a 186/2026. O que mudou não foi
 * só uma data: mudou a FORMA do calendário.
 *
 * ANTES, e era isso que este arquivo modelava: cinco fases em fila indiana.
 * A janela fechava em 30/09, a alíquota saía até 31/10, o cancelamento ia até
 * 30/11. Uma de cada vez, e `faseDaJanela` devolvia a primeira que casasse.
 *
 * AGORA TRÊS PRAZOS CORREM JUNTOS:
 *
 *     opção, regra geral ...... 01/09 a 30/10/2026   (já encerrada)
 *     alíquota de referência ... até 15/12/2026       (Senado, art. 347)
 *     cancelamento ............. 03/11 a 20/12/2026   (irretratável)
 *     ABERTURA ................. 31/10 a 31/12/2026   ← a que importa aqui
 *
 * A ÚLTIMA É A QUE SUSTENTA ESTA VERSÃO DO PRODUTO. A resolução diz que as
 * regras gerais de prazo NÃO se aplicam a quem obteve CNPJ entre 31/10 e
 * 31/12/2026. Ou seja: para empresa que está abrindo agora, a decisão continua
 * viva depois de a janela geral ter fechado — e é a única hipótese em que
 * continua. É exatamente o objeto desta versão, e por isso ganhou fase própria
 * em vez de ser encaixada na régua antiga.
 *
 * COMO A SOBREPOSIÇÃO É RESOLVIDA: `faseDaJanela` continua devolvendo UMA fase,
 * porque o selo do cockpit é um só. A ordem de prioridade está em `faseDaJanela`
 * e é explícita — abertura primeiro, porque é o prazo que ainda admite decisão
 * nova; os outros dois descrevem o que fazer com decisão já tomada.
 *
 * AS DATAS SÃO DE FONTE SECUNDÁRIA. Conferi em portais e escritórios, não no
 * texto do DOU: o PDF que achei vinha com trechos cortados. Os §§ 1º e 2º da
 * 194/2026 são o que fixa a regra da abertura — confira no texto oficial antes
 * de citar a data em documento que saia daqui.
 *
 * Um produto de janela morre em outubro. Um produto de CALENDÁRIO atravessa.
 */

export const JANELA = {
  abre: "2026-09-01",
  /** Res. CGSN 194/2026: era 30/09, prorrogado para 30/10 */
  fecha: "2026-10-30",
  efeito: "janeiro a junho de 2027",
  /** Res. CGSN 194/2026: era "até 30/11"; virou 03/11 a 20/12, irretratável */
  cancelavel_ate: "2026-12-20",
};

export const MARCOS = {
  abre: JANELA.abre,
  fecha: JANELA.fecha,

  /**
   * A JANELA DA ABERTURA — o centro desta versão.
   *
   * Res. CGSN 194/2026, §§ 1º e 2º: as regras gerais de prazo não alcançam
   * quem obteve CNPJ neste intervalo. Para o Simples em si a exceção começa em
   * 16/10; para a opção pelo regime regular de IBS/CBS, em 31/10.
   */
  abertura_de: "2026-10-31",
  abertura_ate: "2026-12-31",

  /**
   * Prazo do Senado para fixar a alíquota de referência por resolução
   * (art. 347). O TCU já entregou o cálculo — Acórdão 2933/2026, de 28/10/2026,
   * 11,3468% arredondado para 11,3%. As fontes divergem entre 15/12 e 22/12
   * para o prazo final; fico com a mais curta, porque errar para menos faz o
   * produto avisar antes, e errar para mais faz ele avisar tarde.
   */
  aliquota_ate: "2026-12-15",

  /** Res. CGSN 194/2026: o cancelamento abre em 03/11 e é irretratável */
  cancelavel_de: "2026-11-03",
  cancelavel_ate: JANELA.cancelavel_ate,
  efeito_inicio: "2027-01-01",
  efeito_fim: "2027-06-30",
  /**
   * A PRÓXIMA JANELA É PREVISÃO, NÃO NORMA PUBLICADA.
   *
   * A opção é semestral, então existe uma janela para o segundo semestre de
   * 2027 — mas a data ainda não saiu. Marcar como prevista é o que separa
   * "prepare-se" de "está na lei", e o produto inteiro se sustenta em não
   * confundir os dois.
   */
  proxima_prevista: "2027-03-01",
  proxima_confirmada: false,
};

/**
 * A OPÇÃO NA ABERTURA PODE VALER DESDE O INÍCIO DA ATIVIDADE, e isso não é
 * detalhe de prazo: é o que diferencia o estudo de abertura do estudo de
 * carteira. A empresa de carteira escolhe para um semestre que começa em
 * janeiro; a que está abrindo escolhe para valer desde o primeiro dia dela.
 *
 * Fica como constante, e não como texto solto na tela, porque o laudo e o termo
 * precisam dizer a mesma coisa que a interface.
 */
/**
 * A DATA COMO O DOCUMENTO A ESCREVE — "2026-10-30" vira "30/10/2026".
 *
 * Mora aqui porque é aqui que as datas moram. Cada folha que formatava por
 * conta própria era uma cópia a mais para reapontar quando a norma mudasse —
 * e foi exatamente o que aconteceu em 04/12/2026: nove módulos e oito
 * componentes afirmando prazo revogado, cada um com a sua string.
 */
export function dataDoMarco(iso: string): string {
  const [a, m, d] = iso.split("-");
  return `${d}/${m}/${a}`;
}

/**
 * O PRAZO LEGAL EM UMA LINHA — o cabeçalho do termo e do relatório.
 *
 * DERIVADO, e isto é o conserto. `components/FolhaTermo.tsx` imprimia
 * "1 a 30 de setembro de 2026" cravado no JSX, no cabeçalho do documento que o
 * cliente ASSINA — a data que a Resolução CGSN 194/2026 revogou. A trava de
 * datas que eu escrevi horas antes varria `lib/` e o HTML do site público;
 * `components/` ficou de fora, e era lá que estava o documento.
 */
export const PRAZO_LEGAL =
  `${dataDoMarco(JANELA.abre)} a ${dataDoMarco(JANELA.fecha)} · efeito ${JANELA.efeito}`;

export const EFEITO_NA_ABERTURA =
  "Na abertura, a opção pode produzir efeito desde o início da atividade — e não " +
  "a partir de janeiro, como na janela da carteira.";

export interface EstadoJanela {
  /** dias que faltam para 30/09; 0 depois do fechamento */
  dias: number;
  /** posição na régua, 0 a 100 */
  posPct: number;
  /** antes de 1º de setembro a janela ainda não abriu */
  aberta: boolean;
  encerrada: boolean;
}

/**
 * Calculado sempre no SERVIDOR e passado por prop. Chamar `Date` dentro de um
 * componente de cliente faz servidor e navegador renderizarem valores
 * diferentes — e a hidratação quebra sem dizer por quê.
 */
export function estadoDaJanela(agora = Date.now()): EstadoJanela {
  const ini = new Date(JANELA.abre).getTime();
  const fim = new Date(JANELA.fecha).getTime();
  return {
    dias: Math.max(Math.ceil((fim - agora) / 86400000), 0),
    posPct: Math.round(Math.min(Math.max((agora - ini) / (fim - ini), 0), 1) * 100),
    aberta: agora >= ini && agora <= fim,
    encerrada: agora > fim,
  };
}

/* ══════════════════════════════════════════════════════════════════════
   AS FASES DO CALENDÁRIO
   ══════════════════════════════════════════════════════════════════════ */

export type Fase =
  | "antes"        // ainda não abriu
  | "aberta"       // 01/09 a 30/10 — a decisão da carteira
  | "abertura"     // 31/10 a 31/12 — quem abriu CNPJ agora ainda decide
  | "aliquota"     // até 15/12 — a alíquota está sendo fixada
  | "cancelamento" // 03/11 a 20/12 — última chance de desfazer
  | "efeito"       // 01/12 até a próxima janela — o regime rodando
  | "proxima";     // a partir da próxima janela prevista

export interface FaseAtual {
  fase: Fase;
  /** o que aparece no selo do cockpit */
  selo: string;
  /** a frase que explica o que fazer agora */
  chamada: string;
  /** dias até o marco desta fase; null quando não há contagem */
  dias: number | null;
  /** a data do marco desta fase, em ISO */
  marco: string | null;
  /** true quando a data é previsão, não norma publicada */
  previsto: boolean;
}

/**
 * O SUBTÍTULO DO COCKPIT — acrescentado em 08/08/2026.
 *
 * A linha embaixo de "Cockpit da carteira" era uma string fixa: "N de M
 * clientes precisam decidir até 30 de setembro". Em março de 2027 ela ainda
 * diria isso — o produto pedindo uma decisão cujo prazo passou há seis meses,
 * ao lado de um selo que já sabia que a fase era outra. As seis fases existiam
 * neste arquivo e a frase principal da tela não consultava nenhuma.
 *
 * O número de empresas é o mesmo em todas as fases: quem tem trabalho tem
 * trabalho. O que muda é o prazo que faz aquele trabalho valer agora.
 */
export function chamadaDaCarteira(fase: Fase, decidem: number, importadas: number): string {
  if (decidem <= 0) return `${importadas} clientes na carteira.`;

  switch (fase) {
    case "antes":
      return `${decidem} de ${importadas} clientes precisam decidir na janela de setembro.`;
    case "aberta":
      return `${decidem} de ${importadas} clientes precisam decidir até 30 de outubro.`;
    case "abertura":
      return `${decidem} de ${importadas} clientes sem decisão. A janela geral fechou — quem abriu CNPJ a partir de 31/10 ainda decide, até 31/12.`;
    case "aliquota":
      return `${decidem} de ${importadas} clientes seguem sem decisão registrada — e a alíquota de referência sai até 15/12.`;
    case "cancelamento":
      return `${decidem} de ${importadas} clientes sem decisão registrada. A opção ainda pode ser cancelada até 20/12.`;
    case "efeito":
      return `${decidem} de ${importadas} clientes entram na próxima janela sem decisão da anterior.`;
    default:
      return `${decidem} de ${importadas} clientes chegam à nova janela sem decisão registrada.`;
  }
}

const fimDoDia = (iso: string) => new Date(iso + "T23:59:59Z").getTime();

/**
 * Dias que FALTAM, contados até o início do dia do marco — o mesmo critério do
 * `estadoDaJanela` acima. Se um contasse o dia corrente e o outro não, o selo
 * do cockpit e a contagem da régua mostrariam números diferentes para o mesmo
 * prazo, e o contador não teria como saber qual acreditar.
 *
 * No próprio dia do marco devolve 0, e quem exibe traduz isso para
 * "último dia" — que é a informação que importa.
 */
const faltam = (iso: string, agora: number) =>
  Math.max(Math.ceil((new Date(iso + "T00:00:00Z").getTime() - agora) / 86400000), 0);

export function faseDaJanela(agora = Date.now()): FaseAtual {
  if (agora < new Date(MARCOS.abre + "T00:00:00Z").getTime()) {
    return {
      fase: "antes",
      selo:
        faltam(MARCOS.abre, agora) > 0 ? `abre em ${faltam(MARCOS.abre, agora)} dias` : "abre hoje",
      chamada:
        "A janela abre em 1º de setembro. Use o tempo para triar a carteira e chegar no dia 1 com a fila pronta.",
      dias: faltam(MARCOS.abre, agora),
      marco: MARCOS.abre,
      previsto: false,
    };
  }

  if (agora <= fimDoDia(MARCOS.fecha)) {
    const d = faltam(MARCOS.fecha, agora);
    return {
      fase: "aberta",
      selo: d > 1 ? `faltam ${d} dias` : "último dia",
      chamada:
        "A janela está aberta. Depois de 30/10 a decisão fica travada pelo semestre inteiro.",
      dias: d,
      marco: MARCOS.fecha,
      previsto: false,
    };
  }

  /* ─────────────────────────────────────────── a abertura vem primeiro ──
   * Dos três prazos que correm juntos agora, este é o único que ainda admite
   * DECISÃO NOVA — os outros dois descrevem o que fazer com decisão já tomada.
   * Um selo só cabe na tela, e quem tem prazo para decidir vê o dele. */
  if (agora >= new Date(MARCOS.abertura_de + "T00:00:00Z").getTime()
      && agora <= fimDoDia(MARCOS.abertura_ate)) {
    const d = faltam(MARCOS.abertura_ate, agora);
    return {
      fase: "abertura",
      selo: d > 1 ? `abertura: faltam ${d} dias` : "abertura: último dia",
      chamada:
        "A janela geral fechou em 30/10. Quem obteve CNPJ a partir de 31/10 não está " +
        "sujeito a esse prazo e decide até 31/12 — e, na abertura, a opção pode valer " +
        "desde o início da atividade.",
      dias: d,
      marco: MARCOS.abertura_ate,
      previsto: false,
    };
  }

  if (agora <= fimDoDia(MARCOS.aliquota_ate)) {
    return {
      fase: "aliquota",
      selo:
        faltam(MARCOS.aliquota_ate, agora) > 0
          ? `alíquota em ${faltam(MARCOS.aliquota_ate, agora)} dias`
          : "alíquota sai hoje",
      chamada:
        "A janela fechou, mas a alíquota de referência só é fixada até 15/12. O TCU já " +
        "entregou o cálculo (11,3%); falta a resolução do Senado. Todo estudo emitido " +
        "antes disso parte de estimativa, e diz isso.",
      dias: faltam(MARCOS.aliquota_ate, agora),
      marco: MARCOS.aliquota_ate,
      previsto: false,
    };
  }

  if (agora <= fimDoDia(MARCOS.cancelavel_ate)) {
    return {
      fase: "cancelamento",
      selo:
        faltam(MARCOS.cancelavel_ate, agora) > 0
          ? `cancelar: faltam ${faltam(MARCOS.cancelavel_ate, agora)} dias`
          : "último dia para cancelar",
      chamada:
        "Com a alíquota fixada, dá para refazer a conta de quem optou — e cancelar a opção " +
        "até 20/12 para quem a conta não fechou. O cancelamento é irretratável.",
      dias: faltam(MARCOS.cancelavel_ate, agora),
      marco: MARCOS.cancelavel_ate,
      previsto: false,
    };
  }

  if (agora <= fimDoDia(MARCOS.proxima_prevista)) {
    return {
      fase: "efeito",
      selo: "próxima janela em 2027",
      chamada:
        "O regime escolhido vale de janeiro a junho de 2027. A opção é semestral: a mesma " +
        "carteira volta à mesa na próxima janela, prevista para março.",
      dias: faltam(MARCOS.proxima_prevista, agora),
      marco: MARCOS.proxima_prevista,
      previsto: !MARCOS.proxima_confirmada,
    };
  }

  return {
    fase: "proxima",
    selo: "nova janela",
    chamada:
      "Nova janela de opção. A carteira triada do ano passado é o ponto de partida — e agora " +
      "com seis meses de histórico para comparar.",
    dias: null,
    marco: null,
    previsto: !MARCOS.proxima_confirmada,
  };
}
