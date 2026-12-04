#!/usr/bin/env node
/**
 * EMPACOTA O MOTOR, E REGISTRA O HASH DO QUE EMPACOTOU.
 *
 * ---------------------------------------------------------------------------
 * O QUE A SEÇÃO 5 DO PROJETO PROMETE
 *
 *     "um terceiro recompila a versão, confere o hash e refaz o cálculo"
 *
 * Essa frase só vale se três coisas forem verdade ao mesmo tempo: a compilação
 * ser determinística, o hash estar registrado em algum lugar que viaje com o
 * repositório, e haver como CONFERIR sem confiar em quem publicou. Esta
 * ferramenta é as três.
 *
 * ---------------------------------------------------------------------------
 * POR QUE O HASH, QUANDO JÁ EXISTE `MOTOR_VERSAO`
 *
 * `MOTOR_VERSAO` é uma data escrita à mão, e o comentário dela em `lib/motor.ts`
 * é honesto sobre o que isso custa: "data da mudança que altera RESULTADO, não
 * da última linha editada". Depende de alguém lembrar de incrementar.
 *
 * O hash não depende de ninguém. Ele é derivado dos bytes, e por isso responde
 * a pergunta que a versão não responde: *este* arquivo é aquele? Os dois ficam,
 * porque dizem coisas diferentes — a versão diz o que mudou de propósito, o
 * hash diz se mudou alguma coisa.
 *
 * ---------------------------------------------------------------------------
 * O QUE AMEAÇA A REPRODUTIBILIDADE, item por item
 *
 * 1. A VERSÃO DO esbuild. Saída de bundler muda entre versões, inclusive em
 *    patch. Por isso ela está PINADA em package.json (`"esbuild": "0.28.2"`,
 *    sem ^) e vai gravada no manifesto: um terceiro que rodar com outra versão
 *    recebe hash diferente, e tem de saber que foi por isso e não por mudança
 *    no cálculo.
 *
 * 2. SOURCEMAP. Ele embute caminhos absolutos, que são diferentes em cada
 *    máquina. Desligado.
 *
 * 3. CAMINHO DE ENTRADA. esbuild pode escrever o caminho do arquivo em
 *    comentários e em nomes internos. A entrada é relativa à raiz do
 *    repositório, nunca absoluta.
 *
 * 4. HORA. Nada de data no banner — é o erro mais comum em build "versionado",
 *    e produz hash novo a cada compilação sem uma linha de código ter mudado.
 *
 * ---------------------------------------------------------------------------
 * O MANIFESTO GUARDA OS FONTES, UM POR UM, E ISSO É O PONTO
 *
 * Guardar só o hash do bundle responde "mudou?" e não responde "o quê?". Com o
 * hash de cada arquivo de entrada, quem vê a divergência sabe em qual fonte
 * procurar — e, principalmente, sabe distinguir "o cálculo mudou" de "o
 * bundler mudou". Sem isso, toda divergência exige bisseção manual.
 *
 *   node ferramentas/empacotar-motor.mjs            compila e grava o manifesto
 *   node ferramentas/empacotar-motor.mjs --conferir compila e COMPARA, sem gravar
 */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const RAIZ = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const CONFERIR = process.argv.includes("--conferir");

/** o que entra no bundle. `lib/motor.ts` não importa nada — ver abaixo. */
const ENTRADA = "lib/motor.ts";
const SAIDA = "public/motor/motor.js";
const MANIFESTO = "motor.manifesto.json";

/**
 * A LISTA DE FONTES É DESCOBERTA, não escrita à mão.
 *
 * `lib/motor.ts` hoje tem ZERO imports — é autocontido, e isso não é acidente:
 * é o que permite servi-lo ao navegador sem arrastar metade do app. Mas se um
 * dia alguém acrescentar um import, a lista escrita à mão ficaria incompleta e
 * o manifesto afirmaria cobrir um fonte que não cobre.
 *
 * `esbuild --metafile` devolve exatamente o que ele leu. É a única fonte
 * confiável dessa lista.
 */
function compilar() {
  const esbuild = path.join(RAIZ, "node_modules/.bin/esbuild");
  if (!fs.existsSync(esbuild)) {
    console.error("esbuild não encontrado em node_modules. Rode `npm install`.");
    process.exit(2);
  }
  fs.mkdirSync(path.join(RAIZ, path.dirname(SAIDA)), { recursive: true });
  const meta = path.join(RAIZ, ".motor-meta.json");
  execFileSync(
    esbuild,
    [
      ENTRADA,
      "--bundle",
      "--format=iife",
      "--global-name=EnqMotor",
      "--target=es2020",
      "--minify",
      /* SOURCEMAP NÃO É PASSADO, e isso é o certo: ele é desligado por padrão, e
         `--sourcemap=false` não existe (os valores válidos são linked, inline,
         external e both). Minha primeira versão passava a flag e o esbuild
         recusava — ligar sourcemap aqui embutiria caminho absoluto, que difere
         por máquina e quebraria a reprodutibilidade em silêncio. */
      "--charset=utf8",
      `--outfile=${SAIDA}`,
      `--metafile=${meta}`,
    ],
    { cwd: RAIZ, stdio: ["ignore", "pipe", "inherit"] }
  );
  const m = JSON.parse(fs.readFileSync(meta, "utf8"));
  fs.rmSync(meta, { force: true });
  /* as chaves de `inputs` são os caminhos que o esbuild LEU, relativos à raiz */
  return Object.keys(m.inputs).sort();
}

const sha = (buf) => createHash("sha256").update(buf).digest("hex");

const versaoEsbuild = () =>
  execFileSync(path.join(RAIZ, "node_modules/.bin/esbuild"), ["--version"], {
    encoding: "utf8",
  }).trim();

const fontes = compilar();
const bytes = fs.readFileSync(path.join(RAIZ, SAIDA));
const hashBundle = sha(bytes);

const manifesto = {
  /**
   * `gerado_em` NÃO entra no hash e está aqui só para leitura humana. Se
   * entrasse, o manifesto mudaria a cada compilação e a conferência nunca
   * fecharia — que é o defeito clássico do build "versionado" por data.
   */
  gerado_em: new Date().toISOString(),
  entrada: ENTRADA,
  saida: SAIDA,
  bytes: bytes.length,
  sha256: hashBundle,
  esbuild: versaoEsbuild(),
  /* um por um: é o que diz ONDE procurar quando o hash divergir */
  fontes: Object.fromEntries(
    fontes.map((f) => [f, sha(fs.readFileSync(path.join(RAIZ, f)))])
  ),
};

const alvo = path.join(RAIZ, MANIFESTO);

if (!CONFERIR) {
  fs.writeFileSync(alvo, JSON.stringify(manifesto, null, 2) + "\n");
  console.log(`motor empacotado: ${SAIDA}`);
  console.log(`  ${bytes.length} bytes · sha256 ${hashBundle.slice(0, 16)}…`);
  console.log(`  ${fontes.length} fonte(s) · esbuild ${manifesto.esbuild}`);
  console.log(`manifesto em ${MANIFESTO}`);
  process.exit(0);
}

/* ─────────────────────────────── modo conferência ───────────────────────── */
if (!fs.existsSync(alvo)) {
  console.error(`${MANIFESTO} não existe. Rode sem --conferir para criá-lo.`);
  process.exit(1);
}
const antes = JSON.parse(fs.readFileSync(alvo, "utf8"));
const problemas = [];

if (antes.sha256 !== hashBundle) {
  problemas.push(`o bundle mudou: registrado ${antes.sha256.slice(0, 16)}…, agora ${hashBundle.slice(0, 16)}…`);
}
if (antes.esbuild !== manifesto.esbuild) {
  /**
   * SEPARA AS DUAS CAUSAS. Divergência por versão de bundler e divergência por
   * mudança de cálculo têm a mesma aparência — um hash diferente — e
   * consequências opostas. Sem esta linha, trocar de esbuild pareceria alterar
   * o motor, e alterar o motor pareceria trocar de esbuild.
   */
  problemas.push(
    `o esbuild mudou: registrado ${antes.esbuild}, agora ${manifesto.esbuild}. ` +
      "Saída de bundler muda entre versões; isto por si só explica um hash diferente."
  );
}
const fontesAntes = antes.fontes ?? {};
for (const [f, h] of Object.entries(manifesto.fontes)) {
  if (!(f in fontesAntes)) problemas.push(`fonte NOVA no bundle: ${f}`);
  else if (fontesAntes[f] !== h) problemas.push(`fonte mudou: ${f}`);
}
for (const f of Object.keys(fontesAntes)) {
  if (!(f in manifesto.fontes)) problemas.push(`fonte SAIU do bundle: ${f}`);
}

if (problemas.length) {
  console.error("O MOTOR SERVIDO NÃO É O REGISTRADO:\n");
  for (const p of problemas) console.error("  · " + p);
  console.error(
    "\nSe a mudança é intencional, rode `node ferramentas/empacotar-motor.mjs` e " +
      "registre no commit o que mudou no cálculo."
  );
  process.exit(1);
}
console.log(`motor REPRODUZIDO: sha256 ${hashBundle.slice(0, 16)}… · ${bytes.length} bytes · ${fontes.length} fonte(s)`);
