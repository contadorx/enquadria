import {
  compararRegimes,
  premissasDoSetor,
  anexoDoSetor,
  fatorR,
  PREMISSAS_PADRAO,
  TETOS,
  type EntradaComparativo,
  type Premissas,
  type ResultadoComparativo,
  type ResultadoRegime,
  type Setor,
} from "./comparativo";
/**
 * A MEMÓRIA DE CÁLCULO DA ABERTURA É A MESMA DA CARTEIRA — T2, 04/12/2026.
 *
 * `lib/laudo.ts` não importa nada daqui, então a direção abertura → laudo não
 * fecha ciclo. Importar é o ponto: a alternativa seria escrever os seis passos
 * de novo, e aí teríamos duas memórias de cálculo divergindo na primeira
 * correção de motor — num produto cuja seção 5 promete reprodutibilidade.
 */
import { memoriaDeCalculo, type PassoCalculo } from "./memoria";
import {
  decidir,
  dDASefetivo,
  PARAMETROS_2027,
  SAIDAS,
  type Respostas,
  type Resultado,
  type Saida,
} from "./motor";

/**
 * ESTUDO DE ABERTURA — o serviço que sobrevive a 30 de setembro.
 *
 * POR QUE ISTO EXISTE. A janela de opção fecha em 30/09/2026 e leva junto a
 * pergunta que trouxe o contador para cá. Se o produto não responder outra
 * pergunta a partir de 01/10, ele vira uma assinatura sem uso — e assinatura
 * sem uso não renova, por melhor que tenha sido o mês de setembro.
 *
 * A pergunta seguinte não tem prazo: **em que regime esta empresa deve
 * nascer?** Ela chega ao escritório o ano inteiro, vem de quem ainda não é
 * cliente, e hoje é respondida de cabeça ou numa planilha que o contador
 * refaz toda vez.
 *
 * O QUE ESTE MOTOR ACRESCENTA ao comparativo que já existe (lib/comparativo):
 *
 *  1. RECEITA É CHUTE, E CHUTE PRECISA DE FAIXA. Empresa que não existe não
 *     tem RBT12: tem uma projeção do sócio, quase sempre otimista. Rodar um
 *     cenário só e imprimir "Simples" seria dar precisão que o dado não tem.
 *     Três cenários mostram se a resposta MUDA quando o faturamento vem
 *     abaixo do esperado — e é essa mudança, quando existe, que vale o
 *     honorário.
 *
 *  2. FATOR R É DECISÃO DE ABERTURA, não de apuração. No serviço, a diferença
 *     entre o Anexo III e o V é enorme, e quem decide é a folha — que na
 *     abertura ainda está sendo desenhada. O motor calcula o pró-labore que
 *     leva ao Anexo III e diz, com os dois números na mesa, se compensa.
 *
 *  3. O CLIENTE DELE JÁ IMPORTA. Nascer no Simples puro vendendo para PJ é
 *     entrar em 2027 entregando crédito zero ao comprador. Isso não aparece
 *     em nenhuma conta de carga tributária — e é o que o Enquadria sabe.
 *
 * Tudo é PREMISSA declarada, como no resto do produto: alíquota de CBS ainda
 * não publicada, receita projetada pelo sócio, margem estimada. O documento
 * imprime as três coisas.
 */

export interface EntradaAbertura {
  /** como o negócio será chamado no documento */
  nome_negocio: string;
  setor: Setor;
  /** faturamento MENSAL esperado — é assim que o sócio pensa */
  receita_mensal: number;
  /** salários mensais previstos, SEM o pró-labore */
  folha_mensal: number;
  /** pró-labore mensal previsto dos sócios */
  prolabore_mensal: number;
  /** fração da receita em compras que geram crédito de IBS/CBS */
  compras_credito: number;
  /** lucro esperado como fração da receita */
  margem_lucro: number;
  /**
   * FRAÇÃO da receita vendida a outras empresas (PJ), de 0 a 1.
   *
   * ERA UM BOOLEANO ATÉ 04/12/2026 (`vende_para_pj`), e o booleano era a
   * entrada errada para esta pergunta. Quem abre uma oficina que atende 60%
   * frota de empresa e 40% carro de pessoa física não é nem "vende para PJ" nem
   * "vende para consumidor final" — e era obrigado a escolher um dos dois.
   *
   * Pior: a escolha mudava o ALERTA do documento e nada mais. O estudo
   * recomendava o mesmo regime nos dois casos, porque o comparador só pesa
   * carga própria (é o que a M3 conserta). O contador lia dois documentos
   * diferentes com a mesma conta.
   *
   * O LIMIAR DE 0,30 NÃO FOI INVENTADO AQUI. O motor trata `rq = b2b × qual`
   * abaixo de `rqMin = 0,30` como "não há a quem repassar" (lib/motor.ts). Como
   * `qual ≤ 1`, uma parcela de PJ abaixo de 0,30 força `rq < 0,30` seja qual for
   * o aproveitamento de crédito dos clientes — é aritmética, não convenção
   * nova. Acima de 0,30 a decisão PODE existir, e aí depende do `qual`, que a
   * M3 vai perguntar.
   *
   * Registros antigos não têm este campo. Use `fracaoPJ()`, nunca `e.venda_pj`
   * direto: documento emitido é prova, e prova que muda de forma ao ser reaberta
   * não é prova.
   */
  venda_pj: number;
  /**
   * Q2 do motor (`qual`) · fração DOS CLIENTES PJ que aproveita crédito
   * integral de IBS/CBS, de 0 a 1.
   *
   * ENTROU NA M3 (04/12/2026), e é a entrada sem a qual `decidir()` não pode
   * ser chamado com honestidade. `venda_pj` diz quanto da receita vai para
   * empresa; esta diz quantas DAQUELAS empresas conseguem usar o crédito. O
   * motor multiplica as duas: `rq = b2b × qual`.
   *
   * A distinção não é preciosismo. Uma transportadora que fatura 100% para
   * indústria tem b2b = 1; se essas indústrias são do Simples, qual é baixo e
   * o crédito que ela entregaria não serve para ninguém. Tratar b2b como se
   * fosse rq superestima a receita qualificada e empurra a recomendação para
   * optar.
   *
   * NÃO TEM PADRÃO QUE SIRVA. Quem está abrindo normalmente não sabe, e o
   * padrão aqui é a resposta conservadora declarada, não um palpite: ver
   * ENTRADA_PADRAO.
   */
  clientes_credito: number;
  /**
   * ═══════════════════════════════════════════════════════════════════════
   * "NENHUM" É RESPOSTA, E ERA INEXPRIMÍVEL — achado em 04/12/2026, medindo.
   * ═══════════════════════════════════════════════════════════════════════
   *
   * `clientes_credito = 0` significava DUAS coisas: "não respondi" e "nenhum
   * dos meus clientes aproveita crédito". E o controle da tela oferecia quatro
   * botões — Poucos, Metade, A maior parte, Todos — nenhum deles "Nenhum".
   *
   * O texto de ajuda abaixo do controle diz, com razão, que cliente do Simples,
   * MEI ou órgão público normalmente NÃO aproveita crédito. O contador cuja
   * carteira é toda assim lia aquela frase e não tinha onde clicar: a única
   * forma de dizer "nenhum" era deixar em branco — e aí o estudo respondia
   * "não recomendei optar POR FALTA DE DADO", quando o dado existe e é
   * decisivo. O termo da abertura (T4) fica bloqueado pelo mesmo motivo.
   *
   * Afirmar falta de dado onde há dado é a mesma classe de defeito do
   * -Infinity da M3 e do `escolha_obvia` da M6: uma frase correta no lugar
   * onde ela engana — e aqui ela engana contra o produto, porque recusa um
   * caso perfeitamente decidível.
   *
   * POR QUE UM CAMPO NOVO E NÃO `number | null`. Os estudos JÁ EMITIDOS têm
   * `clientes_credito: 0` gravado no JSONB com o significado "não respondi", e
   * o documento renderiza a partir dele. Redefinir 0 como "nenhum aproveita"
   * faria todo estudo antigo trocar de conclusão ao ser reaberto — de "falta
   * responder" para "nenhum cliente aproveita". É o defeito que a M2 pagou
   * para aprender, com `venda_pj`. Campo novo é aditivo: quem não o tem
   * continua lido como antes.
   */
  qual_respondido?: boolean;
  /**
   * Q5 do motor (`preco`) · o negócio vai conseguir renegociar preço com os
   * clientes dele?
   *
   * BOOLEANO DE PROPÓSITO, e isso antecipa a M5 em vez de ignorá-la. O plano
   * mede que a escala de 0 a 3 do motor tem só uma divisa que importa: 0 e 1
   * produzem distribuições idênticas, 2 e 3 também, e a árvore lê `≤1` contra
   * `≥2`. Construir aqui um controle de quatro pontos para trocá-lo por dois na
   * M5 seria construir para jogar fora — e pior, ensinaria o contador uma
   * escala que o motor não usa.
   *
   * A tradução para o motor fica em `respostasDoMotor()`: true → 2, false → 1.
   */
  poder_preco: boolean;
}

export const ENTRADA_PADRAO: EntradaAbertura = {
  nome_negocio: "",
  setor: "servicos",
  receita_mensal: 30000,
  folha_mensal: 0,
  prolabore_mensal: 3000,
  compras_credito: 0.15,
  margem_lucro: 0.25,
  /**
   * CLIENTES_CREDITO PADRÃO 0, e é o único padrão desta entrada que é uma
   * afirmação e não uma estimativa.
   *
   * Com 0, `rq = b2b × 0 = 0`, abaixo de `rqMin`, e o motor devolve S1 (não
   * optar) — qualquer que seja o resto. Ou seja: enquanto ninguém responder
   * esta pergunta, o estudo NÃO recomenda optar.
   *
   * É deliberado. O padrão alternativo seria um meio-termo (0,5, 0,7) que
   * parece neutro e não é: ele faz o estudo recomendar com base num número que
   * ninguém informou, num documento que o fundador assina. Errar para o lado de
   * não recomendar é o erro que não vira recomendação inventada — e a tela diz,
   * em texto, que a pergunta está sem resposta.
   */
  clientes_credito: 0,
  /* o padrão continua sendo SEM RESPOSTA, e não "nenhum": quem está abrindo
     normalmente não sabe, e o padrão não pode fingir uma resposta */
  qual_respondido: false,
  poder_preco: true,
  /**
   * 0,75 e não 0,70, e a diferença não é estética.
   *
   * 0,70 é EXATAMENTE o corte entre a faixa mista e a faixa de
   * competitividade. Um padrão em cima da divisa significa que qualquer ajuste
   * mínimo troca o texto do documento — e que o comportamento do padrão depende
   * de o corte ser `<` ou `<=`, detalhe que ninguém lembra ao mexer na faixa
   * depois. O padrão fica dentro da faixa que ele pretende representar.
   */
  venda_pj: 0.75,
};

/**
 * OS TRÊS CENÁRIOS.
 *
 * Não são simetria bonita: são as três conversas que o contador tem com quem
 * está abrindo. "Se vier menos da metade do que você espera" é a que evita o
 * regime escolhido errado — e a que ninguém faz sozinho.
 */
export const CENARIOS: { chave: "baixo" | "base" | "alto"; rotulo: string; fator: number }[] = [
  { chave: "baixo", rotulo: "Se vier 40% menos", fator: 0.6 },
  { chave: "base", rotulo: "Como você projetou", fator: 1 },
  { chave: "alto", rotulo: "Se crescer 50%", fator: 1.5 },
];

/** o teto do Anexo III no serviço: folha total ≥ 28% da receita */
export const FATOR_R_LIMITE = 0.28;

/** INSS do sócio sobre o pró-labore (11%, até o teto do salário de contribuição) */
export const INSS_SOCIO = 0.11;

/**
 * O ANEXO DE PARTIDA.
 *
 * Fora do serviço, o setor decide. No serviço, quem decide é a FOLHA — e é
 * por isso que o anexo de uma empresa que ainda não abriu não é um dado: é
 * uma consequência de uma escolha que o contador ainda pode fazer.
 */
export function anexoDeAbertura(setor: Setor, receitaAnual: number, folhaAnual: number): number {
  const base = anexoDoSetor(setor);
  if (setor !== "servicos") return base;
  return fatorR(receitaAnual, folhaAnual) >= FATOR_R_LIMITE ? 3 : 5;
}

/**
 * A PARCELA DE PJ, lendo registro novo OU antigo.
 *
 * Esta função existe por causa de uma coisa que quase passou: o estudo é
 * gravado como JSONB em `public.aberturas` e o DOCUMENTO é renderizado a partir
 * desse JSON, não recalculado. Um estudo emitido antes de 04/12/2026 traz
 * `vende_para_pj: true|false` e nenhum `venda_pj`.
 *
 * Se o leitor olhasse só o campo novo, todo documento já emitido passaria a
 * imprimir vazio na linha "Quem compra desta empresa" — calado, sem erro, num
 * papel que alguém assinou. Num instrumento de pesquisa isso é pior que um bug:
 * é o registro mudando de conteúdo depois de coletado.
 *
 * A conversão do legado é deliberadamente grosseira — `true` vira 1 e `false`
 * vira 0 — porque é exatamente o que o booleano afirmava. Não há informação para
 * inferir 0,7; inventar um número intermediário seria fabricar precisão que o
 * registro nunca teve.
 */
export function fracaoPJ(e: Partial<EntradaAbertura> & { vende_para_pj?: boolean }): number {
  if (typeof e.venda_pj === "number" && isFinite(e.venda_pj)) {
    return Math.min(1, Math.max(0, e.venda_pj));
  }
  if (typeof e.vende_para_pj === "boolean") return e.vende_para_pj ? 1 : 0;
  /* nem um nem outro: o estudo não respondeu. 0 é o lado conservador — assume
     que não há a quem repassar crédito, que é a hipótese que NÃO recomenda o
     híbrido. Errar para o lado de não recomendar é o erro que não vira
     documento recomendando o que não se mediu. */
  return 0;
}

/**
 * O PISO ABAIXO DO QUAL A DECISÃO NÃO EXISTE, derivado e não arbitrado.
 *
 * `rqMin` do motor é 0,30 sobre `rq = b2b × qual`. Com `qual ≤ 1`, qualquer
 * `b2b < 0,30` produz `rq < 0,30`. Então abaixo deste piso o híbrido não tem a
 * quem entregar crédito, e isso vale para o melhor caso possível de
 * aproveitamento pelos clientes.
 */
export const PJ_MINIMO = 0.3;

/**
 * A PERGUNTA DO `qual` FOI RESPONDIDA? — fonte única, e é o ponto do conserto.
 *
 * Quatro lugares testavam `!(e.clientes_credito > 0)` por conta própria
 * (`decisaoDaAbertura`, `pontosDeVirada`, `classificarEtapa1` e a tela). Quatro
 * cópias da mesma regra é como elas divergem — e esta precisava mudar em todas
 * ao mesmo tempo, porque o significado do 0 mudou.
 */
export function qualRespondido(e: Pick<EntradaAbertura, "clientes_credito" | "qual_respondido">): boolean {
  if ((e.clientes_credito ?? 0) > 0) return true;
  /* 0 com a marca = "nenhum aproveita", resposta legítima.
     0 sem a marca = estudo anterior a 04/12/2026, em que 0 era a ausência. */
  return e.qual_respondido === true;
}

/**
 * A ENTRADA DA ABERTURA TRADUZIDA PARA AS RESPOSTAS DO MOTOR.
 *
 * Esta função é a fronteira da M3, e ela existe em separado por um motivo: o
 * motor foi escrito para a CARTEIRA, onde o contador responde oito perguntas
 * sobre uma empresa que já opera. Na abertura não há histórico, e três das oito
 * não têm resposta possível:
 *
 *   · `conc` (concorrentes fora do Simples) e `exig` (cliente já exigiu
 *     crédito) pressupõem operação. Vão como 0 — e a M5 as tira da árvore de
 *     vez, registrando-as como variável de pesquisa. Medido antes: variá-las
 *     não muda saída nenhuma;
 *   · `faturamento` dimensiona honorário e não entra na conta.
 *
 * O que NÃO é traduzido por conveniência: `folha` é calculada, não perguntada
 * de novo — ela já vem de folha_mensal + prolabore_mensal, e pedir a fração
 * separadamente criaria duas fontes para o mesmo número.
 */
export function respostasDoMotor(e: EntradaAbertura): Respostas {
  const ea = entradaAnual(e);
  return {
    b2b: fracaoPJ(e),
    qual: Math.min(1, Math.max(0, e.clientes_credito ?? 0)),
    cred: e.compras_credito,
    folha: ea.receita > 0 ? ea.folha / ea.receita : 0,
    /* a divisa que a árvore lê é `≤1` contra `≥2` — ver o comentário de
       `poder_preco`. 2 e 1, e não 3 e 0, para ficar no meio de cada lado em vez
       de no extremo: se a M5 mudar a leitura, o valor do meio é o que menos
       depende de qual extremo ela escolher. */
    preco: e.poder_preco ? 2 : 1,
    conc: 0,
    exig: 0,
  };
}

/**
 * As premissas do setor desta entrada. Reexportada para `lib/etapa1.ts` poder
 * montar o mesmo contexto sem chamar `estudarAbertura` — ver o cabeçalho de
 * import daquele arquivo: a chamada criaria recursão quando a classificação
 * passar a ser gravada junto do estudo.
 */
export function premissasDoSetorDaAbertura(
  e: EntradaAbertura,
  base: Premissas = PREMISSAS_PADRAO
): Premissas {
  return premissasDoSetor(e.setor, base);
}

/** converte a entrada mensal (como o sócio pensa) na entrada anual do motor */
export function entradaAnual(e: EntradaAbertura, fator = 1): EntradaComparativo {
  const receita = e.receita_mensal * 12 * fator;
  const folha = (e.folha_mensal + e.prolabore_mensal) * 12;
  return {
    receita,
    anexo: anexoDeAbertura(e.setor, receita, folha),
    setor: e.setor,
    folha,
    compras_credito: e.compras_credito,
    margem_lucro: e.margem_lucro,
    /* vai adiante mesmo sem o comparador usar HOJE: é a entrada que a M3 passa
       para `decidir()` como `b2b`. Deixá-la fora obrigaria a M3 a mexer na
       assinatura de novo, e assinatura que muda duas vezes é onde um chamador
       fica para trás. */
    venda_pj: fracaoPJ(e),
  };
}

export interface CenarioAbertura {
  chave: "baixo" | "base" | "alto";
  rotulo: string;
  receita_anual: number;
  anexo: number;
  comparativo: ResultadoComparativo;
  menor: ResultadoRegime | undefined;
}

export interface EstudoFatorR {
  /** aplicável só a serviço — fora dele não existe escolha de anexo */
  aplicavel: boolean;
  atual: number;
  /** folha total anual necessária para alcançar os 28% */
  folha_alvo_anual: number;
  /** quanto de pró-labore MENSAL a mais para chegar lá (0 = já está) */
  prolabore_extra_mensal: number;
  /** custo anual desse pró-labore extra (INSS do sócio) */
  custo_extra_anual: number;
  /** economia anual de DAS ao sair do Anexo V para o III */
  economia_anual: number;
  /** compensa? economia maior que o custo */
  vale: boolean;
  frase: string;
}

/**
 * VALE A PENA SUBIR O PRÓ-LABORE PARA CAIR NO ANEXO III?
 *
 * A conta que todo contador de serviço faz de cabeça na abertura, e que erra
 * quando a receita é alta: o pró-labore necessário cresce junto com ela, e a
 * partir de certo ponto o remédio custa mais que a doença.
 *
 * HONESTIDADE DO CUSTO: contamos o INSS do sócio (11%) sobre o acréscimo. O
 * IRPF depende da situação pessoal de cada um e NÃO entra aqui — está dito no
 * documento. Contar por baixo e avisar é melhor que estimar por cima e
 * recomendar o contrário do certo.
 */
export function estudarFatorR(e: EntradaAbertura, premissas: Premissas): EstudoFatorR {
  const receitaAnual = e.receita_mensal * 12;
  const folhaAnual = (e.folha_mensal + e.prolabore_mensal) * 12;
  const atual = fatorR(receitaAnual, folhaAnual);

  if (e.setor !== "servicos") {
    return {
      aplicavel: false,
      atual,
      folha_alvo_anual: 0,
      prolabore_extra_mensal: 0,
      custo_extra_anual: 0,
      economia_anual: 0,
      vale: false,
      frase: "Fator R não se aplica: ele decide entre os Anexos III e V, que são de serviço.",
    };
  }

  const alvo = receitaAnual * FATOR_R_LIMITE;
  const falta = Math.max(alvo - folhaAnual, 0);

  if (falta === 0) {
    return {
      aplicavel: true,
      atual,
      folha_alvo_anual: alvo,
      prolabore_extra_mensal: 0,
      custo_extra_anual: 0,
      economia_anual: 0,
      vale: true,
      frase: `A folha projetada já passa dos ${Math.round(FATOR_R_LIMITE * 100)}% da receita: o Anexo III está garantido desde o primeiro ano. Mantenha o pró-labore nesse patamar — se ele cair, o enquadramento vai junto.`,
    };
  }

  // quanto custa e quanto economiza — as duas pontas na mesma moeda
  const custo = falta * INSS_SOCIO;
  const comV = compararRegimes({ ...entradaAnual(e), anexo: 5 }, premissas);
  const comIII = compararRegimes(
    { ...entradaAnual(e), anexo: 3, folha: folhaAnual + falta },
    premissas
  );
  const dasV = comV.regimes.find((r) => r.regime === "simples_puro")?.total ?? 0;
  const dasIII = comIII.regimes.find((r) => r.regime === "simples_puro")?.total ?? 0;
  const economia = dasV - dasIII;
  const vale = economia > custo;

  const reais = (v: number) =>
    v.toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

  return {
    aplicavel: true,
    atual,
    folha_alvo_anual: alvo,
    prolabore_extra_mensal: falta / 12,
    custo_extra_anual: custo,
    economia_anual: economia,
    vale,
    frase: vale
      ? `Subindo o pró-labore em ${reais(falta / 12)} por mês, a folha alcança os ${Math.round(FATOR_R_LIMITE * 100)}% e a empresa nasce no Anexo III: ${reais(economia)} a menos de DAS por ano, contra ${reais(custo)} de INSS a mais. Compensa — e o dinheiro do pró-labore não é gasto, é remuneração do sócio.`
      : `Para alcançar os ${Math.round(FATOR_R_LIMITE * 100)}% seria preciso subir o pró-labore em ${reais(falta / 12)} por mês. O INSS extra (${reais(custo)}/ano) supera a economia de DAS (${reais(economia)}/ano): neste desenho, não compensa forçar o Anexo III.`,
  };
}

export interface EstudoAbertura {
  entrada: EntradaAbertura;
  premissas: Premissas;
  cenarios: CenarioAbertura[];
  /** o regime recomendado no cenário base */
  recomendado: ResultadoRegime | undefined;
  /**
   * a resposta muda entre os três cenários de receita? É o booleano que a M4
   * NÃO apagou, de propósito: ele é sobre os três cenários que o documento
   * imprime, e `viradas` é sobre a varredura contínua. Os dois respondem coisas
   * diferentes, e trocar um pelo outro perderia a coluna da tabela.
   */
  estavel: boolean;
  /** os três eixos varridos — M4. Eixo com `viradas` vazio é estável, não ausente. */
  viradas: EixoDeVirada[];
  /**
   * A CONTA EM SEIS PASSOS, CONGELADA NA EMISSÃO — e este campo é o conserto de
   * um defeito que eu mesmo introduzi uma hora antes, no commit do T2.
   *
   * A folha calculava `memoriaDaAbertura(estudo.entrada)` na hora de renderizar.
   * Funciona hoje e quebra no primeiro dia em que o motor mudar: um estudo
   * emitido em dezembro, reaberto depois de a alíquota ou a tabela mudarem,
   * imprimiria a CONCLUSÃO congelada ao lado de uma SUBSTITUIÇÃO recalculada —
   * e a conta deixaria de fechar com o resultado, justamente na seção que
   * existe para ser refeita no papel.
   *
   * É o mesmo defeito que `lib/termo.ts` descreve ("recalcular metade da
   * recomendação produz um documento com duas verdades, que escolhe uma por
   * linha") e que a prop `clausulas` de FolhaTermo corrigiu em 05/08. Eu
   * reintroduzi a forma dele num lugar novo, no mesmo dia em que consertei duas
   * variantes dele.
   *
   * Ausente só nos estudos emitidos antes deste campo; aí a folha recalcula,
   * que é o melhor disponível.
   */
  memoria: PassoCalculo[];
  fator_r: EstudoFatorR;
  alertas: string[];
  /**
   * A DECISÃO DO HÍBRIDO, pelo motor que pondera as duas pontas — M3.
   *
   * POR QUE ELA É UM CAMPO NOVO E NÃO SUBSTITUI `recomendado`: as duas
   * respondem perguntas diferentes, e eu quase tratei uma como versão melhor da
   * outra.
   *
   *   `recomendado`  →  qual FAMÍLIA de regime custa menos para esta empresa:
   *                     Simples, Presumido ou Real. Carga própria.
   *   `decisao`      →  dentro do Simples, vale recolher IBS/CBS por FORA do
   *                     DAS. Isso depende de quem compra, e de quanto desses
   *                     compradores aproveita o crédito.
   *
   * MEDIDO NO ESPAÇO INTEIRO em 04/12/2026 — 7.560 casos (4 setores × 7
   * faturamentos × 5 frações de PJ × 6 respostas do qual × 3 folhas × 3
   * frações de compra com crédito). A afirmação anterior deste comentário era
   * "medido em cinco casos", e cinco casos não sustentam uma decisão de
   * arquitetura; estes são os números:
   *
   *   O COMPARADOR responde "Simples Nacional (unificado)" em 98,81% dos casos
   *   (os outros 1,19% são Lucro Real, em faturamento alto). Ele não está
   *   errado: está certo na pergunta DELE — o híbrido custa mais para quem
   *   vende, quase sempre. É que a pergunta da pesquisa é outra.
   *
   *   O MOTOR, nos 6.300 com a pergunta do qual respondida: S1 79,81%,
   *   S3 12,84%, S4 7,35%.
   *
   *   A DIVERGÊNCIA QUE IMPORTA: em 7,05% dos casos respondidos o comparador
   *   diz "fique no unificado" e o motor manda OPTAR. Um em cada quatorze. Se
   *   o produto tivesse tratado o comparador como "a versão melhor" da
   *   decisão — e eu quase tratei —, esses casos sairiam com a recomendação
   *   invertida, e são justamente os de margem apertada.
   *
   *   E O S3 NÃO TEM EQUIVALENTE: 12,84% dos casos são aqueles em que o motor
   *   se RECUSA a decidir e manda levar os dois cenários à mesa. O comparador
   *   nunca diz isso; ele sempre tem um vencedor, mesmo quando a diferença é
   *   menor que o erro das premissas.
   *
   * S5 NÃO APARECEU NA PRIMEIRA MEDIÇÃO, e isso era limite da grade, não fato
   * do produto — conferi antes de escrever. `compras_credito` ia até 0,4 e o S5
   * exige `cl ≤ 0`, ou seja `a × (1 − cred) ≤ dDAS`, ou seja
   *
   *     cred ≥ 1 − dDAS ÷ a
   *
   * que a 11,3% dá 0,709 para o dDAS típico de 3,29% e 0,614 para o dDAS máximo
   * de 4,36%. Varrendo `cred` até 0,9 o S5 aparece a partir de 0,7, como a
   * fórmula manda. A forma fechada está travada na suíte: trava de fronteira
   * derivada vale mais que a contagem de uma grade, que muda quando a grade
   * muda.
   *
   * No mesmo conjunto, `decidir()` deu S1 em quatro e S3 no quinto. A
   * divergência que importa não é S1 contra "unificado" — essas CONCORDAM em
   * substância. É o S3: o caso em que o motor se recusa a decidir e manda levar
   * os dois cenários para a mesa. O comparador nunca diz isso; ele sempre tem
   * um vencedor, mesmo quando a diferença é menor que o erro das premissas.
   *
   * `null` quando a pergunta do `qual` está sem resposta — ver `decisaoDaAbertura`.
   */
  decisao: DecisaoDaAbertura | null;
}

/** o resultado do motor, com o rótulo e o que o documento precisa dizer */
export interface DecisaoDaAbertura {
  saida: Saida;
  titulo: string;
  /** o que o motor devolveu, inteiro — o documento imprime a memória de cálculo */
  resultado: Resultado;
  /** as respostas traduzidas, para o documento mostrar de que números veio */
  respostas: Respostas;
  /** dDAS efetivo usado, e o anexo de onde ele saiu */
  das: number;
  anexo: number;
  /**
   * true quando `clientes_credito` não foi respondido. O motor DEVOLVE S1 nesse
   * caso (rq = 0), e S1 aqui não significa "não vale a pena" — significa "não
   * foi perguntado". Juntar os dois no mesmo rótulo seria a pior leitura
   * possível: um documento afirmando que a opção não serve quando ninguém
   * verificou.
   */
  sem_resposta_qual: boolean;
  /**
   * true quando não há receita qualificada — `rq = 0` — e por isso o repasse
   * não tem denominador.
   *
   * DEFEITO REAL, achado em 04/12/2026 ao medir o documento antes de fechar a
   * rodada. Com `venda_pj = 0` e `clientes_credito` RESPONDIDO, o caso não é
   * "sem resposta": é "respondido, e não há ninguém do outro lado". Aí
   * `re = cl / rq = cl / 0 = Infinity`, `folga = fc − Infinity = -Infinity`, e
   * a conclusão do documento saía assim:
   *
   *     "...a carga aumentaria sem retorno equivalente (folga de -Infinity ponto)."
   *
   * Num papel que o fundador assina. A saída S1 estava CERTA; o número ao lado
   * dela é que não existe. Imprimir infinito é pior que não imprimir nada,
   * porque quem lê conclui que o sistema está quebrado — e desconfia também do
   * que estava certo.
   */
  sem_repasse: boolean;
}

/**
 * CHAMA O MOTOR DA CARTEIRA COM OS NÚMEROS DA ABERTURA.
 *
 * O `das` sai de `dDASefetivo(anexo, receita)` — a alíquota efetiva do Simples
 * apurada da receita projetada, não a nominal do topo da faixa. É a mesma
 * função que a carteira usa; passar a nominal aqui inflaria o DAS e empurraria
 * a decisão para optar.
 *
 * O CENÁRIO É O BASE, e só ele. Rodar o motor nos três cenários daria três
 * saídas e a tentação de apresentar "2 de 3 dizem optar" — que é votação, não
 * cálculo. A instabilidade entre cenários já é relatada por `estavel`, sobre o
 * comparador, e é lá que ela pertence.
 */
export function decisaoDaAbertura(
  e: EntradaAbertura,
  premissasBase: Premissas = PREMISSAS_PADRAO
): DecisaoDaAbertura {
  void premissasBase;
  const ea = entradaAnual(e);
  const dd = dDASefetivo(ea.anexo, ea.receita);
  const respostas = respostasDoMotor(e);
  const resultado = decidir(respostas, {
    ...PARAMETROS_2027,
    das: dd.das,
    rbt12: ea.receita,
  });
  return {
    saida: resultado.saida,
    titulo: SAIDAS[resultado.saida].titulo,
    resultado,
    respostas,
    das: dd.das,
    anexo: ea.anexo,
    sem_resposta_qual: !qualRespondido(e),
    sem_repasse: !isFinite(resultado.re) || !isFinite(resultado.folga),
  };
}

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * A CONTA EM SEIS PASSOS, para a abertura — T2.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * O QUE FALTAVA. O estudo impresso já trazia uma TABELA DE RESULTADOS: rq, cl,
 * re, re líquido, fc, folga, cada um com o seu número. É o que um relatório de
 * sistema entrega — e é insuficiente pelo critério que `memoriaDeCalculo`
 * declara em lib/laudo.ts: "um fiscal precisa conseguir refazer no papel".
 * Com resultado e sem fórmula nem substituição, não se refaz nada: confere-se
 * ou não se confere.
 *
 * Na abertura isso pesa mais que na carteira, por uma razão que não é de
 * auditoria: aqui TODOS os números de entrada são projeção de quem está
 * abrindo. A única defesa contra "esse número saiu de onde?" é mostrar a conta
 * com os valores dele dentro dela.
 *
 * NÃO HÁ SEGUNDA IMPLEMENTAÇÃO. Esta função monta o formato que
 * `memoriaDeCalculo` lê e chama a função da carteira. O `parametros.ddas` é o
 * retorno de `dDASefetivo` — que já carrega nominal, deduzir, rbt12, sharePC e
 * fonte justamente para a memória poder imprimir a substituição.
 *
 * A RECEITA É A PROJETADA ANUAL, e entra no lugar da RBT12. Não é a mesma
 * coisa e o documento diz isso: RBT12 é receita dos últimos doze meses, que
 * aqui não existe. A conta do Simples é a mesma; a origem do número, não.
 */
export function memoriaDaAbertura(
  e: EntradaAbertura,
  premissas: Premissas = PREMISSAS_PADRAO
): PassoCalculo[] {
  const dec = decisaoDaAbertura(e, premissas);
  if (dec.sem_resposta_qual) return [];
  const ea = entradaAnual(e);
  const dd = dDASefetivo(ea.anexo, ea.receita);
  return memoriaDeCalculo({
    /* `saida` saiu: a memória não a lê, e passá-la fazia a verificação de
       propriedade excedente do TypeScript acusar — corretamente */
    rq: dec.resultado.rq,
    ch: dec.resultado.ch,
    cl: dec.resultado.cl,
    re: dec.resultado.re,
    fc: dec.resultado.fc,
    /* `faturamento` do motor é texto (a faixa) e não entra num
       Record<string, number>; a memória não o lê, e inventar um número no lugar
       seria pior que omiti-lo */
    respostas: {
      b2b: dec.respostas.b2b, qual: dec.respostas.qual, cred: dec.respostas.cred,
      folha: dec.respostas.folha, preco: dec.respostas.preco, conc: dec.respostas.conc,
      exig: dec.respostas.exig,
    },
    parametros: {
      ddas: dd,
      das: dec.das,
      aliquota: PARAMETROS_2027.aliquota,
    },
  });
}

export function estudarAbertura(
  e: EntradaAbertura,
  premissasBase: Premissas = PREMISSAS_PADRAO
): EstudoAbertura {
  const premissas = premissasDoSetor(e.setor, premissasBase);

  const cenarios: CenarioAbertura[] = CENARIOS.map((c) => {
    const entrada = entradaAnual(e, c.fator);
    const comparativo = compararRegimes(entrada, premissas);
    return {
      chave: c.chave,
      rotulo: c.rotulo,
      receita_anual: entrada.receita,
      anexo: entrada.anexo,
      comparativo,
      menor: comparativo.menor,
    };
  });

  const base = cenarios.find((c) => c.chave === "base");
  const recomendado = base?.menor;
  const decisao = decisaoDaAbertura(e, premissasBase);
  const estavel = new Set(cenarios.map((c) => c.menor?.regime ?? "—")).size === 1;

  return {
    entrada: e,
    premissas,
    cenarios,
    recomendado,
    estavel,
    fator_r: estudarFatorR(e, premissas),
    alertas: alertasDeAbertura(e, cenarios, recomendado, decisao),
    decisao,
    viradas: pontosDeVirada(e, premissasBase),
    /* congelada aqui, não na renderização — ver `memoria` */
    memoria: memoriaDaAbertura(e, premissasBase),
  };
}

/**
 * OS ALERTAS — o que o comparativo de carga não vê.
 *
 * Carga tributária ordena os regimes; ela não diz que o Anexo IV recolhe a
 * contribuição patronal por fora, nem que nascer no Simples puro vendendo
 * para empresa significa entrar em 2027 entregando crédito zero ao comprador.
 * É aqui que o Enquadria sabe algo que uma planilha de regimes não sabe.
 */
/* ═══════════════════════════ PONTOS DE VIRADA — M4 ═══════════════════════
 *
 * A dimensão 3 da rubrica de escolha informada pede o NÚMERO: em que
 * faturamento, em que parcela de vendas a PJ e em que folha a resposta muda. Até
 * aqui o estudo devolvia `estavel` — um booleano sobre três cenários de receita
 * fixos (−40%, projetado, +50%). Dizer "a resposta não muda" porque três pontos
 * concordam é afirmar bem mais do que se mediu.
 *
 * O MOCK JÁ FAZIA ISSO, E PIOR DO QUE EU LEMBRAVA. Ele varria a receita em 77
 * passos de 5% e relatava o primeiro cruzamento. Três problemas que esta versão
 * corrige:
 *
 *   1. passo de 5% dá uma resposta com erro de 5%, e o número ia para a tela
 *      como se fosse exato. Aqui a varredura ACHA o intervalo e a bissecção o
 *      fecha — a precisão é declarada, não presumida;
 *   2. varria só receita. `venda_pj` nunca foi varrido, e é o eixo que a
 *      pesquisa mais quer: é a pergunta da Etapa 1;
 *   3. olhava só o regime. Depois da M3 existem DUAS respostas que podem virar
 *      em pontos diferentes do mesmo eixo — a família de regime e a saída
 *      S1–S5 — e um fundador que recebe só uma das duas decide sem saber da
 *      outra.
 *
 * O QUE ESTA IMPLEMENTAÇÃO NÃO AFIRMA: que a resposta vira UMA vez. A árvore
 * tem vários cortes e nada garante monotonicidade; por isso o que se devolve é
 * o cruzamento MAIS PRÓXIMO em cada sentido, com `mais_adiante` avisando quando
 * existe outro além dele. Dizer "vira em X" quando vira em X e volta em Y é o
 * tipo de meia-verdade que faz o contador prometer o que não vai acontecer.
 */

export interface Virada {
  eixo: "receita" | "venda_pj" | "folha";
  /** qual das duas respostas trocou neste ponto */
  resposta: "regime" | "decisao";
  /** o valor do eixo no ponto de troca: R$/mês, fração, ou R$/mês de folha */
  valor: number;
  /** subindo ou descendo a partir do caso projetado */
  sentido: "subindo" | "descendo";
  de: string;
  para: string;
  /** há outro cruzamento depois deste, no mesmo sentido */
  mais_adiante: boolean;
  /** largura do intervalo que a bissecção não fechou — a precisão declarada */
  precisao: number;
}

/**
 * UM EIXO VARRIDO — e o resultado NEGATIVO é cidadão de primeira classe.
 *
 * Esta estrutura existe por causa de uma medição. No eixo da folha, num caso de
 * serviço a R$ 60 mil/mês, subir a folha de 0 para R$ 14 mil muda o anexo de V
 * para III e o dDAS de 3,2897% para 1,8343% — quase metade. E NÃO troca nem o
 * regime nem a saída.
 *
 * Se `pontosDeVirada` devolvesse só uma lista de cruzamentos, esse caso sairia
 * como silêncio — indistinguível de "ninguém olhou esse eixo". Com `viradas`
 * vazio mais o intervalo varrido, a tela pode dizer a coisa certa: *varri de X
 * a Y e a resposta não muda*. É uma afirmação mais forte que um número, e é a
 * que a dimensão 3 da rubrica pede quando a resposta é estável.
 */
export interface EixoDeVirada {
  eixo: Virada["eixo"];
  /** o valor do eixo no caso projetado */
  atual: number;
  /** o intervalo efetivamente varrido */
  de: number;
  ate: number;
  /** vazio significa VARRIDO E ESTÁVEL, não "não examinado" */
  viradas: Virada[];
}

/**
 * A RESPOSTA DO ESTUDO NUM PONTO, reduzida a duas etiquetas comparáveis.
 *
 * Reduzir a etiqueta é o que torna "a resposta mudou" uma pergunta decidível.
 * Comparar os objetos inteiros acusaria mudança a cada centavo de imposto.
 */
function respostaEm(
  e: EntradaAbertura,
  premissas: Premissas,
  patch: Partial<EntradaAbertura>
): { regime: string; decisao: string } | null {
  try {
    const alvo = { ...e, ...patch };
    const cen = compararRegimes(entradaAnual(alvo), premissasDoSetor(alvo.setor, premissas));
    return {
      regime: cen.menor?.regime ?? "—",
      decisao: decisaoDaAbertura(alvo, premissas).saida,
    };
  } catch {
    return null;
  }
}

/**
 * ACHA O PONTO EXATO ENTRE DOIS VALORES QUE DÃO RESPOSTAS DIFERENTES.
 *
 * Doze iterações de bissecção, o que divide o intervalo inicial por 4.096 — num
 * eixo de receita que varre até R$ 400 mil/mês, isso fecha em menos de R$ 100.
 * O que sobra volta em `precisao`, e é esse número que a tela tem de mostrar em
 * vez de fingir exatidão.
 */
function bisseccionar(
  ler: (v: number) => string | null,
  dentro: number,
  fora: number,
  chaveDentro: string
): { valor: number; precisao: number } {
  let a = dentro;
  let b = fora;
  for (let i = 0; i < 12; i++) {
    const meio = (a + b) / 2;
    if (ler(meio) === chaveDentro) a = meio;
    else b = meio;
  }
  return { valor: b, precisao: Math.abs(b - a) };
}

/**
 * OS PONTOS DE VIRADA NOS TRÊS EIXOS.
 *
 * Cada eixo é varrido em 40 passos para os dois lados do caso projetado, e o
 * primeiro cruzamento de cada sentido é fechado por bissecção. Os limites de
 * cada eixo são os da realidade, não números redondos:
 *
 *   receita   de 10% do projetado até o TETO DO SIMPLES. Acima do teto não há
 *             escolha de regime a fazer — é lei —, e o estudo já avisa disso em
 *             alerta próprio; incluir esse salto aqui seria relatar como ponto
 *             de virada uma coisa que não é decisão;
 *   venda_pj  0 a 1, que é o domínio da variável;
 *   folha     0 até o ponto em que a folha consome a receita inteira. Varia
 *             `folha_mensal` e não o pró-labore: pró-labore é a alavanca do
 *             Fator R, que tem estudo próprio, e mexer nos dois juntos
 *             misturaria duas decisões diferentes.
 */
export function pontosDeVirada(
  e: EntradaAbertura,
  premissas: Premissas = PREMISSAS_PADRAO
): EixoDeVirada[] {
  /**
   * SEM A RESPOSTA DO `qual`, NÃO SE RELATA ESTABILIDADE. Achado medindo as
   * frases, não por teste.
   *
   * Com `clientes_credito = 0` temos `rq = b2b × 0 = 0` em todo ponto de todo
   * eixo. A varredura então encontra zero cruzamentos e as três frases saem
   * assim:
   *
   *     faturamento: varrido de R$ 1.500 a R$ 400.000/mês, a recomendação NÃO muda.
   *     parcela vendida a empresas: varrido de 0% a 100%, a recomendação NÃO muda.
   *     folha: varrido de R$ 0 a R$ 15.000/mês, a recomendação NÃO muda.
   *
   * Cada uma é verdadeira e as três juntas produzem a crença falsa de que a
   * recomendação é robusta. Ela não é robusta: é indefinida, porque a premissa
   * que a determina está em branco. É o mesmo defeito do `-Infinity` da M3 —
   * uma afirmação correta no lugar onde ela engana.
   *
   * Devolver vazio é o certo: o estudo já tem o alerta que diz que falta
   * responder, e a ausência de números remete a ele em vez de competir com ele.
   */
  /* vazio por DUAS razões agora, e as duas levam ao mesmo lugar: sem resposta,
     a premissa decisiva está em branco; com "nenhum aproveita", rq = 0 em todo
     ponto de todo eixo e não há fronteira a relatar. O alerta do estudo
     distingue as duas; a varredura não tem o que dizer em nenhuma. */
  if (!qualRespondido(e) || !(e.clientes_credito > 0)) return [];

  const atual = respostaEm(e, premissas, {});
  if (!atual) return [];

  const EIXOS: {
    eixo: Virada["eixo"];
    valorAtual: number;
    min: number;
    max: number;
    patch: (v: number) => Partial<EntradaAbertura>;
  }[] = [
    {
      eixo: "receita",
      valorAtual: e.receita_mensal,
      min: Math.max(1, e.receita_mensal * 0.1),
      max: TETOS.simples / 12,
      patch: (v) => ({ receita_mensal: v }),
    },
    {
      eixo: "venda_pj",
      valorAtual: fracaoPJ(e),
      min: 0,
      max: 1,
      patch: (v) => ({ venda_pj: v }),
    },
    {
      eixo: "folha",
      valorAtual: e.folha_mensal,
      min: 0,
      max: e.receita_mensal,
      patch: (v) => ({ folha_mensal: v }),
    },
  ];

  const eixos: EixoDeVirada[] = [];

  for (const ax of EIXOS) {
    const viradas: Virada[] = [];
    for (const resposta of ["regime", "decisao"] as const) {
      const ler = (v: number) => respostaEm(e, premissas, ax.patch(v))?.[resposta] ?? null;
      const aqui = atual[resposta];

      for (const sentido of ["subindo", "descendo"] as const) {
        const limite = sentido === "subindo" ? ax.max : ax.min;
        if (sentido === "subindo" ? limite <= ax.valorAtual : limite >= ax.valorAtual) continue;

        const PASSOS = 40;
        let ultimoIgual = ax.valorAtual;
        let cruzou: { fora: number; para: string } | null = null;
        let maisAdiante = false;

        for (let i = 1; i <= PASSOS; i++) {
          const v = ax.valorAtual + ((limite - ax.valorAtual) * i) / PASSOS;
          const r = ler(v);
          if (r === null) break;
          if (!cruzou) {
            if (r !== aqui) cruzou = { fora: v, para: r };
            else ultimoIgual = v;
          } else if (r !== cruzou.para) {
            /* mudou DE NOVO depois do primeiro cruzamento */
            maisAdiante = true;
            break;
          }
        }
        if (!cruzou) continue;

        const { valor, precisao } = bisseccionar(ler, ultimoIgual, cruzou.fora, aqui);
        viradas.push({
          eixo: ax.eixo,
          resposta,
          valor,
          sentido,
          de: aqui,
          para: cruzou.para,
          mais_adiante: maisAdiante,
          precisao,
        });
      }
    }
    eixos.push({
      eixo: ax.eixo,
      atual: ax.valorAtual,
      de: ax.min,
      ate: ax.max,
      viradas: viradas.sort((x, y) => Math.abs(x.valor - ax.valorAtual) - Math.abs(y.valor - ax.valorAtual)),
    });
  }
  return eixos;
}

/**
 * A FRASE DE CADA EIXO, para o documento e para a tela.
 *
 * Mora aqui e não no componente porque as duas superfícies dizem a mesma coisa,
 * e porque a frase do caso ESTÁVEL é a que mais se escreve errado: a tentação é
 * omitir o eixo que não vira, e omitir é o que faz o leitor supor que ninguém
 * mediu.
 */
export function fraseDaVirada(ex: EixoDeVirada): string {
  const comoValor = (v: number) =>
    ex.eixo === "venda_pj"
      ? `${Math.round(v * 100)}% da receita`
      : `R$ ${Math.round(v).toLocaleString("pt-BR")}/mês`;
  const nome = { receita: "faturamento", venda_pj: "parcela vendida a empresas", folha: "folha" }[ex.eixo];

  if (!ex.viradas.length) {
    return `${nome}: varrido de ${comoValor(ex.de)} a ${comoValor(ex.ate)}, a recomendação NÃO muda.`;
  }
  return (
    `${nome}: ` +
    ex.viradas
      .map((v) => {
        const oque = v.resposta === "regime" ? "o regime" : "a decisão sobre o híbrido";
        const dir = v.sentido === "subindo" ? "a partir de" : "abaixo de";
        const extra = v.mais_adiante ? " (e muda outra vez depois disso)" : "";
        return `${dir} ${comoValor(v.valor)}, ${oque} passa de ${v.de} para ${v.para}${extra}`;
      })
      .join("; ") +
    "."
  );
}

export function alertasDeAbertura(
  e: EntradaAbertura,
  cenarios: CenarioAbertura[],
  recomendado: ResultadoRegime | undefined,
  decisao?: DecisaoDaAbertura | null
): string[] {
  const alertas: string[] = [];

  /**
   * A PERGUNTA SEM RESPOSTA VEM PRIMEIRO, antes de qualquer outro alerta.
   *
   * Com `clientes_credito = 0` o motor devolve S1 — e S1 significa "não optar".
   * Só que aqui ele não está dizendo que não vale a pena: está dizendo que
   * `rq = b2b × 0 = 0`. A conclusão é aritmeticamente correta e
   * materialmente vazia.
   *
   * Sem este aviso, o documento sai afirmando que a opção não serve para uma
   * empresa em que ninguém verificou se os clientes aproveitam crédito. Num
   * papel que o fundador assina, isso é pior que não ter resposta: é ter a
   * resposta errada com cara de apurada.
   *
   * Vem primeiro porque é a ÚNICA coisa que muda como ler todo o resto.
   */
  if (decisao?.sem_resposta_qual) {
    alertas.push(
      "FALTA RESPONDER quanto dos clientes PJ aproveita crédito integral de IBS/CBS. Sem esse número a receita qualificada é zero por construção, e a decisão sai como \u201cnão optar\u201d por falta de dado, não por cálculo. Pergunte a quem está abrindo para quem ele pretende vender — e, se não houver como saber ainda, registre isso no lugar de decidir."
    );
  }
  const alto = cenarios.find((c) => c.chave === "alto");
  const base = cenarios.find((c) => c.chave === "base");

  if (base && base.anexo === 4) {
    alertas.push(
      "Anexo IV: a contribuição patronal NÃO está no DAS. É a conta que mais surpreende quem abre construtora — o encargo sobre a folha vem por fora, todo mês."
    );
  }

  if (alto && alto.receita_anual > TETOS.simples) {
    alertas.push(
      "No cenário de crescimento, o faturamento passa do teto do Simples (R$ 4,8 milhões). Não é motivo para não começar nele — é motivo para combinar desde já a revisão quando a receita chegar perto."
    );
  }

  /**
   * OS TRÊS CASOS DA PARCELA DE PJ — eram dois, e o do meio é o que faltava.
   *
   * Com o booleano, uma empresa 50/50 recebia o alerta de "vende para empresas"
   * ou o de "vende para consumidor final", e os dois textos afirmavam coisas
   * que não eram verdade sobre ela. O terceiro caso não é meio-termo
   * diplomático: é a situação em que a decisão do híbrido vale para PARTE da
   * receita, e o contador precisa saber que parte.
   */
  const pj = fracaoPJ(e);
  const pjPct = `${Math.round(pj * 100)}%`;

  if (pj < PJ_MINIMO) {
    alertas.push(
      `Só ${pjPct} da receita vai para outras empresas. Abaixo de 30% o crédito de IBS/CBS não pesa na decisão: mesmo que TODOS esses clientes aproveitassem crédito integralmente, a receita qualificada ficaria abaixo do piso que o cálculo exige para o repasse fazer sentido. A conta aqui é de carga, não de competitividade.`
    );
  } else if (pj < 0.7) {
    alertas.push(
      `${pjPct} da receita vai para outras empresas e o resto, não. A decisão sobre recolher IBS/CBS por fora do DAS vale para essa parcela — e o custo de apurar por fora incide sobre a receita INTEIRA. É o caso em que a escolha depende de quanto desses clientes realmente aproveita crédito, e vale perguntar antes de decidir.`
    );
  } else if (recomendado?.regime === "simples_puro") {
    alertas.push(
      `${pjPct} da receita vai para outras empresas: a partir de 2027, o Simples unificado entrega crédito de IBS/CBS quase zero a quem compra desta empresa, e isso vira pressão por desconto. Reveja a opção pelo recolhimento por fora do DAS na primeira janela após a abertura.`
    );
  }

  if (e.margem_lucro <= 0.05) {
    alertas.push(
      "Margem projetada muito baixa. Se ela se confirmar, o Lucro Real merece uma segunda olhada — ele tributa o lucro efetivo, não o presumido."
    );
  }

  return alertas;
}

/** a frase de abertura do documento — a conclusão antes da tabela */
export function conclusaoDaAbertura(est: EstudoAbertura): string {
  const nome = est.recomendado?.nome;
  if (!nome) return "Não foi possível recomendar um regime com os dados informados.";
  const regime = est.estavel
    ? `Nos três cenários de faturamento, o regime de menor carga é o mesmo: ${nome}. A escolha não depende de o faturamento vir como projetado — o que é uma boa notícia para quem está começando.`
    : `No faturamento projetado, o regime de menor carga é ${nome} — mas a resposta MUDA nos outros cenários. Vale combinar uma revisão assim que os primeiros meses reais aparecerem.`;
  return [regime, segundaConclusao(est.decisao)].filter(Boolean).join(" ");
}

/**
 * A SEGUNDA FRASE DA CONCLUSÃO — a decisão do híbrido, M3.
 *
 * Fica separada da primeira porque responde outra pergunta, e misturar as duas
 * num parágrafo é como se produz a leitura errada: "o regime é o Simples" e
 * "dentro do Simples, recolher IBS/CBS por fora" não são a mesma escolha, e um
 * fundador que lê uma frase só acha que são.
 *
 * A ordem é a do trabalho: primeiro o regime, depois a opção dentro dele. Não
 * dá para decidir a opção de quem não vai para o Simples.
 */
function segundaConclusao(d: DecisaoDaAbertura | null): string {
  if (!d) return "";
  if (d.sem_resposta_qual) {
    return "Sobre recolher IBS e CBS por fora do documento único: este estudo NÃO responde, porque falta saber quanto dos clientes aproveita crédito integral. Veja o alerta.";
  }
  /* o número só entra na frase quando ele existe — ver `sem_repasse` */
  const folgaPP = d.sem_repasse
    ? null
    : (d.resultado.folga * 100).toFixed(2).replace(".", ",");
  const comFolga = (txt: string, semNumero: string) => (folgaPP === null ? semNumero : txt);
  switch (d.saida) {
    case "S5":
      return `E, dentro do Simples, recolher IBS e CBS por fora do DAS reduz a carga por conta própria, pelos créditos das compras — sem depender de renegociar preço com ninguém. Resta confirmar se o custo de apurar por fora cabe no ganho.`;
    case "S4":
      return `E, dentro do Simples, recolher IBS e CBS por fora do DAS é vantajoso para os dois lados DESDE QUE o preço seja renegociado: o repasse de equilíbrio cabe na folga do comprador, com ${folgaPP} ponto de sobra.`;
    case "S3":
      return `Sobre recolher IBS e CBS por fora do DAS, o cálculo fica na FRONTEIRA (folga de ${folgaPP} ponto) e este estudo não decide por você: a diferença entre os dois caminhos é menor que a margem de erro das premissas, e a escolha é de quem está abrindo.`;
    case "S2":
      return `Sobre recolher IBS e CBS por fora do DAS: a conta fecha, mas depende de um reajuste de preço que não se negocia de saída, com cliente que ainda não existe. A recomendação é começar no documento único e decidir na janela seguinte.`;
    default:
      return comFolga(
        `E, dentro do Simples, NÃO vale recolher IBS e CBS por fora do DAS: pelo perfil de vendas projetado, a carga aumentaria sem retorno equivalente (folga de ${folgaPP} ponto).`,
        "E, dentro do Simples, NÃO vale recolher IBS e CBS por fora do DAS: a receita projetada não vai para clientes que aproveitem o crédito, então não há a quem repassar o custo. Não é questão de quanto, é de não haver o outro lado."
      );
  }
}
