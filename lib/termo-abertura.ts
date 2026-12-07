/**
 * ═══════════════════════════════════════════════════════════════════════════
 * O TERMO DA ABERTURA — o documento que faltava inteiro.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * O QUE FALTAVA, e é a proposição 3 da pesquisa.
 *
 * O fluxo da abertura está completo até o penúltimo passo: a Etapa 1 classifica
 * (lib/etapa1.ts), o motor decide (`decisaoDaAbertura`), a varredura diz em que
 * ponto a resposta muda (`pontosDeVirada`), o código identifica o caso sem nome
 * nem CNPJ (lib/caso.ts) e o estudo sai impresso (components/FolhaAbertura.tsx).
 *
 * E aí parava. NÃO HAVIA TERMO. O fundador recebia um estudo com uma
 * recomendação e nada registrava a decisão dele — nem que houve decisão. É
 * exatamente o defeito que o termo da carteira existe para corrigir, e que
 * `lib/termo.ts` descreve na primeira linha: "o caso em que o contador
 * recomendou permanecer e todo mundo concordou produzia EXATAMENTE o mesmo
 * documento que o caso em que ele recomendou optar e o empresário decidiu o
 * contrário".
 *
 * ───────────────────────────────────────────────────────────────────────────
 * POR QUE NÃO DÁ PARA USAR O TERMO DA CARTEIRA, e eu tentei.
 *
 * Três diferenças de substância, não de layout:
 *
 *  1. O PRAZO É OUTRO. A janela geral fechou em 30/10/2026. Quem obteve CNPJ a
 *     partir de 31/10 decide até 31/12 — e nesse caso a opção pode produzir
 *     efeito DESDE O INÍCIO DA ATIVIDADE, não a partir de janeiro. O termo da
 *     carteira afirma o contrário, com razão, para o caso dele.
 *
 *  2. OS NÚMEROS SÃO PROJEÇÃO, NÃO APURAÇÃO. O termo da carteira se apoia na
 *     RBT12, que é fato escriturado. Aqui tudo — faturamento, mix de cliente,
 *     folha — é estimativa de quem está abrindo, dada antes de existir a
 *     primeira nota. Um termo que não disser isso na cara transforma palpite do
 *     fundador em responsabilidade técnica do contador.
 *
 *  3. QUEM ASSINA NÃO TEM HISTÓRICO PARA CONFERIR. O cliente de carteira lê
 *     "receita qualificada de 62%" e sabe se bate com a realidade dele. O
 *     fundador não tem com o que comparar. Por isso o termo da abertura precisa
 *     dos GATILHOS EM REAIS: não "a 62% a resposta muda", mas "se o faturamento
 *     passar de R$ 48 mil/mês, me avise, porque a resposta muda ali".
 *
 * O QUE É COMPARTILHADO CONTINUA COMPARTILHADO. As cláusulas de ciência do
 * cadeado do art. 41 § 5º e da ordem da negociação vêm de `lib/termo.ts`, por
 * importação. Copiá-las criaria a segunda verdade de sempre, que diverge na
 * primeira correção — e é a lista de cláusulas, justamente, que tem o histórico
 * mais acidentado deste projeto.
 */
import { JANELA, MARCOS, EFEITO_NA_ABERTURA, dataDoMarco } from "./janela";
import { CIENCIA_DOS_EFEITOS, type TipoDecisao } from "./ciencia";
import { ehOptar, pct, moeda, SAIDAS, type Saida } from "./motor";
import { rotuloDoCaso } from "./caso";
import { fraseDaVirada, FATOR_R_LIMITE, type EstudoAbertura, type EixoDeVirada } from "./abertura";

/**
 * AS CLÁUSULAS QUE SÓ A ABERTURA TEM.
 *
 * A primeira é a mais importante do documento e é a razão de ele existir
 * separado: ela diz, em texto que o fundador assina, DE QUEM SÃO OS NÚMEROS.
 *
 * As outras duas são consequências do mesmo fato — decidir antes de faturar.
 * Teto do Simples e Fator R não são curiosidade técnica aqui: são as duas
 * formas de a projeção furar sozinha, sem ninguém errar nada, só porque o
 * negócio cresceu ou contratou.
 */
export const CIENCIA_DA_ABERTURA: string[] = [
  "OS NÚMEROS DESTE ESTUDO SÃO PROJEÇÃO, não apuração. Faturamento, mix de clientes e folha " +
    "foram informados por quem está abrindo o negócio, antes da primeira nota emitida. Nenhum " +
    "deles foi conferido em escrituração, porque ainda não existe escrituração para conferir. Se " +
    "a realidade do primeiro semestre vier diferente da projeção, a recomendação muda — e os " +
    "pontos de virada abaixo dizem a partir de que valor.",
  `A janela da abertura corre de ${dataDoMarco(MARCOS.abertura_de)} a ${dataDoMarco(MARCOS.abertura_ate)}: ` +
    "a regra geral de prazo não alcança quem obteve CNPJ nesse intervalo. " +
    EFEITO_NA_ABERTURA,
  "Ultrapassar o teto do Simples Nacional no curso do ano não é escolha: a empresa sai do regime " +
    "por lei, e a decisão tomada aqui perde o objeto. Faturamento crescendo acima do projetado é " +
    "motivo para refazer a conta, não para confirmá-la.",
  `No setor de serviço, a relação entre folha e faturamento (Fator R, ${pct(FATOR_R_LIMITE)}) decide o ` +
    "anexo, e o anexo decide quanto do DAS já é IBS/CBS. Contratar — ou deixar de contratar — " +
    "desloca a conta sem que nada na decisão tenha mudado.",
];

/**
 * A LISTA INTEIRA, na ordem em que o documento a imprime.
 *
 * A DA ABERTURA VEM PRIMEIRO, e isto é escolha. A cláusula que diz que os
 * números são projeção do próprio signatário é a que ele precisa ler antes de
 * qualquer número aparecer; enterrada na posição seis, ela vira letra miúda —
 * e letra miúda sobre a origem do dado é o que faz o papel não servir depois.
 */
export const CIENCIA_NA_ABERTURA: string[] = [...CIENCIA_DA_ABERTURA, ...CIENCIA_DOS_EFEITOS];

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * QUANDO O TERMO NÃO PODE SER EMITIDO.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Isto não é validação de formulário: é a trava que impede o pior documento que
 * este produto conseguiria produzir.
 *
 * `sem_resposta_qual` significa que a pergunta "quantos dos seus clientes
 * aproveitam o crédito?" ficou em branco. O motor devolve S1 nesse caso, porque
 * `rq = b2b × 0 = 0` — e S1 se chama "não compensa". Emitir o termo assim
 * produziria um papel ASSINADO afirmando que a opção não serve para um negócio
 * em que ninguém verificou se ela serve. A M3 já tinha achado a versão branda
 * desse defeito no estudo; no termo ele é irreversível, porque o documento
 * assinado é a prova que sobra.
 *
 * Note que `sem_repasse` NÃO impede. Ali a pergunta foi respondida e a resposta
 * é que não há ninguém do outro lado — `rq = 0` por `venda_pj = 0`. Isso é uma
 * conclusão legítima e o termo pode afirmá-la; o que não pode é imprimir o
 * `-Infinity` que ela gera, e disso cuida `baseadoEm`.
 */
export function impedimentoDoTermo(est: EstudoAbertura): string | null {
  if (!est.decisao || est.decisao.sem_resposta_qual) {
    return (
      "Falta a resposta de quantos clientes do negócio aproveitam o crédito de IBS/CBS. Sem ela o " +
      "cálculo não tem a parcela que decide, e o termo afirmaria uma recomendação que ninguém " +
      "verificou. Responda no estudo antes de emitir."
    );
  }
  if (!est.recomendado) {
    return "O comparativo de regimes não produziu resultado para estas premissas — refaça o estudo.";
  }
  return null;
}

export interface TermoDaAbertura {
  /** o cabeçalho: o caso, sempre; o nome, quando houver (seção 4.3) */
  titulo: string;
  recomendacao: {
    decisao: "optar" | "permanecer";
    saida: Saida;
    titulo: string;
    baseado_em: string[];
  };
  /** as cláusulas de ciência, na ordem impressa */
  clausulas: string[];
  /** os pontos de virada em reais — o que o fundador precisa vigiar */
  gatilhos: string[];
  /** o prazo desta janela, congelado na emissão (ver lib/termo.ts, `prazo`) */
  prazo: string;
  /** não-nulo = não emita. Ver `impedimentoDoTermo`. */
  impedimento: string | null;
}

/**
 * O GATILHO EM REAIS — e por que existe uma segunda frase para os mesmos dados.
 *
 * `fraseDaVirada` descreve o eixo de fora: "a partir de R$ 48.000/mês, a decisão
 * sobre o híbrido passa de S1 para S4". É a frase certa para o ESTUDO, que é
 * material de análise.
 *
 * No termo a mesma informação tem outra função: dizer ao signatário o que ele
 * tem de acompanhar, e avisar. "Passa de S1 para S4" não é instrução para quem
 * acabou de abrir uma empresa; "se o faturamento passar de R$ 48 mil/mês,
 * procure o contador antes do fim do semestre" é.
 *
 * O RISCO DE ESCREVER A SEGUNDA FRASE é o de sempre neste projeto: duas
 * verdades que divergem na primeira correção. A defesa é que ela não recalcula
 * nada — lê `ex.viradas[].valor` e `ex.atual`, os mesmos campos — e a trava da
 * suíte confere que todo valor que esta frase imprime aparece também na de
 * `fraseDaVirada`. Se as duas discordarem de um número, a suíte para.
 *
 * O EIXO ESTÁVEL USA A FRASE DO ESTUDO, sem reescrita. "Varri de X a Y e a
 * recomendação não muda" já é exatamente o que o termo quer dizer, e é uma
 * afirmação mais forte que qualquer paráfrase minha.
 */
export function gatilhoDoTermo(ex: EixoDeVirada): string {
  if (!ex.viradas.length) return fraseDaVirada(ex);

  const comoValor = (v: number) =>
    ex.eixo === "venda_pj" ? `${Math.round(v * 100)}% da receita` : `${moeda(Math.round(v))}/mês`;
  const oQue = {
    receita: "o faturamento",
    venda_pj: "a parcela vendida a outras empresas",
    folha: "a folha",
  }[ex.eixo];

  const pontos = ex.viradas
    .map((v) => {
      const dir = v.sentido === "subindo" ? "passar de" : "cair abaixo de";
      const extra = v.mais_adiante ? " (e muda outra vez adiante)" : "";
      return `${dir} ${comoValor(v.valor)}${extra}`;
    })
    .join(", ou ");

  return (
    `Se ${oQue} — hoje projetado em ${comoValor(ex.atual)} — ${pontos}, a recomendação deste ` +
    "estudo deixa de valer e a conta precisa ser refeita antes do fim do semestre."
  );
}

/**
 * OS FATOS QUE SUSTENTAM A RECOMENDAÇÃO.
 *
 * Mesma regra do termo da carteira: derivados dos números do estudo, nunca uma
 * lista genérica. E com a guarda do `-Infinity` que a M3 pagou para aprender —
 * `sem_repasse` é o caso em que `re` não tem denominador, e ali o documento diz
 * o que de fato aconteceu em vez de imprimir um símbolo.
 */
function baseadoEm(est: EstudoAbertura): string[] {
  const d = est.decisao;
  if (!d) return [];
  const r = d.resultado;
  const fora: string[] = [];

  fora.push(
    `Anexo ${d.anexo} pela projeção, com ${pct(d.das)} da receita saindo do DAS como IBS/CBS — ` +
      "é esta parcela, e não os 3,65% que se repete por aí, que a opção desloca."
  );
  fora.push(
    `Receita qualificada de ${pct(r.rq)}: a parcela do faturamento projetado que gera crédito para ` +
      "quem compra, e é ela que dá (ou tira) sentido à opção."
  );

  if (d.sem_repasse) {
    fora.push(
      "Não há receita qualificada na projeção: o negócio vende a quem não aproveita crédito de " +
        "IBS/CBS. O repasse de preço não tem a quem ser cobrado, e a opção só acrescentaria custo."
    );
  } else if (ehOptar(d.saida) && r.cl <= 0) {
    fora.push(
      `Custo líquido de ${pct(r.cl)}: no regime regular o negócio pagaria MENOS, pelos créditos das ` +
        "próprias compras. A vantagem não depende de renegociar preço com ninguém."
    );
  } else {
    fora.push(
      `Repasse de preço necessário de ${pct(r.re)}, contra ${pct(r.fc)} de crédito que o cliente ` +
        `empresa passa a ganhar — folga de ${(r.folga * 100).toFixed(1)} ponto percentual.`
    );
  }

  const fr = est.fator_r;
  if (fr.aplicavel && fr.vale) fora.push(fr.frase);

  return fora;
}

/**
 * O TERMO, MONTADO. Puro: recebe o estudo e devolve o que o documento imprime.
 *
 * NÃO RECALCULA NADA. Lê `est.decisao`, que é o resultado congelado do motor no
 * cenário base. É a mesma disciplina de `recomendacaoDoTermo` em lib/termo.ts, e
 * a razão é a que está escrita lá: recalcular metade da recomendação produz um
 * documento com duas verdades, que escolhe uma por linha.
 */
export function termoDaAbertura(
  est: EstudoAbertura,
  codigo: string,
  nome?: string | null
): TermoDaAbertura {
  const impedimento = impedimentoDoTermo(est);
  const d = est.decisao;
  const saida = (d?.saida ?? "S1") as Saida;

  return {
    titulo: rotuloDoCaso(codigo, nome),
    recomendacao: {
      decisao: ehOptar(saida) ? "optar" : "permanecer",
      saida,
      titulo: SAIDAS[saida]?.titulo ?? "—",
      baseado_em: impedimento ? [] : baseadoEm(est),
    },
    clausulas: CIENCIA_NA_ABERTURA,
    /* a varredura devolve [] quando a premissa decisiva está em branco — e aí o
       impedimento já respondeu. Ver `pontosDeVirada`: vazio ali significa "não
       se relata estabilidade", não "nada muda". */
    gatilhos: impedimento ? [] : est.viradas.map(gatilhoDoTermo),
    prazo:
      `${dataDoMarco(MARCOS.abertura_de)} a ${dataDoMarco(MARCOS.abertura_ate)} · ` +
      `efeito desde o início da atividade (janela geral: ${dataDoMarco(JANELA.abre)} a ${dataDoMarco(JANELA.fecha)})`,
    impedimento,
  };
}

/**
 * OS TRÊS ESTADOS SÃO OS MESMOS — e por isso o tipo vem de lá.
 *
 * `seguir`, `divergir` e `adiar` não mudam de significado porque a empresa está
 * abrindo. O que muda é o que `adiar` CUSTA: na carteira, quem não opta fica no
 * tradicional e revê em março. Na abertura, quem não opta dentro da janela perde
 * a hipótese de a opção valer desde o início da atividade — e essa hipótese não
 * volta, porque ela depende da data do CNPJ.
 */
export function custoDeAdiarNaAbertura(): string {
  return (
    `Não decidir até ${dataDoMarco(MARCOS.abertura_ate)} não é adiar para março: a opção com efeito ` +
    "desde o início da atividade depende de o CNPJ ter sido obtido nesta janela, e essa condição " +
    "não se repete. Quem não exercer agora decide depois, nas regras gerais, e com o efeito " +
    "começando lá na frente."
  );
}

export const ROTULO_ADIAR_ABERTURA: Record<TipoDecisao, string> = {
  seguir: "Acompanha a recomendação do estudo",
  divergir: "Decide diferente do recomendado",
  adiar: "Não decide nesta janela",
};
