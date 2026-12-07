/**
 * ═══════════════════════════════════════════════════════════════════════════
 * A CIÊNCIA DOS EFEITOS — o que o signatário declara ter entendido.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * POR QUE ESTE MÓDULO EXISTE: a mesma razão de `lib/memoria.ts`, em 07/12/2026.
 * O instrumento da pesquisa passa a ser só a abertura, separado do SaaS de
 * carteira, e `lib/termo-abertura.ts` importava estas cláusulas de
 * `lib/termo.ts` — módulo de carteira. O fechamento de dependências do
 * instrumento continha o produto comercial, que é o que a seção 5 pede que não
 * aconteça.
 *
 * MOVIDO, NÃO COPIADO. Esta lista é a que tem o histórico mais acidentado do
 * projeto: a constante VIVA já foi impressa em 21 termos emitidos, dois deles
 * ASSINADOS, fazendo o papel afirmar que o signatário deu ciência de um texto
 * que não existia no dia. Duas cópias dela divergiriam, e a divergência
 * apareceria num documento assinado.
 *
 * O QUE É COMUM ÀS DUAS DECISÕES, e por isso mora aqui: os efeitos da opção
 * pelo regime regular de IBS/CBS não dependem de a empresa estar abrindo ou já
 * existir. O cadeado do art. 41 § 5º, a ordem da negociação, o prazo do
 * cancelamento — tudo isso vale igual.
 *
 * O QUE NÃO É COMUM fica em cada lado: `CLAUSULAS_ESSENCIAIS` e
 * `cienciaDefasada` são da carteira (medem termo DEFEITUOSO entre os já
 * emitidos), e `CIENCIA_DA_ABERTURA` é do instrumento (os números são projeção,
 * a janela é outra, o teto do Simples e o Fator R furam a projeção sozinhos).
 */
/**
 * OS TRÊS ESTADOS DA DECISÃO, e eles não mudam de significado porque a empresa
 * está abrindo. O que muda é o que `adiar` CUSTA — ver `custoDeAdiarNaAbertura`.
 */
export type TipoDecisao = "seguir" | "divergir" | "adiar";

/** aceita só os três estados — corpo de requisição não é fonte confiável de tipo */
export function ehTipoDecisao(x: unknown): x is TipoDecisao {
  return x === "seguir" || x === "divergir" || x === "adiar";
}

/**
 * A CIÊNCIA DOS EFEITOS.
 *
 * O terceiro item é novo e é o que faltava: "vale por semestre e não pode ser
 * alterada no período" era verdade pela metade. O art. 41 § 5º da LC 214/2025
 * veda a saída do regime regular a quem recebeu ressarcimento de créditos no
 * ano-calendário corrente ou no anterior — e esse é justamente o perfil que a
 * conta mais manda optar. Já estava no laudo; faltava no termo, que é o
 * documento que a pessoa assina.
 */
export const CIENCIA_DOS_EFEITOS: string[] = [
  "A opção vale por semestre e não pode ser alterada dentro do período.",
  "Quem não optar dentro do prazo permanece no regime tradicional.",
  "ATENÇÃO — a reversibilidade tem uma exceção: quem exercer a opção, acumular saldo credor e " +
    "PEDIR RESSARCIMENTO fica impedido de retornar ao recolhimento pelo DAS, no ano-calendário " +
    "corrente e no seguinte (art. 41, § 5º, da LC 214/2025). Nesse caso a decisão deixa de ser " +
    "semestral e passa a ser de mão única.",
  "Ao exercer a opção, o crédito integral passa ao cliente AUTOMATICAMENTE, independentemente de " +
    "acordo de preço. Negocie o reajuste ANTES de optar e registre por escrito: quem opta primeiro " +
    "e negocia depois negocia sem nada para trocar.",
  "A decisão afeta preço, crédito ao cliente e competitividade.",
  "A análise é estimativa de cenário; a alíquota de referência de IBS/CBS só é fixada por Resolução " +
    "do Senado até 15/12/2026, depois do fim desta janela.",
  "Os cálculos são de responsabilidade técnica do profissional que assina o laudo. O resultado " +
    "comercial da negociação de preço é decisão e risco da empresa.",
  /* acrescentada em 05/08/2026, apontada por auditoria externa; PRECISADA em
     07/08/2026 após verificar a Resolução CGSN nº 186/2026 em três fontes.
     Informação de PRAZO, não de risco: quem opta ainda tem até 30/11 para
     desistir, e essa porta é a única resposta possível a "e se a alíquota de
     referência sair pior do que a estimada?" — ela é fixada em 31/10, dentro
     dessa janela.

     A versão anterior dizia que a decisão podia ser "revista" — e revista tem
     dois sentidos, enquanto a porta tem um só: sai quem optou, não entra quem
     não optou, e cancelamento não se desfaz. Num documento que o cliente
     ASSINA, a direção da porta não fica por conta da leitura. */
  /* DATAS CORRIGIDAS EM 04/12/2026 pela Resolução CGSN 194/2026. Diziam "até 30
     de novembro de 2026" para o cancelamento e "31/10/2026" para a alíquota —
     as duas revogadas. Num documento que o cliente ASSINA, prazo errado é o
     pior defeito possível: ele decide com base nele. */
  "A opção pode ser CANCELADA, de forma irretratável, de 03/11 a 20/12/2026. A porta é somente de " +
    "saída: não há adesão nova nesse período, e cancelamento feito não se desfaz. Como a alíquota " +
    "de referência de IBS/CBS só é fixada até 15/12/2026, esse é o período em que a conta pode ser " +
    "refeita à luz do número definitivo antes de manter ou desfazer a opção.",
];
