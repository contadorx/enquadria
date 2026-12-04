/**
 * TESTE DO TERMO DA ABERTURA.
 *
 * O documento que o fundador ASSINA. As travas aqui não conferem formatação:
 * conferem as três coisas que fazem este papel servir ou não servir depois.
 *
 *  1. QUE ELE SE RECUSE A SAIR quando a premissa decisiva está em branco. Esse
 *     é o pior documento que este produto conseguiria produzir: um termo
 *     assinado afirmando "não compensa" para um negócio em que ninguém
 *     verificou se compensa.
 *
 *  2. QUE OS GATILHOS ESTEJAM EM REAIS e concordem com os do estudo. Duas
 *     frases sobre os mesmos dados é dívida: a trava existe para que elas não
 *     possam divergir em silêncio.
 *
 *  3. QUE NENHUM CAMPO IMPRIMA Infinity, NaN ou undefined. A M3 pagou para
 *     aprender: "folga de -Infinity ponto" num papel assinado.
 */
import {
  CIENCIA_DA_ABERTURA, CIENCIA_NA_ABERTURA, impedimentoDoTermo, termoDaAbertura,
  gatilhoDoTermo, custoDeAdiarNaAbertura,
} from "./termo-abertura.js";
import { CIENCIA_DOS_EFEITOS } from "./termo.js";
import { ENTRADA_PADRAO, estudarAbertura, fraseDaVirada, pontosDeVirada, qualRespondido } from "./abertura.js";
import { PREMISSAS_PADRAO } from "./comparativo.js";
import { moeda } from "./motor.js";
import { PRAZO_LEGAL, MARCOS } from "./janela.js";

let f = 0;
const ok = (c, m, e) => {
  if (!c) { f++; console.log("FALHOU:", m, e === undefined ? "" : JSON.stringify(e)); }
  else console.log("ok:", m);
};
const com = (x) => ({ ...ENTRADA_PADRAO, ...x });
const estudo = (x) => estudarAbertura(com(x), PREMISSAS_PADRAO);

/* ══════════════════ 1. a recusa — o pior documento possível ══════════════ */
{
  const est = estudo({ clientes_credito: 0 });
  const imp = impedimentoDoTermo(est);
  ok(imp !== null, "sem a resposta do 'quantos aproveitam crédito', o termo NÃO sai", imp);
  ok(/aproveitam o cr[ée]dito/i.test(imp ?? ""), "...e o impedimento diz QUAL pergunta falta", imp);

  const t = termoDaAbertura(est, "ABCD2345");
  ok(t.impedimento === imp, "o termo carrega o impedimento");
  ok(t.recomendacao.baseado_em.length === 0,
     "...e não apresenta fundamento nenhum: fundamento sem a premissa é o que engana",
     t.recomendacao.baseado_em);
  /**
   * A TRAVA QUE EU QUASE NÃO ESCREVI, e é a que importa.
   *
   * `pontosDeVirada` devolve [] quando a premissa está em branco — de propósito,
   * ver a nota da M4 lá. Se o termo mapeasse esse [] para frases, não sairia
   * nada e tudo pareceria bem. Mas se alguém "consertar" `pontosDeVirada` para
   * varrer de todo jeito, as três frases de estabilidade voltariam — cada uma
   * verdadeira, as três juntas afirmando que a recomendação é robusta quando ela
   * é indefinida. O `[]` aqui tem de vir do IMPEDIMENTO, não da varredura.
   */
  ok(t.gatilhos.length === 0, "...e nenhum gatilho, porque não há o que vigiar", t.gatilhos);
  ok(pontosDeVirada(com({ clientes_credito: 0 }), PREMISSAS_PADRAO).length === 0,
     "a varredura também devolve vazio — e o termo não depende disso para calar");
}

/* ══════════ 1b. "NENHUM" É RESPOSTA — e era inexprimível (04/12/2026) ════ */
{
  /**
   * O DEFEITO: `clientes_credito = 0` queria dizer duas coisas, "não respondi"
   * e "nenhum dos meus clientes aproveita crédito". A tela oferecia Poucos,
   * Metade, A maior parte e Todos — e o texto de ajuda logo abaixo dizia que
   * cliente do Simples, MEI ou órgão público normalmente NÃO aproveita. Quem
   * tem a carteira toda assim não tinha onde clicar, e o estudo respondia
   * "não recomendei POR FALTA DE DADO" sobre um caso decidido.
   */
  const nenhum = estudo({ venda_pj: 0.8, clientes_credito: 0, qual_respondido: true });
  ok(nenhum.decisao?.sem_resposta_qual === false,
     "'nenhum aproveita' é resposta, não ausência de resposta");
  ok(impedimentoDoTermo(nenhum) === null, "...e o termo SAI", impedimentoDoTermo(nenhum));
  const t = termoDaAbertura(nenhum, "ABCD2345");
  ok(t.recomendacao.decisao === "permanecer", "...recomendando permanecer", t.recomendacao.saida);
  ok(t.recomendacao.baseado_em.some((x) => /n[ãa]o h[áa] receita qualificada/i.test(x)),
     "...com o fundamento certo: não há a quem transferir crédito",
     t.recomendacao.baseado_em);

  /**
   * A TRAVA DO LEGADO, e é a que importa mais.
   *
   * Os estudos emitidos antes desta data têm `clientes_credito: 0` no JSONB com
   * o significado "não respondi", e o documento renderiza daquele número.
   * Redefinir 0 como "nenhum aproveita" faria todo estudo antigo trocar de
   * conclusão ao ser reaberto. É o defeito que a M2 pagou para aprender com
   * `venda_pj`: a evidência gravada não pode mudar de sentido porque o produto
   * melhorou.
   */
  const legado = estudo({ venda_pj: 0.8, clientes_credito: 0 });
  ok(legado.decisao?.sem_resposta_qual === true,
     "estudo LEGADO (0 sem a marca) continua lido como SEM RESPOSTA");
  ok(impedimentoDoTermo(legado) !== null, "...e o termo dele continua bloqueado");

  /* e a regra tem uma fonte só */
  ok(qualRespondido({ clientes_credito: 0.5 }) === true, "qualRespondido: valor > 0 é resposta");
  ok(qualRespondido({ clientes_credito: 0, qual_respondido: true }) === true, "...0 com a marca é resposta");
  ok(qualRespondido({ clientes_credito: 0 }) === false, "...0 sem a marca não é");
  ok(qualRespondido({ clientes_credito: 0, qual_respondido: false }) === false, "...nem com a marca falsa");
}

/* ══════════════════ 2. respondido: o termo sai, com fundamento ═══════════ */
{
  const est = estudo({ receita_mensal: 60000, venda_pj: 0.9, clientes_credito: 0.6, setor: "servicos" });
  ok(impedimentoDoTermo(est) === null, "com a pergunta respondida, não há impedimento",
     impedimentoDoTermo(est));
  const t = termoDaAbertura(est, "ABCD2345", "Padaria do Bairro");
  ok(t.recomendacao.baseado_em.length >= 3, "o fundamento tem os números do estudo",
     t.recomendacao.baseado_em.length);
  ok(t.recomendacao.baseado_em.some((x) => /Anexo \d/.test(x)),
     "...começando pelo anexo e pela fatia que sai do DAS");
  ok(t.titulo === "Padaria do Bairro · ABCD2345", "o título traz nome e caso", t.titulo);
  ok(termoDaAbertura(est, "ABCD2345").titulo === "Caso ABCD2345",
     "...e sem nome o caso basta — seção 4.3, registrar sem nome nem CNPJ");
}

/* ══════════════════ 3. sem repasse NÃO impede, e não imprime infinito ════ */
{
  /* venda_pj = 0 com a pergunta RESPONDIDA: rq = 0, re = cl/0. É conclusão
     legítima — "não há ninguém do outro lado" — e o termo pode afirmá-la. */
  const est = estudo({ venda_pj: 0, clientes_credito: 0.6 });
  ok(est.decisao?.sem_repasse === true, "o caso é de rq = 0 com a pergunta respondida");
  ok(impedimentoDoTermo(est) === null, "...e isso NÃO impede o termo: é resposta, não lacuna");
  const t = termoDaAbertura(est, "ABCD2345");
  const tudo = JSON.stringify(t);
  ok(!/Infinity|NaN|undefined/.test(tudo), "nenhum campo do termo imprime Infinity, NaN ou undefined",
     tudo.slice(0, 200));
  ok(t.recomendacao.baseado_em.some((x) => /n[ãa]o h[áa] receita qualificada/i.test(x)),
     "...e o fundamento diz o que de fato acontece, em vez do símbolo",
     t.recomendacao.baseado_em);
}

/* ══════════════════ 4. as cláusulas vêm por importação, não por cópia ════ */
{
  for (const c of CIENCIA_DOS_EFEITOS) {
    ok(CIENCIA_NA_ABERTURA.includes(c),
       `a cláusula compartilhada continua idêntica: "${c.slice(0, 40)}…"`);
  }
  ok(CIENCIA_NA_ABERTURA.length === CIENCIA_DA_ABERTURA.length + CIENCIA_DOS_EFEITOS.length,
     "a lista é a soma das duas, sem item solto", CIENCIA_NA_ABERTURA.length);
  ok(/PROJE[ÇC][ÃA]O/.test(CIENCIA_NA_ABERTURA[0]),
     "a cláusula de que os números são projeção vem PRIMEIRO — enterrada, é letra miúda",
     CIENCIA_NA_ABERTURA[0].slice(0, 60));
  ok(CIENCIA_NA_ABERTURA.some((c) => /art\. 41, § 5º/.test(c)),
     "o cadeado do ressarcimento está no termo da abertura também");
  ok(CIENCIA_NA_ABERTURA.some((c) => /Negocie o reajuste ANTES de optar/.test(c)),
     "...e a ordem da negociação");
}

/* ══════════════════ 5. o prazo é o DA ABERTURA, não o da carteira ════════ */
{
  const t = termoDaAbertura(estudo({ clientes_credito: 0.6 }), "ABCD2345");
  ok(t.prazo !== PRAZO_LEGAL, "o prazo impresso não é o da janela geral", t.prazo);
  ok(t.prazo.includes("31/10/2026") && t.prazo.includes("31/12/2026"),
     "...é 31/10 a 31/12/2026", t.prazo);
  ok(/in[íi]cio da atividade/i.test(t.prazo),
     "...e diz que o efeito pode valer desde o início da atividade", t.prazo);
  ok(!/30\/09|30 de setembro|30\/11\/2026/.test(JSON.stringify(t)),
     "nenhuma data revogada pela 194/2026 aparece no termo da abertura");
  ok(MARCOS.abertura_ate === "2026-12-31", "e a fonte da data continua sendo lib/janela.ts");
}

/* ══════════════════ 6. adiar na abertura custa o que não volta ═══════════ */
{
  const txt = custoDeAdiarNaAbertura();
  ok(!/adiar para mar[çc]o/i.test(txt.replace(/n[ãa]o [ée] adiar para mar[çc]o/i, "")),
     "o texto nega que adiar seja 'adiar para março'");
  ok(/n[ãa]o se repete|n[ãa]o volta/i.test(txt),
     "...e diz que a condição não se repete — é o que distingue da carteira", txt);
  ok(txt.includes("31/12/2026"), "...com a data da janela da abertura", txt);
}

/* ══════════════════ 7. os gatilhos: em reais, e sem divergir do estudo ═══ */
{
  /**
   * A TRAVA DA SEGUNDA FRASE.
   *
   * `gatilhoDoTermo` existe porque "passa de S1 para S4" não é instrução para
   * quem acabou de abrir uma empresa. O risco é o de sempre: duas frases sobre
   * os mesmos dados, divergindo na primeira correção. Então toda cifra que a
   * frase do TERMO imprime tem de aparecer também na frase do ESTUDO.
   *
   * Compara GRUPOS DE DÍGITOS, não os tokens inteiros: `moeda()` usa o espaço
   * estreito do pt-BR e `fraseDaVirada` usa espaço comum — "R$ 48.000" nas duas,
   * com bytes diferentes no meio. Comparar texto cru daria falha cosmética e
   * esconderia a divergência real, que é de número.
   */
  const digitos = (s) => (s.match(/\d[\d.]*/g) ?? []).filter((x) => x.length > 1);
  let eixosComVirada = 0;
  for (const caso of [
    { receita_mensal: 60000, venda_pj: 0.9, clientes_credito: 0.6, setor: "servicos" },
    { receita_mensal: 20000, venda_pj: 0.5, clientes_credito: 0.4, setor: "comercio" },
    { receita_mensal: 150000, venda_pj: 0.75, clientes_credito: 0.8, setor: "servicos" },
  ]) {
    for (const ex of pontosDeVirada(com(caso), PREMISSAS_PADRAO)) {
      const doTermo = gatilhoDoTermo(ex);
      const doEstudo = fraseDaVirada(ex);
      if (!ex.viradas.length) {
        ok(doTermo === doEstudo,
           `eixo ${ex.eixo} estável: o termo usa a frase do estudo, sem paráfrase`, doTermo);
        continue;
      }
      eixosComVirada++;
      ok(/R\$|% da receita/.test(doTermo), `eixo ${ex.eixo}: o gatilho é em reais (ou em % da receita)`,
         doTermo);
      ok(/deixa de valer|refeita/.test(doTermo),
         `eixo ${ex.eixo}: o gatilho diz o que fazer, não só o que muda`, doTermo);
      ok(!/\bS[1-5]\b/.test(doTermo),
         `eixo ${ex.eixo}: o termo não fala em código de saída — o fundador não sabe o que é S4`,
         doTermo);
      const fora = digitos(doTermo).filter((d) => !digitos(doEstudo).includes(d));
      /**
       * `atual` é do termo e não aparece na frase do estudo: é o único extra
       * admitido, e vem de `ex.atual`, o mesmo campo que a varredura mediu.
       *
       * E O PERDÃO É CALCULADO NO FORMATO IMPRESSO, não no número cru. A
       * primeira versão comparava `Math.round(ex.atual)` → "60000" com o que o
       * termo escreve, "60.000", e acusava divergência onde havia só separador
       * de milhar. Trava que falha por formatação é trava que se desliga.
       */
      const atualFmt = ex.eixo === "venda_pj"
        ? `${Math.round(ex.atual * 100)}% da receita`
        : moeda(Math.round(ex.atual));
      const extras = fora.filter((d) => !digitos(atualFmt).includes(d));
      ok(extras.length === 0,
         `eixo ${ex.eixo}: toda cifra do termo também está na frase do estudo`,
         { doTermo, doEstudo, extras });
    }
  }
  ok(eixosComVirada > 0, "e os três casos produziram ao menos um eixo com virada de verdade",
     eixosComVirada);
}

/* ══════════════════ 8. a varredura de sanidade ══════════════════════════ */
{
  /* nenhum caso, em nenhuma combinação, pode produzir campo impresso quebrado */
  let casos = 0;
  varredura:
  for (const setor of ["servicos", "comercio", "industria", "construcao"]) {
    for (const receita of [1000, 15000, 60000, 300000]) {
      for (const pj of [0, 0.3, 0.75, 1]) {
        for (const cc of [0, 0.25, 0.6, 1]) {
          const t = termoDaAbertura(
            estudo({ setor, receita_mensal: receita, venda_pj: pj, clientes_credito: cc }),
            "ABCD2345"
          );
          casos++;
          const s = JSON.stringify(t);
          if (/Infinity|NaN|undefined|null/.test(s.replace(/"impedimento":null/g, ""))) {
            ok(false, `campo quebrado em ${setor}/${receita}/${pj}/${cc}`, s.slice(0, 220));
            break varredura;
          }
          if (cc === 0 && t.impedimento === null) {
            ok(false, `premissa em branco sem impedimento em ${setor}/${receita}/${pj}`);
            break varredura;
          }
        }
      }
    }
  }
  ok(casos === 256, `varridos ${casos} casos sem campo quebrado e sem termo indevido`, casos);
}

console.log(f === 0 ? "TERMO DA ABERTURA OK" : `${f} FALHA(S)`);
process.exit(f ? 1 : 0);
