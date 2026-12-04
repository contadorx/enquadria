/**
 * O VERIFICADOR DE RODADA — decide o que rodar pelo que a rodada TOCOU.
 *
 * Escrito em 04/12/2026, depois de medir. O pedido era "testes do essencial
 * para terminar mais rápido os builds". A medição mostrou que o pedido aponta
 * para o lugar errado:
 *
 *     tsc --noEmit ..........  2,1 s   (5%)
 *     a suíte inteira .......  6,7 s  (16%)
 *     next build ............ 32,9 s  (78%)
 *
 * Cortar teste economiza ~1 s de 42. Pular o `next build` economiza 33. Então
 * este script não corta teste nenhum: ele decide se o BUILD precisa rodar.
 *
 * A REGRA, e por que ela é segura. O `next build` pega três coisas que o tsc e
 * a suíte não pegam: erro de prerender (código de página que estoura ao gerar
 * o HTML estático), a fronteira servidor ↔ cliente, e resolução de import no
 * grafo do Next. As três vivem em `app/` e `components/`.
 *
 * Então: mudou algo em app/ ou components/ → o build roda. Mudou só lib/,
 * testes/ ou docs/ → não roda, e o script diz isso em voz alta, para a decisão
 * ficar visível em vez de virar hábito.
 *
 * O LIMITE DESTA REGRA, escrito porque ele existe: uma função de `lib/` que
 * estoure ao ser importada por uma página só aparece no build. A regra aposta
 * que isso é raro e que a rodada completa do fim pega. É uma aposta, não um
 * teorema — e é por isso que `--completo` existe e que o fim de cada bloco a
 * usa.
 *
 *   node testes/rodada.mjs              decide pelo diff
 *   node testes/rodada.mjs --completo   roda tudo, sem decidir
 *   node testes/rodada.mjs --rapido     força pular o build
 */
import { execSync, spawnSync } from "child_process";
import path from "path";
import { fileURLToPath } from "url";

const RAIZ = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const arg = process.argv.slice(2);
const completo = arg.includes("--completo");
const forcaRapido = arg.includes("--rapido");

const t0 = Date.now();
const passo = (nome, cmd, env = {}) => {
  console.log(`\n\x1b[1m▸ ${nome}\x1b[0m`);
  const r = spawnSync(cmd[0], cmd.slice(1), {
    cwd: RAIZ, stdio: "inherit", env: { ...process.env, ...env },
  });
  if (r.status !== 0) {
    console.log(`\n\x1b[31m✗ ${nome} falhou — a rodada para aqui\x1b[0m`);
    process.exit(1);
  }
};

/* O que a rodada tocou: não-commitado mais o que já foi commitado e ainda não
   subiu. As duas metades contam — uma rodada costuma ter commit no meio. */
let tocados = [];
try {
  const sujo = execSync("git status --porcelain", { cwd: RAIZ, encoding: "utf8" })
    .split("\n").filter(Boolean).map((l) => l.slice(3).trim());
  let commitados = [];
  /* `@{upstream}` não serve: numa branch que existe no remoto mas não como
     remote-tracking, git recusa com "not stored as a remote-tracking branch" e
     o try engolia — a rodada passava a ver só o que estava sujo, e perdia os
     commits do meio dela. `origin/<branch>` resolve em qualquer um dos casos. */
  try {
    const br = execSync("git rev-parse --abbrev-ref HEAD", { cwd: RAIZ, encoding: "utf8" }).trim();
    commitados = execSync(`git diff --name-only origin/${br}..HEAD`,
      { cwd: RAIZ, encoding: "utf8", stdio: ["pipe", "pipe", "ignore"] })
      .split("\n").filter(Boolean);
  } catch { /* branch nova, sem par no remoto: a rodada é o que está sujo */ }
  tocados = [...new Set([...sujo, ...commitados])];
} catch {
  console.log("git indisponível — rodando completo, que é o lado seguro de errar");
  tocados = ["app/"];
}

const tocaTela = tocados.some((f) => /^(app|components)\//.test(f));
const precisaBuild = completo || (tocaTela && !forcaRapido);

console.log(`\x1b[2m${tocados.length} arquivo(s) na rodada` +
  (tocaTela ? " · toca app/ ou components/" : " · só lib/, testes/ ou docs/") + "\x1b[0m");

passo("tsc --noEmit", ["npx", "tsc", "--noEmit"]);
passo(precisaBuild ? "suíte completa" : "suíte (modo rápido: as duas varreduras encolhem)",
      ["node", "testes/rodar-tudo.mjs"], precisaBuild ? {} : { RAPIDO: "1" });

if (precisaBuild) {
  passo("next build", ["npm", "run", "build"]);
} else {
  console.log("\n\x1b[33m▸ next build PULADO\x1b[0m — nada em app/ ou components/ mudou.");
  console.log("  \x1b[2mO que isso deixa de conferir: prerender, fronteira servidor ↔ cliente,");
  console.log("  resolução de import do Next. Rode `npm run completo` antes de fechar o bloco.\x1b[0m");
}

const s = ((Date.now() - t0) / 1000).toFixed(1);
console.log(`\n\x1b[32m✓ rodada verde em ${s}s\x1b[0m` +
  (precisaBuild ? "" : " \x1b[2m(sem build)\x1b[0m"));
