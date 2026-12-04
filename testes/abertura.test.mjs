/**
 * TESTE DO ESTUDO DE ABERTURA.
 *
 * Este motor tem uma característica perigosa: ele responde uma pergunta que o
 * cliente vai SEGUIR. "Abra no Anexo III" e "abra no Presumido" mudam a vida
 * fiscal de uma empresa por anos, e o erro só aparece meses depois, quando já
 * não dá para desfazer sem custo.
 *
 * Por isso os testes aqui não conferem só se a função devolve algo: conferem o
 * SENTIDO das respostas — que o fator R deixe de compensar quando o
 * pró-labore necessário cresce demais, que o alerta do Anexo IV apareça para
 * construção, que o teto do Simples seja avisado antes de a empresa bater nele.
 *
 * Rodado pelo testes/rodar-tudo.mjs junto das demais suítes puras.
 */
import {
  ENTRADA_PADRAO,
  CENARIOS,
  FATOR_R_LIMITE,
  anexoDeAbertura,
  entradaAnual,
  estudarFatorR,
  estudarAbertura,
  conclusaoDaAbertura,
  fracaoPJ,
  PJ_MINIMO,
} from "./abertura.js";
import { PREMISSAS_PADRAO, premissasDoSetor, TETOS } from "./comparativo.js";
import { PARAMETROS_2027 } from "./motor.js";

let f = 0;
const ok = (c, m, e) => {
  if (!c) { f++; console.log("FALHOU:", m, e === undefined ? "" : JSON.stringify(e)); }
  else console.log("ok:", m);
};

const com = (x) => ({ ...ENTRADA_PADRAO, ...x });

/* ───────────────────────────── o anexo de partida ───────────────────────── */
// serviço com folha magra cai no V; com folha gorda, no III. É a regra que
// decide o imposto de um escritório inteiro de prestadores.
ok(anexoDeAbertura("servicos", 360000, 36000) === 5, "serviço com folha de 10% nasce no Anexo V");
ok(anexoDeAbertura("servicos", 360000, 120000) === 3, "serviço com folha de 33% nasce no Anexo III");
ok(anexoDeAbertura("servicos", 360000, 360000 * FATOR_R_LIMITE) === 3, "exatamente 28% já é Anexo III");
ok(anexoDeAbertura("comercio", 360000, 0) === 1, "comércio não depende de folha");
ok(anexoDeAbertura("construcao", 360000, 999999) === 4, "construção vai para o IV mesmo com folha alta");

/* ───────────────────────────── mensal → anual ───────────────────────────── */
{
  const a = entradaAnual(com({ receita_mensal: 30000, folha_mensal: 2000, prolabore_mensal: 3000 }));
  ok(a.receita === 360000, "receita mensal vira anual", a.receita);
  ok(a.folha === 60000, "folha ANUAL soma salários e pró-labore", a.folha);
  const alto = entradaAnual(com({ receita_mensal: 30000 }), 1.5);
  ok(alto.receita === 540000, "o fator do cenário multiplica só a receita", alto.receita);
}

/* ───────────────────────────── fator R: a conta que decide ──────────────── */
{
  // serviço com pró-labore baixo: subir até 28% costuma valer muito
  const e = com({ setor: "servicos", receita_mensal: 30000, folha_mensal: 0, prolabore_mensal: 2000 });
  const r = estudarFatorR(e, premissasDoSetor("servicos"));
  ok(r.aplicavel === true, "fator R se aplica a serviço");
  ok(r.prolabore_extra_mensal > 0, "diz quanto falta de pró-labore por mês", r.prolabore_extra_mensal);
  ok(Math.abs(r.folha_alvo_anual - 360000 * FATOR_R_LIMITE) < 1, "o alvo é 28% da receita anual");
  ok(r.economia_anual > 0, "sair do V para o III economiza DAS", r.economia_anual);
  ok(r.vale === r.economia_anual > r.custo_extra_anual, "a recomendação segue a conta, não a torcida");
  ok(/pró-labore/.test(r.frase), "a frase explica o que fazer");
}
{
  // já acima dos 28%: nada a fazer, e o aviso é de MANTER
  const e = com({ setor: "servicos", receita_mensal: 10000, folha_mensal: 0, prolabore_mensal: 4000 });
  const r = estudarFatorR(e, premissasDoSetor("servicos"));
  ok(r.prolabore_extra_mensal === 0, "quem já está no III não precisa subir nada");
  ok(r.vale === true && /Mantenha|garantido/.test(r.frase), "e é avisado de que a folha sustenta o enquadramento", r.frase);
}
{
  // comércio não tem essa escolha — e prometer que tem seria mentira
  const r = estudarFatorR(com({ setor: "comercio" }), PREMISSAS_PADRAO);
  ok(r.aplicavel === false, "fora do serviço, o fator R não se aplica");
  ok(r.prolabore_extra_mensal === 0 && r.economia_anual === 0, "e não inventa números");
}

/* ───────────────────────────── os três cenários ─────────────────────────── */
{
  const est = estudarAbertura(com({ receita_mensal: 30000 }));
  ok(est.cenarios.length === CENARIOS.length, "um resultado por cenário");
  ok(est.cenarios[0].receita_anual < est.cenarios[1].receita_anual, "o cenário baixo é menor que o base");
  ok(est.cenarios[2].receita_anual > est.cenarios[1].receita_anual, "e o alto é maior");
  ok(est.recomendado !== undefined, "há um regime recomendado no cenário base");
  ok(est.cenarios.every((c) => c.comparativo.regimes.length === 4), "os quatro regimes em cada cenário");
  ok(typeof est.estavel === "boolean", "diz se a resposta é estável entre cenários");
  ok(/regime de menor carga/.test(conclusaoDaAbertura(est)), "a conclusão vem em português", conclusaoDaAbertura(est));
}

/* ───────────────────────────── os alertas ───────────────────────────────── */
{
  const est = estudarAbertura(com({ setor: "construcao", receita_mensal: 50000, folha_mensal: 20000 }));
  ok(est.alertas.some((a) => /Anexo IV/.test(a)), "construção é avisada da patronal fora do DAS", est.alertas);
}
{
  // 300k/mês = 3,6mi/ano; no cenário alto passa do teto de 4,8mi
  const est = estudarAbertura(com({ setor: "comercio", receita_mensal: 300000 }));
  ok(est.cenarios[2].receita_anual > TETOS.simples, "o cenário alto realmente estoura o teto");
  ok(est.alertas.some((a) => /teto do Simples/.test(a)), "e o estouro é avisado antes de acontecer", est.alertas);
}
/* ═══════════════════ A PARCELA DE PJ — M2, 04/12/2026 ═══════════════════
 *
 * `vende_para_pj: boolean` virou `venda_pj: number`. O booleano forçava quem
 * atende 60% frota de empresa e 40% pessoa física a escolher um dos dois lados
 * e ler um documento que afirmava o contrário da empresa dele.
 */
{
  const base = { setor: "comercio", receita_mensal: 20000 };
  const temCredito = (e) => e.alertas.some((a) => /crédito/.test(a));
  const pouco = estudarAbertura(com({ ...base, venda_pj: 0.1 }));
  const meio  = estudarAbertura(com({ ...base, venda_pj: 0.5 }));
  const muito = estudarAbertura(com({ ...base, venda_pj: 0.95 }));

  ok(temCredito(pouco) && temCredito(meio) && temCredito(muito),
     "as três faixas falam de crédito — em sentidos diferentes");
  ok(pouco.alertas.some((a) => /não pesa na decisão/.test(a)),
     "abaixo do piso, o crédito é declarado irrelevante", pouco.alertas);
  ok(!pouco.alertas.some((a) => /pressão por desconto/.test(a)),
     "e não recebe o alerta de competitividade");
  ok(muito.alertas.some((a) => /pressão por desconto/.test(a)),
     "quase toda a receita em PJ recebe o alerta de competitividade", muito.alertas);

  /* O CASO DO MEIO É A RAZÃO DESTA RODADA. Com o booleano ele não existia: a
     empresa 50/50 recebia um dos dois textos, e os dois mentiam sobre ela. */
  ok(meio.alertas.some((a) => /vale para essa parcela/.test(a)),
     "o caso misto tem alerta PRÓPRIO, e não o de um dos extremos", meio.alertas);
  ok(!meio.alertas.some((a) => /não pesa na decisão/.test(a) || /pressão por desconto/.test(a)),
     "...e não recebe nenhum dos dois textos dos extremos");

  /* O NÚMERO SAI NO ALERTA. Sem ele o contador lê "uma parte" e não tem o que
     levar para a conversa — e é a conversa que o protocolo mede. */
  ok(meio.alertas.some((a) => /50%/.test(a)), "o alerta imprime a parcela", meio.alertas);

  /* ─────────────── O CRITÉRIO DE PRONTO DA M2, LITERAL ───────────────────
   * O plano exige: "um teste crava que 0,49 e 0,51 não produzem o mesmo
   * estudo — hoje produzem". Com o booleano, os dois caíam no mesmo lado. */
  const a49 = estudarAbertura(com({ ...base, venda_pj: 0.49 }));
  const a51 = estudarAbertura(com({ ...base, venda_pj: 0.51 }));
  ok(JSON.stringify(a49.alertas) !== JSON.stringify(a51.alertas),
     "0,49 e 0,51 NÃO produzem o mesmo estudo — era o defeito que a M2 conserta",
     { a49: a49.alertas.find((x) => /%/.test(x)), a51: a51.alertas.find((x) => /%/.test(x)) });

  /* ─────────── O PISO É DERIVADO, NÃO ARBITRADO ─────────────────────────
   * `PJ_MINIMO` tem de ser o MESMO `rqMin` do motor. Se alguém mexer num e não
   * no outro, a tela passa a dizer que o crédito não pesa num ponto diferente
   * daquele em que o cálculo o descarta — e as duas afirmações do produto
   * divergem sem ninguém notar.
   *
   * A aritmética que justifica o piso: rq = b2b × qual, com qual ≤ 1, logo
   * b2b < 0,30 força rq < 0,30 em QUALQUER caso. */
  ok(PJ_MINIMO === PARAMETROS_2027.rqMin,
     "o piso da parcela de PJ é o mesmo rqMin do motor, não um número novo",
     { PJ_MINIMO, rqMin: PARAMETROS_2027.rqMin });

  /* ─────────── REGISTRO ANTIGO CONTINUA LEGÍVEL ─────────────────────────
   * Esta é a trava que impede o pior defeito possível aqui: o estudo é gravado
   * como JSONB e o DOCUMENTO é renderizado desse JSON, não recalculado. Um
   * estudo emitido antes da M2 traz `vende_para_pj` e nenhum `venda_pj`. Ler o
   * campo novo direto faria todo documento já emitido imprimir vazio na linha
   * da parcela — calado, num papel assinado. */
  ok(fracaoPJ({ vende_para_pj: true }) === 1 && fracaoPJ({ vende_para_pj: false }) === 0,
     "registro antigo (booleano) ainda é lido, e converte para 1 e 0");
  ok(fracaoPJ({ venda_pj: 0.42 }) === 0.42, "registro novo é lido como está");
  ok(fracaoPJ({ venda_pj: 0.5, vende_para_pj: false }) === 0.5,
     "com os dois campos, o novo manda — é ele que o estudo calculou");
  ok(fracaoPJ({}) === 0,
     "sem nenhum dos dois, assume 0: errar para o lado de NÃO recomendar o híbrido");
  ok(fracaoPJ({ venda_pj: 1.7 }) === 1 && fracaoPJ({ venda_pj: -3 }) === 0,
     "fora da faixa, prende em 0 e 1 em vez de propagar absurdo");

  /* ─────────── O PADRÃO NÃO PODE SENTAR EM CIMA DE UM CORTE ─────────────
   * Eu havia posto `venda_pj: 0.7` no ENTRADA_PADRAO, que é EXATAMENTE a divisa
   * entre a faixa mista e a de competitividade. Padrão sobre a divisa faz o
   * texto do documento depender de o corte ser `<` ou `<=` — detalhe que
   * ninguém lembra ao mexer na faixa meses depois — e qualquer ajuste mínimo
   * troca a conclusão escrita.
   *
   * A trava mede o que importa: o padrão tem de estar a uma distância
   * confortável dos dois cortes, e o alerta dele não pode mudar com um empurrão
   * de um ponto percentual. */
  for (const corte of [PJ_MINIMO, 0.7]) {
    ok(Math.abs(ENTRADA_PADRAO.venda_pj - corte) > 0.02,
       `o padrão (${ENTRADA_PADRAO.venda_pj}) não senta no corte de ${corte}`,
       ENTRADA_PADRAO.venda_pj);
  }
  {
    const alertaDe = (v) =>
      estudarAbertura(com({ ...base, venda_pj: v })).alertas
        .find((x) => /receita vai para outras empresas|não pesa na decisão/.test(x)) ?? "";
    const faixa = (s) => s.replace(/\d+%/, "N%");
    ok(faixa(alertaDe(ENTRADA_PADRAO.venda_pj - 0.01)) === faixa(alertaDe(ENTRADA_PADRAO.venda_pj + 0.01)),
       "um ponto para cada lado do padrão não troca o texto do documento");
  }

  /* e o estudo do registro antigo tem de sair igual ao do equivalente novo:
     é o que garante que a conversão não mudou conclusão de documento emitido */
  const legado = estudarAbertura(com({ ...base, vende_para_pj: true, venda_pj: undefined }));
  const novo = estudarAbertura(com({ ...base, venda_pj: 1 }));
  ok(JSON.stringify(legado.alertas) === JSON.stringify(novo.alertas),
     "estudo de registro antigo = estudo com a fração equivalente",
     { legado: legado.alertas.length, novo: novo.alertas.length });
}
{
  const est = estudarAbertura(com({ margem_lucro: 0.03 }));
  ok(est.alertas.some((a) => /Lucro Real/.test(a)), "margem esmagada manda olhar o Lucro Real");
}

/* ───────────────────────── o número não pode ser absurdo ────────────────── */
{
  // trava de sanidade: carga de qualquer regime entre 0% e 60% da receita
  const est = estudarAbertura(com({ receita_mensal: 80000, folha_mensal: 20000 }));
  const todas = est.cenarios.flatMap((c) => c.comparativo.regimes);
  ok(todas.every((r) => r.sobre_receita >= 0 && r.sobre_receita < 0.6),
     "nenhuma carga sai fora da faixa plausível",
     todas.map((r) => [r.regime, Number((r.sobre_receita * 100).toFixed(1))]));
  ok(est.recomendado && todas.filter((r) => !r.impedimento).every((r) => r.total >= 0),
     "e nenhum total é negativo");
}

if (f) { console.log(`\n${f} FALHA(S)`); process.exit(1); }
console.log("\nabertura: tudo passou");
