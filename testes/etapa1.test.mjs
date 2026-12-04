/**
 * TESTE DA ETAPA 1 — "a escolha existe?"
 *
 * O que está em jogo aqui não é cálculo: é o DENOMINADOR da pesquisa. O
 * projeto relata em que fração dos casos a escolha de regime existe, e essa
 * fração só significa algo se todo caso que chegou estiver contado — inclusive
 * os excluídos e os que não puderam ser classificados.
 *
 * Um filtro que descarta apagaria o denominador e com ele a pergunta. Metade
 * destas asserções existe para impedir exatamente isso.
 */
import {
  classificarEtapa1,
  resumirEtapa1,
  EXCLUSOES,
} from "./etapa1.js";
import { ENTRADA_PADRAO, PJ_MINIMO } from "./abertura.js";
import { PARAMETROS_2027 } from "./motor.js";
import { TETOS } from "./comparativo.js";

let f = 0;
const ok = (c, m, e) => {
  if (!c) { f++; console.log("FALHOU:", m, e === undefined ? "" : JSON.stringify(e)); }
  else console.log("ok:", m);
};
const caso = (over = {}) => ({ ...ENTRADA_PADRAO, nome_negocio: "x", setor: "servicos", receita_mensal: 60000, ...over });

/* ═══════════════ 1 · AS CINCO CATEGORIAS SÃO ALCANÇÁVEIS ════════════════
 * Categoria inalcançável é código morto fingindo de desenho: ela aparece no
 * tipo, no CSV e no relatório, e nunca recebe caso nenhum. */
const amostra = [
  ["excluido",          classificarEtapa1(caso(), "filial")],
  ["sem_escolha_legal", classificarEtapa1(caso({ receita_mensal: 500000 }))],
  ["falta_dado",        classificarEtapa1(caso({ venda_pj: .75 }))],
  ["escolha_obvia",     classificarEtapa1(caso({ venda_pj: .1, clientes_credito: 1 }))],
  ["ha_decisao",        classificarEtapa1(caso({ venda_pj: 1, clientes_credito: 1 }))],
];
for (const [esperada, c] of amostra) {
  ok(c.categoria === esperada, `a categoria ${esperada} é alcançável`, c.categoria);
}

/* ═══════════════ 2 · TODO CASO ENTRA NO DENOMINADOR ══════════════════════
 * A trava central. Se algum caminho devolver false aqui, a taxa que a pesquisa
 * relata passa a ser sobre outro conjunto — e continua parecendo a mesma. */
ok(amostra.every(([, c]) => c.no_denominador === true),
   "TODO caminho entra no denominador, inclusive excluído e falta de dado",
   amostra.filter(([, c]) => !c.no_denominador).map(([n]) => n));

/* e a taxa é sobre o denominador, não sobre quem seguiu */
{
  const casos = amostra.map(([, c]) => c);
  const r = resumirEtapa1(casos);
  ok(r.denominador === 5, "o denominador conta todos os casos", r.denominador);
  const seguiram = casos.filter((c) => c.segue).length;
  ok(Math.abs(r.taxa_com_decisao - 1 / 5) < 1e-9,
     "a taxa de 'há decisão' é sobre os 5, não sobre os que seguiram",
     { taxa: r.taxa_com_decisao, seguiram });
  ok(Math.abs(r.taxa_falta_dado - 1 / 5) < 1e-9,
     "...e a de falta de dado também", r.taxa_falta_dado);
  ok(Object.values(r.por_categoria).reduce((a, b) => a + b, 0) === r.denominador,
     "as categorias somam o denominador — nenhum caso se perde no caminho",
     r.por_categoria);
}

/* ═══════════════ 3 · O PISO É DERIVADO, NÃO ARBITRADO ═══════════════════
 * O mock usava 20% de PJ como piso. A M2 estabeleceu o derivado: `rq = b2b ×
 * qual` com `qual ≤ 1`, logo `b2b < rqMin` força `rq < rqMin`. Usar 20% aqui
 * faria a tela dizer que a escolha é óbvia num ponto diferente daquele em que o
 * cálculo a descarta. */
ok(PJ_MINIMO === PARAMETROS_2027.rqMin,
   "o piso da Etapa 1 é o rqMin do motor", { PJ_MINIMO, rqMin: PARAMETROS_2027.rqMin });
{
  const abaixo = classificarEtapa1(caso({ venda_pj: PJ_MINIMO - 0.01, clientes_credito: 1 }));
  const acima = classificarEtapa1(caso({ venda_pj: PJ_MINIMO + 0.01, clientes_credito: 1 }));
  ok(abaixo.criterio === "pj_abaixo_do_piso", "um ponto abaixo do piso: escolha óbvia", abaixo.criterio);
  ok(acima.criterio !== "pj_abaixo_do_piso", "um ponto acima: o motor decide", acima.criterio);
  /* e o texto cita o piso que de fato usou */
  ok(abaixo.motivo.includes(`${Math.round(PJ_MINIMO * 100)}%`),
     "o texto cita o piso derivado, não um número escrito à mão", abaixo.motivo.slice(0, 110));
  ok(!/20%/.test(abaixo.motivo), "...e não os 20% do mock");
}

/* ═══════════════ 4 · A ORDEM DAS PERGUNTAS ══════════════════════════════ */
{
  /* acima do teto vence a falta de dado: acima do teto não há escolha,
     respondida ou não. Inverter faria o caso aparecer como pergunta em aberto
     quando a resposta não muda nada. */
  const c = classificarEtapa1(caso({ receita_mensal: 500000, venda_pj: .75, clientes_credito: 0 }));
  ok(c.categoria === "sem_escolha_legal",
     "acima do teto vence a falta de dado — a resposta não mudaria nada", c.categoria);
  /* e a exclusão vence tudo: não é abertura de negócio, então nem se pergunta */
  const x = classificarEtapa1(caso({ receita_mensal: 500000 }), "grupo");
  ok(x.categoria === "excluido", "a exclusão declarada vence o teto", x.categoria);
}
{
  /**
   * A EXCEÇÃO DA FALTA DE DADO, que é o detalhe que evita pergunta inútil.
   *
   * Com a parcela de PJ já abaixo do piso, a resposta do aproveitamento não
   * muda nada: `rq = b2b × qual ≤ b2b < rqMin` para qualquer `qual`. Então o
   * veredito é legítimo sem ela, e cobrar a resposta ali seria pedir ao
   * contador um número que não altera a conclusão.
   */
  const semQualBaixo = classificarEtapa1(caso({ venda_pj: .1 }));
  ok(semQualBaixo.categoria === "escolha_obvia",
     "PJ abaixo do piso com `qual` em branco NÃO é falta de dado", semQualBaixo.categoria);
  const semQualAlto = classificarEtapa1(caso({ venda_pj: .75 }));
  ok(semQualAlto.categoria === "falta_dado",
     "...mas acima do piso é, porque ali a resposta decidiria", semQualAlto.categoria);
}

/* ═══════════════ 5 · ENCERRAR NÃO É O MESMO QUE NÃO DOCUMENTAR ══════════
 * `escolha_obvia` por S1 do motor SEGUE, ao contrário dos outros
 * encerramentos: ali existe conta a mostrar, e é ela que sustenta o "não"
 * diante do cliente. Encerrar sem o documento deixaria o fundador sem nada
 * para consultar depois. */
{
  const porMotor = classificarEtapa1(caso({ venda_pj: .6, clientes_credito: .3 }));
  ok(porMotor.criterio === "motor_s1", "o caso cai em S1 com a premissa respondida", porMotor.criterio);
  ok(porMotor.segue === true, "...e SEGUE, porque há conta a documentar", porMotor.segue);
  const porPiso = classificarEtapa1(caso({ venda_pj: .1, clientes_credito: 1 }));
  ok(porPiso.segue === false, "abaixo do piso não segue: não há conta a fazer", porPiso.segue);
  ok(classificarEtapa1(caso(), "filial").segue === false, "excluído não segue");
  ok(classificarEtapa1(caso({ receita_mensal: 500000 })).segue === false, "acima do teto não segue");
}

/* ═══════════════ 6 · AS CHAVES DE CRITÉRIO SÃO ESTÁVEIS ═════════════════
 * `criterio` vai para o CSV da pesquisa. O texto do `motivo` pode ser
 * reescrito à vontade; a chave não, senão a série quebra no meio do campo e os
 * casos de antes deixam de ser comparáveis com os de depois. */
{
  const CHAVES = new Set([
    "excluido:filial", "excluido:grupo", "excluido:contratante_unico",
    "acima_do_teto", "sem_aproveitamento_de_credito", "pj_abaixo_do_piso",
    "motor_s1", "motor_s2", "motor_s3", "motor_s4", "motor_s5",
  ]);
  const vistos = new Set();
  for (const pj of [0, .1, .3, .5, .75, .9, 1])
  for (const q of [0, .2, .5, .8, 1])
  for (const rm of [5000, 60000, 500000])
  for (const cc of [0, .15, .45])
  for (const pp of [true, false]) {
    const c = classificarEtapa1(caso({ receita_mensal: rm, venda_pj: pj, clientes_credito: q, compras_credito: cc, poder_preco: pp }));
    vistos.add(c.criterio);
  }
  for (const x of EXCLUSOES) vistos.add(classificarEtapa1(caso(), x.chave).criterio);
  const fora = [...vistos].filter((k) => !CHAVES.has(k));
  ok(fora.length === 0, "nenhum critério fora do conjunto declarado", fora);
  ok(vistos.size >= 6, `a grade exercita ${vistos.size} critérios distintos`, [...vistos].sort());
}

/* as três exclusões da seção 4.2 existem, com rótulo e descrição */
ok(EXCLUSOES.length === 3, "as três exclusões da seção 4.2", EXCLUSOES.length);
ok(EXCLUSOES.every((x) => x.rotulo.length > 8 && x.descricao.length > 40),
   "...cada uma com rótulo e o porquê escrito — é o que o contador lê ao marcar");

/* nenhum motivo sai com número não finito ou placeholder */
{
  const sujos = [];
  for (const pj of [0, .5, 1]) for (const q of [0, 1]) for (const rm of [1000, 60000, 500000]) {
    const c = classificarEtapa1(caso({ receita_mensal: rm, venda_pj: pj, clientes_credito: q }));
    if (/Infinity|NaN|undefined|\[object/.test(c.motivo)) sujos.push(c.motivo.slice(0, 70));
  }
  ok(sujos.length === 0, "nenhum motivo imprime Infinity, NaN ou undefined", sujos);
}

/* o teto citado é o da lei, não um número escrito aqui */
ok(classificarEtapa1(caso({ receita_mensal: 500000 })).motivo
     .includes(Math.round(TETOS.simples).toLocaleString("pt-BR")),
   "o texto cita o teto de TETOS.simples, não uma cópia");

/* ═══════════════ 7 · A ROTA GRAVA A CLASSIFICAÇÃO ═══════════════════════
 *
 * "Classifica e REGISTRA" é o critério de pronto da rodada, e a metade do
 * registro é fácil de perder: a classificação existir como função pura e nunca
 * ser gravada deixaria a suíte verde e a pesquisa sem denominador.
 *
 * A trava lê a rota. Não é teste de integração — é a conferência de que a
 * composição foi feita, no único lugar onde ela pode ser feita sem recursão.
 */
{
  const fs = await import("node:fs");
  const path = await import("node:path");
  const raiz = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..", "..");
  /* a suíte compila para uma pasta temporária, então a raiz do repositório é
     passada por variável quando ela roda por lá */
  const dir = process.env.RAIZ_REPO ?? raiz;
  const rota = path.join(dir, "app/api/abertura/route.ts");
  if (!fs.existsSync(rota)) {
    console.log("AMB: rota não encontrada em", rota, "— trava de gravação não conferida");
  } else {
    const src = fs.readFileSync(rota, "utf8");
    ok(/classificarEtapa1\(/.test(src), "a rota da abertura classifica a Etapa 1");
    ok(/\{\s*\.\.\.estudo,\s*etapa1\s*\}/.test(src),
       "...e grava a classificação JUNTO do resultado, no mesmo JSONB",
       src.match(/const resultado = .*/)?.[0]);
    ok(/corpo\.excluido/.test(src),
       "...e a exclusão vem do CORPO, não é derivada dos números");
  }
}

console.log(f === 0 ? "TODOS OS TESTES PASSARAM" : `${f} FALHAS`);
process.exit(f ? 1 : 0);
