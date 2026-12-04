/**
 * TESTE DO CÓDIGO DE CASO — a chave que identifica sem identificar.
 *
 * A seção 4.3 do projeto manda registrar "sem nome nem CNPJ", e a 4.5 diz que
 * nenhum dado que identifique a empresa sai do escritório. O código é o que
 * torna isso possível: com ele, o CSV da pesquisa liga papel e registro sem
 * carregar nada de quem é.
 *
 * Metade destas asserções protege a de-identificação. A outra metade protege o
 * contador que vai digitar o código lido ao telefone.
 */
import {
  novoCodigoDeCaso,
  codigoValido,
  normalizarCodigo,
  rotuloDoCaso,
  nomeOuCaso,
  FORMATO_CODIGO,
} from "./caso.js";
import { randomBytes } from "node:crypto";

let f = 0;
const ok = (c, m, e) => {
  if (!c) { f++; console.log("FALHOU:", m, e === undefined ? "" : JSON.stringify(e)); }
  else console.log("ok:", m);
};

/* ═══════════════ 1 · O FORMATO ══════════════════════════════════════════ */
{
  const c = novoCodigoDeCaso(randomBytes(8));
  ok(codigoValido(c), "o código gerado passa na própria validação", c);
  ok(c.length === 9 && c[4] === "-", "oito caracteres em dois grupos de quatro", c);
  /**
   * OS QUATRO AMBÍGUOS NUNCA APARECEM, e isso não é estética: o código é lido
   * em voz alta no telefone e digitado por quem recebeu um e-mail. "I" e "1"
   * são o mesmo traço em metade das fontes, e "O" e "0" na outra metade.
   */
  const mil = Array.from({ length: 1000 }, () => novoCodigoDeCaso(randomBytes(8))).join("");
  ok(!/[IO01]/.test(mil), "em mil códigos, nenhum I, O, 0 ou 1");
}

/* ═══════════════ 2 · NADA CODIFICADO DENTRO ═════════════════════════════
 *
 * A trava da de-identificação. A tentação de pôr um prefixo por escritório, ou
 * a data, ou um sequencial, é forte — ajudaria a depurar. E é exatamente o que
 * transformaria o código em dado indireto: com prefixo, quem vê dois códigos
 * sabe se são do mesmo escritório, e a de-identificação do CSV deixa de valer.
 *
 * A prova é estatística: mil códigos gerados na mesma sessão não podem
 * compartilhar prefixo, nem crescer, nem repetir.
 */
{
  const mil = Array.from({ length: 1000 }, () => novoCodigoDeCaso(randomBytes(8)));
  ok(new Set(mil).size === 1000, "mil códigos, mil valores distintos", 1000 - new Set(mil).size);
  const prefixos = new Set(mil.map((c) => c.slice(0, 2)));
  ok(prefixos.size > 100,
     "os dois primeiros caracteres variam — não há prefixo de escritório nem de data",
     prefixos.size);
  /* e não cresce: sequencial disfarçado apareceria como ordenação */
  const ordenados = [...mil].sort();
  ok(ordenados.join() !== mil.join(),
     "a sequência gerada NÃO sai ordenada — não é um contador disfarçado");
}

/* ═══════════════ 3 · A GERAÇÃO EXIGE BYTES SUFICIENTES ══════════════════
 * Chamar com menos bytes produziria `undefined % 32 = NaN` e o índice NaN no
 * alfabeto devolve undefined — o código sairia com "undefined" no meio, e iria
 * para o banco. Melhor estourar. */
{
  let estourou = false;
  try { novoCodigoDeCaso(new Uint8Array(4)); } catch { estourou = true; }
  ok(estourou, "com menos de 8 bytes, estoura em vez de gerar código quebrado");
}

/* ═══════════════ 4 · O QUE A PESSOA DIGITA ══════════════════════════════ */
ok(normalizarCodigo("k7m4p2qx") === "K7M4-P2QX", "minúscula e sem hífen são consertados");
ok(normalizarCodigo(" K7M4 - P2QX ") === "K7M4-P2QX", "espaço e hífen solto também");
ok(normalizarCodigo("K7M4-P2QX") === "K7M4-P2QX", "o código correto passa igual");
/**
 * E OS AMBÍGUOS SÃO RECUSADOS, não adivinhados.
 *
 * A primeira versão desta função tentava traduzir I↔1 e O↔0, com um comentário
 * afirmando que "um O digitado só pode ter sido um 0 mal lido". FALSO: o
 * alfabeto não tem NENHUM dos quatro — é por isso que eles foram excluídos. A
 * cadeia de substituições era identidade disfarçada de conserto.
 *
 * Adivinhar devolveria o código de OUTRO caso, que é o pior resultado
 * possível: o contador abriria um registro que não é o dele sem ter como
 * perceber.
 */
for (const s of ["K7M4-P2QI", "K7M4-P2Q0", "K7M4-P2QO", "K7M41P2Q"]) {
  ok(normalizarCodigo(s) === null, `"${s}" é recusado em vez de adivinhado`, normalizarCodigo(s));
}
ok(normalizarCodigo("K7M4-P2Q") === null, "comprimento errado é recusado");
ok(normalizarCodigo("") === null, "vazio é recusado");
ok(!codigoValido(undefined) && !codigoValido(42) && !codigoValido(null),
   "codigoValido não aceita o que não é string");
ok(FORMATO_CODIGO.test("ABCD-2345") && !FORMATO_CODIGO.test("abcd-2345"),
   "o formato exige maiúscula — a normalização é que conserta, não a validação");

/* ═══════════════ 5 · O RÓTULO, QUE VAI NA CAPA ══════════════════════════
 *
 * O nome é opcional. Quando existe vem primeiro, porque é o que o fundador
 * reconhece; o código vem sempre, porque é a chave que liga o papel ao
 * registro. Sem nome, o código É o título — e isso tem de ficar legível, não
 * parecer erro: uma capa que diz "—" faz o fundador achar que a emissão falhou.
 */
ok(rotuloDoCaso("K7M4-P2QX", "Padaria do Zé") === "Padaria do Zé · K7M4-P2QX",
   "com nome: nome primeiro, código junto");
ok(rotuloDoCaso("K7M4-P2QX", "") === "Caso K7M4-P2QX", "sem nome: o código é o título");
ok(rotuloDoCaso("K7M4-P2QX", "   ") === "Caso K7M4-P2QX", "só espaço conta como sem nome");
ok(rotuloDoCaso("K7M4-P2QX", null) === "Caso K7M4-P2QX", "null também");
ok(rotuloDoCaso("K7M4-P2QX").includes("K7M4-P2QX"), "o código aparece em todos os casos");
ok(nomeOuCaso("K7M4-P2QX", "Padaria") === "Padaria" &&
   nomeOuCaso("K7M4-P2QX", null) === "Caso K7M4-P2QX",
   "nomeOuCaso devolve o nome quando há, e o caso quando não há");
/* nunca sai vazio, undefined nem "null" impresso */
for (const n of ["", "  ", null, undefined]) {
  const r = rotuloDoCaso("K7M4-P2QX", n);
  ok(r.length > 10 && !/undefined|null|^\s*$/.test(r), `rótulo legível com nome ${JSON.stringify(n)}`, r);
}

console.log(f === 0 ? "TODOS OS TESTES PASSARAM" : `${f} FALHAS`);
process.exit(f ? 1 : 0);
