/**
 * TESTE DAS FASES DA JANELA.
 *
 * O selo do cockpit e as réguas de e-mail leem daqui. Errar a fase significa
 * dizer ao contador que o serviço acabou quando ele começou, ou anunciar um
 * prazo de cancelamento que já passou.
 *
 * ───────────────────────────────────────────────────────────────────────────
 * REESCRITO EM 03/12/2026, pela Resolução CGSN nº 194/2026.
 *
 * A versão anterior deste arquivo cravava as datas antigas — 30/09 para o
 * fechamento, 31/10 para a alíquota, 30/11 para o cancelamento — e por isso
 * ACUSOU no primeiro `npm test` depois de a norma mudar. Era o trabalho dela:
 * data de prazo legal é exatamente o tipo de coisa que muda FORA do
 * repositório, sem que nada quebre, e segue sendo exibida por meses.
 *
 * O que mudou não foi só o número. O calendário DEIXOU DE SER UMA FILA: três
 * prazos correm simultaneamente a partir de 31/10, e os testes de prioridade
 * abaixo cravam a ordem entre eles, não só os limites.
 *
 * A FASE NOVA É `abertura`, e ela é a razão desta versão do produto existir: a
 * resolução diz que as regras gerais de prazo não alcançam quem obteve CNPJ
 * entre 31/10 e 31/12/2026. É a única hipótese em que a decisão continua viva
 * depois de 30/10 — e é o objeto da pesquisa.
 */
import { faseDaJanela, MARCOS, JANELA, EFEITO_NA_ABERTURA } from "./janela.js";

let f = 0;
const ok = (c, m, e) => {
  if (!c) { f++; console.log("FALHOU:", m, e === undefined ? "" : JSON.stringify(e)); }
  else console.log("ok:", m);
};
const em = (iso) => new Date(iso + "T12:00:00Z").getTime();

/* ── as datas da norma, cravadas ─────────────────────────────────────────
 * Não é tautologia: é o que faz uma troca descuidada de constante aparecer
 * aqui, e não na tela do contador. */
ok(JANELA.fecha === "2026-10-30", "a janela geral fecha em 30/10 (Res. 194/2026)", JANELA.fecha);
ok(MARCOS.abertura_de === "2026-10-31", "a janela da abertura começa em 31/10", MARCOS.abertura_de);
ok(MARCOS.abertura_ate === "2026-12-31", "...e vai até 31/12", MARCOS.abertura_ate);
ok(MARCOS.cancelavel_de === "2026-11-03", "o cancelamento abre em 03/11", MARCOS.cancelavel_de);
ok(MARCOS.cancelavel_ate === "2026-12-20", "...e fecha em 20/12", MARCOS.cancelavel_ate);
ok(MARCOS.aliquota_ate === "2026-12-15", "o Senado tem até 15/12 para a alíquota", MARCOS.aliquota_ate);

/* ── a sequência ─────────────────────────────────────────────────────────── */
ok(faseDaJanela(em("2026-08-15")).fase === "antes", "agosto: ainda não abriu");
ok(faseDaJanela(em("2026-09-01")).fase === "aberta", "1º de setembro: aberta");
ok(faseDaJanela(em("2026-09-30")).fase === "aberta", "30 de setembro ainda é dentro");
ok(faseDaJanela(em("2026-10-15")).fase === "aberta", "15/10 AINDA é dentro — era o bug da data velha");
ok(faseDaJanela(em("2026-10-30")).fase === "aberta", "30/10 é o último dia da regra geral");
ok(faseDaJanela(em("2026-10-31")).fase === "abertura", "31/10: entra a janela da abertura");
ok(faseDaJanela(em("2026-12-31")).fase === "abertura", "31/12 é o último dia da abertura");
ok(faseDaJanela(em("2027-01-05")).fase === "efeito", "janeiro: regime rodando");
ok(faseDaJanela(em("2027-02-20")).fase === "efeito", "fevereiro ainda aponta para março");
ok(faseDaJanela(em("2027-04-01")).fase === "proxima", "depois de março: nova janela");

/* ── A PRIORIDADE ENTRE PRAZOS QUE SE SOBREPÕEM ──────────────────────────
 *
 * Em 03/12/2026 três prazos estão abertos ao mesmo tempo: alíquota (até 15/12),
 * cancelamento (até 20/12) e abertura (até 31/12). Só um selo cabe na tela.
 *
 * A regra é: ganha o prazo que ainda admite DECISÃO NOVA. Os outros dois dizem
 * o que fazer com decisão já tomada, e quem já decidiu não está olhando o selo
 * para saber se ainda pode decidir.
 *
 * Sem este teste, a ordem dos `if` em `faseDaJanela` é acidente — e um refactor
 * que os reordene troca a mensagem da tela sem quebrar nada. */
ok(faseDaJanela(em("2026-12-03")).fase === "abertura",
   "com três prazos abertos, a ABERTURA ganha o selo", faseDaJanela(em("2026-12-03")).fase);
ok(faseDaJanela(em("2026-11-10")).fase === "abertura",
   "em novembro também: abertura na frente de cancelamento");

/* ── o defeito que este arquivo existe para impedir ──────────────────────── */
const nenhum = ["2026-10-05", "2026-11-10", "2026-12-03", "2027-01-15", "2027-05-01"]
  .map((d) => faseDaJanela(em(d)).selo)
  .filter((s) => /encerrad/i.test(s));
ok(nenhum.length === 0, "nunca diz 'encerrada' depois do fechamento da regra geral", nenhum);

/* nenhuma fase pode repetir data REVOGADA — é o erro que a norma nova criou */
const datasTodas = ["2026-08-01","2026-09-15","2026-10-15","2026-11-15","2026-12-03","2027-01-01","2027-06-01"];
const comDataVelha = datasTodas
  .map((d) => ({ d, x: faseDaJanela(em(d)) }))
  .filter(({ x }) => /30\/09|30 de setembro|30\/11/.test(x.selo + " " + x.chamada));
ok(comDataVelha.length === 0,
   "nenhuma fase repete as datas revogadas pela 194/2026",
   comDataVelha.map((c) => c.d));

/* toda fase tem selo e chamada — selo vazio some da tela sem avisar */
ok(datasTodas.every((d) => {
  const x = faseDaJanela(em(d));
  return x.selo.length > 3 && x.chamada.length > 20;
}), "toda fase tem selo e chamada");

/* ── contagem regressiva ─────────────────────────────────────────────────── */
const ab = faseDaJanela(em("2026-12-20"));
ok(ab.dias === 11, "20/12 → faltam 11 dias para 31/12", ab.dias);
const ultimo = faseDaJanela(em("2026-12-31"));
ok(ultimo.dias === 0, "31/12 → 0 dias", ultimo.dias);
ok(/último dia/i.test(ultimo.selo), "no dia do marco o selo diz 'último dia'", ultimo.selo);

/* ── o que a abertura precisa DIZER ──────────────────────────────────────
 * O efeito desde o início da atividade é a diferença material entre o estudo
 * de abertura e o de carteira. Se a frase sair da fase, o contador passa a ler
 * a abertura como se ela valesse de janeiro. */
const aberta = faseDaJanela(em("2026-12-03"));
ok(/31\/12/.test(aberta.chamada), "a chamada da abertura diz até quando", aberta.chamada);
ok(/in[íi]cio da atividade/i.test(aberta.chamada),
   "a chamada da abertura diz que o efeito pode ser desde o início da atividade", aberta.chamada);
ok(/in[íi]cio da atividade/i.test(EFEITO_NA_ABERTURA),
   "a constante existe para o laudo e o termo dizerem a mesma coisa que a tela");

/* ── a próxima janela é PREVISÃO e o produto precisa dizer isso ──────────── */
ok(MARCOS.proxima_confirmada === false, "a próxima janela está marcada como não confirmada");
ok(faseDaJanela(em("2027-01-10")).previsto === true, "a fase de efeito avisa que a data é prevista");
ok(faseDaJanela(em("2026-09-15")).previsto === false, "a janela publicada NÃO é marcada como prevista");
ok(faseDaJanela(em("2026-12-03")).previsto === false, "a janela da abertura é norma publicada, não previsão");

console.log(f === 0 ? "TODOS OS TESTES PASSARAM" : `${f} FALHAS`);
process.exit(f ? 1 : 0);
