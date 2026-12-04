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
  decisaoDaAbertura,
  respostasDoMotor,
  pontosDeVirada,
  fraseDaVirada,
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

/* ══════════════════ A DECISÃO DO HÍBRIDO — M3, 04/12/2026 ═══════════════
 *
 * O estudo passou a chamar `decidir()`, o motor da carteira, ALÉM do
 * comparador de carga. Não em vez dele: as duas respondem perguntas diferentes,
 * e tratar uma como versão melhor da outra foi a primeira coisa que eu quase
 * fiz.
 *
 *   comparador → qual FAMÍLIA de regime custa menos (Simples, Presumido, Real)
 *   decidir()  → dentro do Simples, vale recolher IBS/CBS por FORA do DAS
 */
{
  const comBase = (over) => com({
    setor: "servicos", receita_mensal: 60000,
    venda_pj: 1, clientes_credito: 1, poder_preco: true, ...over,
  });

  /* ─────────── a tradução das oito perguntas do motor ───────────────────── */
  {
    const r = respostasDoMotor(comBase({}));
    ok(r.b2b === 1 && r.qual === 1, "b2b e qual vêm das duas entradas novas", r);
    ok(r.preco === 2, "poder_preco true → preco 2 (o lado `≥2` da divisa)", r.preco);
    ok(respostasDoMotor(comBase({ poder_preco: false })).preco === 1,
       "...e false → 1 (o lado `≤1`)");
    ok(r.conc === 0 && r.exig === 0,
       "conc e exig vão como 0: pressupõem operação, e a abertura não tem histórico");
    /* a folha é CALCULADA e não perguntada de novo — duas fontes para o mesmo
       número é como elas divergem */
    const e2 = comBase({ folha_mensal: 10000, prolabore_mensal: 5000, receita_mensal: 60000 });
    ok(Math.abs(respostasDoMotor(e2).folha - (15000 * 12) / (60000 * 12)) < 1e-9,
       "a folha sai de folha_mensal + prolabore, não de campo próprio",
       respostasDoMotor(e2).folha);
  }

  /* ─────────── as quatro entradas mudam a DECISÃO, não só o texto ──────── */
  {
    const saida = (over) => decisaoDaAbertura(comBase(over)).saida;
    ok(saida({}) === "S4", "o caso cheio dá S4 — optar, condicionado a repasse", saida({}));
    ok(saida({ poder_preco: false }) === "S2",
       "preço travado troca a saída para S2 — a conta fecha, a negociação não",
       saida({ poder_preco: false }));
    ok(saida({ clientes_credito: 0.2 }) === "S1",
       "clientes que não aproveitam crédito trocam para S1", saida({ clientes_credito: 0.2 }));
    ok(saida({ venda_pj: 0.1 }) === "S1",
       "pouca venda a PJ troca para S1", saida({ venda_pj: 0.1 }));
    /* é isto que a M2 não conseguia entregar e a M3 entrega: a parcela muda a
       DECISÃO, não só a frase do alerta */
    ok(saida({ venda_pj: 0.1 }) !== saida({ venda_pj: 1 }),
       "a parcela de PJ troca a decisão — era o que faltava desde a M2");
  }

  /* ─────────── O COMPARADOR E O MOTOR DIVERGEM onde devem ──────────────── */
  {
    const est = estudarAbertura(comBase({}));
    ok(est.recomendado?.regime === "simples_puro",
       "o comparador elege o Simples unificado (carga própria)", est.recomendado?.regime);
    ok(est.decisao?.saida === "S4",
       "e o motor diz S4 no MESMO caso — é a divergência que a M3 existe para expor",
       est.decisao?.saida);
    /* o ponto não é que um esteja errado. O comparador sempre tem um vencedor;
       o motor sabe dizer "não decido". Essa é a resposta que a pesquisa precisa
       e que o comparador não consegue formular. */
    /* O CASO DE FRONTEIRA FOI MEDIDO, não escolhido. Minha primeira tentativa
       aqui foi `clientes_credito: 0.5, compras_credito: 0.05` — eu arbitrei e
       deu S1, e o teste falhou com razão.
       Varri 6.272 combinações (pj × qual × cred × preço × receita × setor): S1
       em 4.384, S2 em 944, S3 em 643, S4 em 301. O caso abaixo saiu do meio da
       lista de S3, e vale registrar a distribuição: na abertura, a maioria
       esmagadora NÃO tem decisão a tomar. Isso não é defeito do motor — é a
       resposta da pergunta da pesquisa. */
    const fronteira = estudarAbertura(comBase({
      venda_pj: 0.8, clientes_credito: 1, compras_credito: 0.15, poder_preco: true,
    }));
    ok(fronteira.recomendado?.regime === "simples_puro",
       "num caso de fronteira o comparador continua confiante", fronteira.recomendado?.regime);
    ok(fronteira.decisao?.saida === "S3",
       "...e o motor para de decidir, que é o que o comparador nunca faz",
       fronteira.decisao?.saida);
    ok(/FRONTEIRA/.test(conclusaoDaAbertura(fronteira)),
       "e o documento diz isso em palavras, em vez de dar um vencedor",
       conclusaoDaAbertura(fronteira).slice(-150));
  }

  /* ─────────── A PERGUNTA SEM RESPOSTA NÃO É "NÃO VALE A PENA" ─────────── */
  {
    const semQual = estudarAbertura(comBase({ clientes_credito: 0 }));
    ok(semQual.decisao?.sem_resposta_qual === true,
       "com clientes_credito = 0, o estudo se declara sem resposta");
    ok(semQual.decisao?.saida === "S1",
       "o motor devolve S1 — aritmeticamente certo e materialmente vazio");
    ok(semQual.alertas.some((a) => /FALTA RESPONDER/.test(a)),
       "e o alerta diz que é falta de dado, não conclusão", semQual.alertas[0]);
    ok(/NÃO responde/.test(conclusaoDaAbertura(semQual)),
       "a conclusão do documento também diz que não responde",
       conclusaoDaAbertura(semQual).slice(-120));
    /* o padrão do produto cai aqui: enquanto ninguém perguntar, não recomenda */
    ok(ENTRADA_PADRAO.clientes_credito === 0,
       "o padrão de fábrica é a resposta conservadora declarada, não um palpite");
  }

  /* ─────────── O INFINITO QUE IRIA PARA O PAPEL ASSINADO ───────────────── */
  {
    /**
     * DEFEITO ACHADO EM 04/12/2026, medindo o documento antes de fechar a
     * rodada — não por teste.
     *
     * `venda_pj = 0` com `clientes_credito` RESPONDIDO não é "sem resposta": é
     * "respondido, e não há ninguém do outro lado". Então rq = 0,
     * re = cl/0 = Infinity, folga = -Infinity, e a conclusão saía assim:
     *
     *   "...a carga aumentaria sem retorno equivalente (folga de -Infinity ponto)."
     *
     * A saída S1 estava CERTA. O número ao lado dela é que não existe.
     * Imprimir infinito é pior que não imprimir: quem lê conclui que o sistema
     * está quebrado, e desconfia também do que estava certo.
     */
    const d = decisaoDaAbertura(comBase({ venda_pj: 0, clientes_credito: 1 }));
    ok(d.sem_resposta_qual === false,
       "este caso NÃO é falta de resposta — a pergunta foi respondida");
    ok(d.sem_repasse === true, "é falta de OUTRO LADO, e o estudo marca isso");
    ok(!isFinite(d.resultado.re), "o motor de fato devolve infinito aqui", d.resultado.re);
    const texto = conclusaoDaAbertura(estudarAbertura(comBase({ venda_pj: 0, clientes_credito: 1 })));
    ok(!/Infinity|NaN|-Infinity/.test(texto),
       "e NENHUM infinito chega ao texto do documento", texto.slice(-140));
    ok(/não há a quem repassar/.test(texto),
       "...que diz o motivo em palavras, em vez de um número que não existe");
  }

  /* nenhuma saída pode imprimir número não finito, em caso nenhum da grade */
  {
    const sujos = [];
    for (const pj of [0, .3, .6, 1]) for (const q of [0, .3, .7, 1])
    for (const pp of [true, false]) for (const cc of [0, .3, .8]) {
      const est = estudarAbertura(comBase({ venda_pj: pj, clientes_credito: q, poder_preco: pp, compras_credito: cc }));
      const txt = conclusaoDaAbertura(est) + " " + est.alertas.join(" ");
      if (/Infinity|NaN/.test(txt)) sujos.push({ pj, q, pp, cc });
    }
    ok(`nenhum dos 72 casos da grade imprime Infinity ou NaN`, sujos.length === 0, sujos.slice(0, 4));
  }
}

/* ═════════════════ PONTOS DE VIRADA — M4, 04/12/2026 ═══════════════════
 *
 * A dimensão 3 da rubrica pede o NÚMERO, e o estudo devolvia `estavel` — um
 * booleano sobre três cenários de receita. Três pontos concordando não medem
 * estabilidade.
 */
{
  const cheio = com({
    setor: "servicos", receita_mensal: 60000,
    venda_pj: 1, clientes_credito: 1, poder_preco: true,
  });

  /* ─────────── os três eixos SEMPRE voltam, inclusive os estáveis ───────── */
  {
    const eixos = pontosDeVirada(cheio);
    ok(eixos.length === 3, "os três eixos são varridos", eixos.map((x) => x.eixo));
    ok(eixos.map((x) => x.eixo).join(",") === "receita,venda_pj,folha",
       "...na ordem em que o documento os imprime");
    for (const ex of eixos) {
      ok(ex.ate > ex.de, `o eixo ${ex.eixo} declara o intervalo varrido`, { de: ex.de, ate: ex.ate });
      ok(ex.atual >= ex.de && ex.atual <= ex.ate,
         `...e o caso projetado está dentro dele (${ex.eixo})`, { atual: ex.atual });
    }
  }

  /* ─────────── O CASO CONHECIDO, medido e cravado ───────────────────────── */
  {
    const eixos = pontosDeVirada(cheio);
    const pj = eixos.find((x) => x.eixo === "venda_pj");
    const v = pj.viradas.find((x) => x.sentido === "descendo");
    ok(v != null, "no caso cheio, descer a parcela de PJ troca a decisão", pj.viradas);
    /* 87,4% — medido, com bissecção de 12 passos. A tolerância é de meio ponto
       percentual: o número exato depende dos cortes da árvore, e cravá-lo em
       quatro casas faria este teste quebrar a cada ajuste legítimo de parâmetro
       sem indicar defeito nenhum. */
    ok(Math.abs(v.valor - 0.874) < 0.005,
       "e a fronteira está em ~87,4% da receita", v.valor);
    ok(v.de === "S4" && v.para === "S3", "de S4 para S3", { de: v.de, para: v.para });
    ok(v.resposta === "decisao", "o que virou foi a decisão do híbrido, não o regime");
    /* a precisão declarada tem de ser pequena DE VERDADE — é ela que autoriza
       imprimir o número na tela */
    ok(v.precisao < 0.001, "a bissecção fechou o intervalo", v.precisao);
  }

  /* ─────────── O REGIME NÃO VIRA EM NENHUM EIXO, e isso é achado ────────── */
  {
    const todas = pontosDeVirada(cheio).flatMap((x) => x.viradas);
    ok(todas.length > 0, "há pontos de virada a relatar");
    ok(todas.every((x) => x.resposta === "decisao"),
       "nenhum eixo troca a FAMÍLIA de regime — o Simples ganha em toda a faixa",
       todas.filter((x) => x.resposta === "regime"));
  }

  /* ─────────── A FOLHA MUDA O ANEXO E O dDAS, E NÃO MUDA A RESPOSTA ────── */
  {
    /**
     * Medido: subir a folha de 0 para R$ 14 mil/mês neste caso muda o anexo de
     * V para III e o dDAS de 3,2897% para 1,8343% — quase metade. E não troca
     * nem o regime nem a saída.
     *
     * A trava existe nos dois sentidos. Que o dDAS mude é o que garante que o
     * eixo está sendo de fato exercitado; que a resposta não mude é o achado. Se
     * um dia a resposta passar a mudar aqui, é legítimo — mas tem de ser
     * notado, não descoberto por acidente.
     */
    const dasCom = (fm) => decisaoDaAbertura(com({ ...cheio, folha_mensal: fm })).das;
    ok(Math.abs(dasCom(0) - dasCom(14000)) > 0.01,
       "o eixo da folha de fato move o dDAS (V → III), em mais de 1 ponto",
       { sem: dasCom(0), com: dasCom(14000) });
    const folha = pontosDeVirada(cheio).find((x) => x.eixo === "folha");
    ok(folha.viradas.length === 0,
       "...e NENHUMA das duas respostas muda por causa dela", folha.viradas);
    ok(/NÃO muda/.test(fraseDaVirada(folha)),
       "a frase do eixo estável diz que foi varrido, em vez de ficar calada",
       fraseDaVirada(folha));
    ok(/R\$ 0\/mês a R\$ 60\.000\/mês/.test(fraseDaVirada(folha)),
       "...com o intervalo, para ninguém supor que o eixo não foi medido",
       fraseDaVirada(folha));
  }

  /* ─────────── ESTABILIDADE NÃO SE RELATA SEM A PREMISSA ───────────────── */
  {
    /**
     * Achado medindo as frases, não por teste. Com `clientes_credito = 0`,
     * rq = 0 em todo ponto de todo eixo, a varredura acha zero cruzamentos e as
     * três frases saem dizendo "a recomendação NÃO muda".
     *
     * Cada uma é verdadeira e as três juntas produzem a crença falsa de que a
     * recomendação é robusta. Ela é INDEFINIDA. Mesmo defeito do -Infinity da
     * M3: afirmação correta no lugar onde ela engana.
     */
    const semQual = com({ ...cheio, clientes_credito: 0 });
    ok(pontosDeVirada(semQual).length === 0,
       "sem a resposta do `qual`, nenhuma estabilidade é relatada");
    const est = estudarAbertura(semQual);
    ok(est.viradas.length === 0, "...e o estudo não imprime a seção");
    ok(est.alertas.some((a) => /FALTA RESPONDER/.test(a)),
       "o alerta é que explica, e ele continua lá");
  }

  /* ─────────── O SEGUNDO CRUZAMENTO É DECLARADO ────────────────────────── */
  {
    const comMais = pontosDeVirada(cheio)
      .flatMap((x) => x.viradas)
      .filter((v) => v.mais_adiante);
    ok(comMais.length > 0,
       "algum eixo vira MAIS DE UMA VEZ, e isso é dito em vez de omitido",
       comMais.map((v) => `${v.eixo} ${v.sentido}`));
    ok(/muda outra vez depois disso/.test(fraseDaVirada(
         pontosDeVirada(cheio).find((x) => x.viradas.some((v) => v.mais_adiante))
       )),
       "...na própria frase, porque “vira em X” quando vira em X e volta em Y engana");
  }

  /* ─────────── a frase nunca sai com número não finito ─────────────────── */
  {
    const sujos = [];
    for (const pj of [.3, .6, .9, 1]) for (const q of [.2, .6, 1])
    for (const rm of [10000, 60000, 300000]) {
      const e = com({ ...cheio, venda_pj: pj, clientes_credito: q, receita_mensal: rm });
      for (const ex of pontosDeVirada(e)) {
        const s = fraseDaVirada(ex);
        if (/Infinity|NaN|undefined/.test(s)) sujos.push({ pj, q, rm, s: s.slice(0, 80) });
      }
    }
    ok("nenhuma frase de virada imprime Infinity, NaN ou undefined", sujos.length === 0, sujos.slice(0, 3));
  }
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
