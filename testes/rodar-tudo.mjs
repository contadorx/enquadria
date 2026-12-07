/**
 * RODAR TUDO — um comando só, e o que sobra é o que precisa de tela.
 *
 *     node testes/rodar-tudo.mjs
 *
 * O que este arquivo faz e o que ele NÃO faz, sem meio-termo:
 *
 * FAZ (roda de verdade, aqui, sem banco e sem ninguém olhando):
 *   1. as três suítes de função pura — cockpit, motor, coleta;
 *   2. o CSV da massa passado pelo parser DE VERDADE do app, com as contagens
 *      de importadas/duplicadas/descartadas conferidas contra o esperado;
 *   3. triar() sobre as 45 empresas que entram, comparado com a distribuição
 *      de faixas registrada;
 *   4. decidir() nos 15 cenários e dDASsegregado()+decidir() nos 10 de
 *      segregação, contra os valores registrados;
 *   5. a memória de cálculo do laudo de uma análise SEGREGADA — o passo por
 *      anexo e a soma;
 *   6. no navegador: o curso estático (gate, progresso, certificado, tamanho
 *      do medalhão com e sem CSS, carimbo dos assets) e o formulário da coleta
 *      (validação, percentuais, corpo enviado).
 *
 * NÃO FAZ, e por isso continua na sua lista:
 *   · qualquer coisa que precise do Supabase — importar de fato, RLS, emitir
 *     laudo e termo, assinar, gravar coleta, cota de plano;
 *   · o comportamento real do .htaccess, que depende do Apache do HostGator;
 *   · salvar o certificado no perfil do LinkedIn;
 *   · julgamento de olho: se está bonito, se está claro, se cabe na tela.
 *
 * OS VALORES ESPERADOS SÃO GOLDEN, não recalculados na hora. Se eu recalculasse
 * com a mesma função que estou testando, o teste passaria sempre — inclusive
 * depois de alguém quebrar a função. Estes números vieram de uma execução
 * conferida e agora servem de trava: mudou, o teste acusa e alguém decide se a
 * mudança era para acontecer.
 */

import { execSync, spawnSync } from "child_process";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const RAIZ = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const TMP = path.join(RAIZ, ".tmp-rodar");
const CSV = process.env.MASSA_CSV || "/root/work/Enquadria_Massa_Empresas_Teste.csv";

/**
 * MODO RÁPIDO — `RAPIDO=1 node testes/rodar-tudo.mjs`.
 *
 * Decidido em 04/12/2026, DEPOIS de medir, porque a intuição estava errada: a
 * suíte inteira custa 6,7 s de uma rodada de 42 s. O que custa é o
 * `next build`, com 33 s. Cortar teste para "terminar mais rápido" seria
 * economizar no lugar errado — e perder cobertura de graça.
 *
 * Então o modo rápido NÃO desliga seção nenhuma. Ele só encolhe as duas
 * varreduras que varrem grade grande (4b e 4c), que juntas são ~1 s. O ganho é
 * pequeno de propósito; quem dá o ganho de verdade é `npm run rapido`, que
 * pula o build.
 *
 * E ele encolhe mantendo a DIMENSÃO QUE IMPORTA. A grade reduzida continua
 * variando `das` — era o congelamento do `das` que produziu a medição falsa de
 * 03/12/2026 (ver seção 4b). Encolher pela dimensão errada recriaria
 * exatamente o defeito que a trava existe para pegar, e a suíte passaria.
 *
 * Conferido por sabotagem no modo rápido, não só no completo.
 */
const RAPIDO = process.env.RAPIDO === "1";
const amostra = (arr, n) => (RAPIDO ? arr.filter((_, i) => i % Math.ceil(arr.length / n) === 0) : arr);

let falhas = 0;
let passou = 0;
let pendentes = 0;
const linhas = [];
const pendenciasAmbiente = [];

/**
 * AMBIENTE — recurso que não está NESTA máquina, e não é defeito de código.
 *
 * Criado em 04/12/2026. Antes, a massa de CSV (`/root/work/...`) e o diretório
 * do site estático contavam como FALHA, e a suíte saía com código 1 em
 * qualquer container que não os tivesse. O efeito prático era o pior possível:
 * a saída vermelha passou a ser o normal, e o normal não se lê. Falha que
 * sempre aparece deixa de ser sinal.
 *
 * A REGRA, estreita de propósito: `ambiente()` só vale para recurso FORA do
 * repositório, cuja ausência não diz nada sobre o código. Não serve para
 * silenciar asserção que quebrou. Quando o recurso existe, as asserções de
 * verdade rodam, e rodam estritas.
 *
 * E ele não emudece: cada pendência sai na tela e no relatório, com o caminho
 * que falta, para a lista ser curta e conferível em vez de crescer calada.
 */
function ambiente(nome, oQueFalta) {
  pendentes++;
  pendenciasAmbiente.push(`${nome} — falta: ${oQueFalta}`);
  linhas.push(`AMB   ${nome} → ${oQueFalta}`);
  console.log("\\x1b[33mAMB  \\x1b[0m", nome, "→", oQueFalta);
}

function ok(nome, condicao, detalhe) {
  if (condicao) {
    passou++;
    linhas.push(`ok    ${nome}`);
    console.log("ok   ", nome);
  } else {
    falhas++;
    const d = detalhe === undefined ? "" : ` → ${JSON.stringify(detalhe)}`;
    linhas.push(`FALHA ${nome}${d}`);
    console.log("FALHA", nome + d);
  }
}
let _secAtual = null, _secT0 = 0;
const tempos = [];
/**
 * TIRA OS COMENTÁRIOS DE UM FONTE, DE VERDADE.
 *
 * NASCEU DE TRÊS TROPEÇOS NA MESMA SEMANA, todos meus. Varreduras de
 * código-fonte que acusam o comentário que explica a remoção:
 *
 *   · a trava das datas do site (04/12), que perdoava data errada porque a
 *     norma era citada 180 caracteres adiante;
 *   · a trava do paywall (04/12), que não via as strings de HTML;
 *   · a trava da escala de preço (04/12), que acusou o meu próprio comentário
 *     listando os quatro rótulos antigos.
 *
 * As duas primeiras tentativas usaram `filter` por PREFIXO de linha — e isso
 * falha exatamente no caso comum: comentário de bloco com várias linhas, em que
 * só a primeira começa com o marcador. A linha "travados" (1) e "não, o mercado
 * define" (0)" não começa com nada.
 *
 * Aqui os blocos saem inteiros. Não é um parser — string contendo `/*` dentro
 * de código quebraria —, e por isso o uso é um só: procurar texto em fonte que
 * eu mesmo escrevi. Para qualquer coisa além disso, um parser de verdade.
 *
 * A NUMERAÇÃO DE LINHA É PRESERVADA, e isso foi o quarto tropeço do mesmo dia.
 * A primeira versão trocava cada bloco por UM espaço, colapsando um comentário
 * de doze linhas numa. A trava do paywall varre por linha e reporta o número;
 * com o colapso, ela acusou a sabotagem certa no ARQUIVO certo e na linha 40
 * em vez da 58. Trava que mente o lugar manda a pessoa procurar defeito onde
 * não há — e eu só vi porque fui conferir a sabotagem depois de mexer.
 *
 * Cada bloco é substituído pelos seus próprios `\n`, então a linha N de dentro
 * continua sendo a linha N de fora.
 */
function semComentarios(fonte) {
  const vazio = (m) => m.replace(/[^\n]/g, " ");
  return fonte
    .replace(/\{\s*\/\*[\s\S]*?\*\/\s*\}/g, vazio)  // {/* JSX */}
    .replace(/\/\*[\s\S]*?\*\//g, vazio)            // /* bloco */
    .replace(/^(\s*)\/\/.*$/gm, "$1");               // // linha
}

function secao(t) {
  if (_secAtual) tempos.push([_secAtual, Date.now() - _secT0]);
  _secAtual = t; _secT0 = Date.now();
  linhas.push("", `── ${t} ${"─".repeat(Math.max(0, 60 - t.length))}`);
  console.log(`\n── ${t} ${"─".repeat(Math.max(0, 60 - t.length))}`);
}
/**
 * O RELATÓRIO MENTIU POR QUATRO DIAGNÓSTICOS — trava de 04/12/2026.
 *
 * `testes/ultimo-relatorio.txt` só é escrito em `fim()`. Quando a suíte
 * ESTOURA — exceção não tratada, não asserção falha —, `fim()` nunca roda e o
 * arquivo fica com o resultado da execução ANTERIOR. Um relatório velho é
 * indistinguível de um atual: tem o mesmo nome, a mesma forma, e some da
 * memória de quem o lê que ele poderia ser de outra hora.
 *
 * Foi o que aconteceu nesta rodada. A suíte passou a estourar lendo
 * `app/painel/planos/page.tsx`, que a A2 apagou; eu li o relatório, vi um
 * TS6053 de compilação que já havia sido consertado, e passei quatro
 * tentativas procurando defeito no tsconfig, no cache do tsc e no .gitignore —
 * tudo isso enquanto o erro real era uma linha de `readFileSync`.
 *
 * Agora: qualquer saída sem `fim()` marca o relatório como ABORTADO, com o
 * motivo. Quem ler sabe que não é resultado.
 */
let terminouDireito = false;
process.on("exit", (codigo) => {
  if (!terminouDireito) {
    try {
      fs.writeFileSync(
        path.join(RAIZ, "testes", "ultimo-relatorio.txt"),
        `ABORTADO — a suíte não chegou ao fim (código ${codigo}).\n\n` +
        "Este arquivo NÃO é resultado de verificação: é o aviso de que a execução\n" +
        "estourou antes de escrever um. A causa está na saída do processo, acima —\n" +
        "normalmente um readFileSync de arquivo que deixou de existir.\n\n" +
        "Não diagnostique pelo conteúdo anterior deste arquivo. Ele foi apagado\n" +
        "exatamente para que isso não aconteça outra vez.\n"
      );
    } catch { /* se nem isso der, o stack no console é o que resta */ }
  }
});
process.on("exit", () => {
  if (_secAtual) tempos.push([_secAtual, Date.now() - _secT0]);
  if (process.env.TEMPOS) {
    console.log("\n── tempo por seção (ms) ─────────────");
    for (const [n, ms] of tempos.sort((a, b) => b[1] - a[1]).slice(0, 14))
      console.log(String(ms).padStart(6), n);
  }
});

/* ====================================================== 0. COMPILAR ===== */
secao("Compilando o TypeScript das funções puras");
fs.rmSync(TMP, { recursive: true, force: true });
try {
  // tsconfig próprio em vez de flags soltas: `lib/reguas.ts` faz um
  // `await import("@/lib/email")` e o alias "@/" só existe com baseUrl+paths.
  // Sem isto o compilador para na primeira linha e nenhuma suíte roda.
  const ARQUIVOS = [
    // esign entra aqui porque `conteudoCanonico()` é o que vira HASH e vira
    // assinatura: se ele mudar de forma sem querer, o dano é silencioso
    "lib/motor.ts", "lib/laudo.ts", "lib/termo.ts",
    /* o termo da ABERTURA — T4. Separado do de carteira porque o prazo é outro,
       os números são projeção e não apuração, e quem assina não tem histórico
       com que conferir. As cláusulas compartilhadas vêm por importação. */
    "lib/termo-abertura.ts", "lib/esign.ts", "lib/triagem.ts", "lib/cockpit.ts",
    /* a Etapa 1 do protocolo: é ela que define o DENOMINADOR da pesquisa */
    "lib/etapa1.ts",
    /* o código de caso: a chave que identifica sem identificar (seção 4.3) */
    "lib/caso.ts",
    "lib/premissas-padrao.ts", "lib/coleta.ts", "lib/csv.ts", "lib/cnpj.ts",
    "lib/potencial.ts", "lib/reguas.ts", "lib/reguas-indicacao.ts", "lib/janela.ts",
    "lib/emails-cliente.ts", "lib/erros-auth.ts", "lib/ajuda.ts", "lib/cobranca.ts", "lib/nps.ts",
    "lib/escritorio.ts", "lib/roteiro.ts", "lib/apontamentos.ts", "lib/abertura.ts", "lib/comparativo.ts",
    "lib/curso.ts", "lib/email-eventos.ts", "lib/documento.ts",
    "lib/negocio-calc.ts", "lib/projecao.ts", "lib/deriva.ts",
    "lib/recalculo.ts", "lib/slug.ts", "lib/reforma-publica.ts", "lib/radar.ts", "lib/radar-form.ts", "lib/radar-aviso.ts", "lib/digest.ts", "lib/reforma.ts",
    "lib/novidade.ts", "lib/mailer/templates.ts", "lib/entrega.ts", "lib/passos.ts", "lib/funil.ts",
    "lib/venda.ts", "lib/proposta.ts", "lib/entrega-garantida.ts",
    /* a receita única dos parâmetros congelados: três rotas gravam análise, e
       o que não for congelado aqui não aparece no laudo — que é prova e não
       recalcula nada */
    "lib/parametros-analise.ts",
    /* a proveniência das premissas: é o que o laudo AFIRMA sobre quem respondeu */
    "lib/origem-premissa.ts",
    /* a carteira da página pública /exemplo: afirmação verificável precisa de teste */
    "lib/exemplo.ts",
    /* a frase do produto: sete proposições foi o defeito, uma é a decisão */
    "lib/proposta-de-valor.ts",
    /* o relatório anual: números que vão para a mesa do cliente do contador */
    "lib/anuario.ts",
    /* a fusão com a base da Receita: ela completa lacuna e NÃO sobrescreve o
       que o escritório declarou — a regra antiga trocava CNAE, porte, situação
       e regime calada, e mudava a faixa da empresa sem dizer */
    "lib/receita.ts",
    /* o que vira link no texto da matéria — e, sobretudo, o que NÃO vira:
       inventar endereço de norma na página que se vende por citar a fonte é o
       pior defeito possível ali */
    "lib/normas.ts",
  ];
  const cfg = path.join(RAIZ, "tsconfig.testes.json");
  fs.writeFileSync(cfg, JSON.stringify({
    compilerOptions: {
      outDir: TMP, module: "esnext", target: "es2020",
      moduleResolution: "bundler", skipLibCheck: true, strict: true,
      esModuleInterop: true, baseUrl: ".", paths: { "@/*": ["./*"] },
      lib: ["dom", "esnext"], noEmit: false,
    },
    files: ARQUIVOS,
  }, null, 2));
  try {
    execSync(`npx tsc -p tsconfig.testes.json`, { cwd: RAIZ, stdio: "pipe" });
  } finally {
    fs.rmSync(cfg, { force: true });
  }
  /* o compilador não escreve a extensão nos imports; o Node ESM exige.
     A varredura é RECURSIVA e aceita subpasta desde que `lib/mailer/templates`
     entrou na lista: com a versão antiga, `from "./mailer/templates"` ficava
     sem `.js` e a suíte inteira morria com ERR_MODULE_NOT_FOUND — falha que
     parece "teste quebrado" e é só extensão faltando. */
  const arrumarImports = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { arrumarImports(p); continue; }
      if (!e.name.endsWith(".js")) continue;
      fs.writeFileSync(
        p,
        fs.readFileSync(p, "utf8").replace(/from "(\.\.?\/[A-Za-z0-9_\-/]+)"/g,
          (m, alvo) => (alvo.endsWith(".js") ? m : `from "${alvo}.js"`))
      );
    }
  };
  arrumarImports(TMP);
  fs.writeFileSync(path.join(TMP, "package.json"), '{"type":"module"}');
  ok("compila sem erro", true);
} catch (e) {
  ok("compila sem erro", false, String(e.stdout ?? e).slice(0, 400));
  fim();
}

const motor = await import(path.join(TMP, "motor.js"));
const laudo = await import(path.join(TMP, "laudo.js"));
const triagem = await import(path.join(TMP, "triagem.js"));
const csvlib = await import(path.join(TMP, "csv.js"));
const coleta = await import(path.join(TMP, "coleta.js"));
/* a regra de "o que o clique faz e onde ele cai" vive em lib/cockpit.ts desde
   08/08/2026 — antes era ternário escrito na tela e um mapa morto que dizia o
   contrário */
const cockLib = await import(path.join(TMP, "cockpit.js"));

/* ============================================ 1. SUÍTES DE FUNÇÃO PURA == */
secao("Suítes de função pura");

/**
 * A LISTA VEM DO DISCO, e isso é a correção de um susto real.
 *
 * Esta linha era um array escrito à mão. Duas suítes novas (assinatura e
 * negócio) foram criadas, o array foi editado, e uma edição posterior o
 * restaurou — as duas sumiram da execução sem NENHUM sinal: o executor
 * continuou verde, só com 9 asserções a menos num total de 170. Teste que
 * some em silêncio é pior que teste que não existe, porque a confiança fica.
 *
 * Lendo a pasta, criar o arquivo já basta para ele rodar. E se algum dia uma
 * suíte precisar ficar de fora, isso vira uma decisão escrita aqui — não um
 * esquecimento.
 */
const SUITES = fs
  .readdirSync(path.join(RAIZ, "testes"))
  .filter((f) => f.endsWith(".test.mjs"))
  .map((f) => f.replace(/\.test\.mjs$/, ""))
  .sort();

ok(`${SUITES.length} suítes encontradas na pasta`, SUITES.length > 0, SUITES);

for (const suite of SUITES) {
  const arq = path.join(RAIZ, "testes", `${suite}.test.mjs`);
  fs.copyFileSync(arq, path.join(TMP, `${suite}.test.mjs`));
  /* RAIZ_REPO: as suítes rodam na pasta compilada, onde não há `app/` nem
     `components/`. A suíte da etapa1 precisa ler `app/api/abertura/route.ts`
     para conferir que a classificação é GRAVADA — sem a variável ela não
     acha o arquivo e a trava do registro some calada. */
  const r = spawnSync("node", [`${suite}.test.mjs`],
    { cwd: TMP, encoding: "utf8", env: { ...process.env, RAIZ_REPO: RAIZ } });
  const saida = (r.stdout || "") + (r.stderr || "");
  const total = (saida.match(/^ok:/gm) || []).length;
  ok(`suíte ${suite} (${total} asserções)`, r.status === 0,
     r.status === 0 ? undefined : (saida.split("\n").filter((l) => l.startsWith("FALHOU")).slice(0, 5).length
       ? saida.split("\n").filter((l) => l.startsWith("FALHOU")).slice(0, 5)
       : saida.split("\n").filter(Boolean).slice(-6)));
}

/* ======== 1a4. O MOTOR SERVIDO É O REGISTRADO — M8 ===================== */
/**
 * A seção 5 do projeto promete: "um terceiro recompila a versão, confere o hash
 * e refaz o cálculo". A promessa só vale se a compilação for determinística, o
 * hash viajar com o repositório e houver como conferir sem confiar em quem
 * publicou.
 *
 * ESTA SEÇÃO CONFERE AS TRÊS, e a primeira é a que mais escapa: build
 * "versionado" por data produz hash novo a cada compilação, sem uma linha ter
 * mudado, e ninguém nota porque o hash *parece* estar funcionando.
 *
 * PENDÊNCIA DE AMBIENTE quando não há esbuild — a ferramenta precisa dele em
 * node_modules, e marcar isso como defeito faria a suíte ficar vermelha em
 * container sem `npm install`.
 */
secao("O motor servido é o registrado (reprodutibilidade, seção 5)");
{
  const esb = path.join(RAIZ, "node_modules/.bin/esbuild");
  const manif = path.join(RAIZ, "motor.manifesto.json");
  if (!fs.existsSync(esb)) {
    ambiente("reprodutibilidade do bundle do motor", "node_modules/.bin/esbuild");
  } else {
    ok("o manifesto do motor está versionado", fs.existsSync(manif));

    /**
     * O BUNDLE SERVIDO É LIDO AGORA, antes de qualquer recompilação.
     *
     * `--conferir` RECOMPILA e sobrescreve `public/motor/motor.js`. Se a trava
     * de paridade lesse o arquivo depois disso, ela estaria testando o bundle
     * recém-compilado — não o que está no disco e vai ao navegador.
     *
     * Descobri na sabotagem: adulterei o bundle, recalculei o manifesto para o
     * hash conferir, e o que acusou foi a recompilação, não a paridade. A
     * cobertura era completa por transitividade (servido == recompilado, por
     * hash; recompilado == TypeScript, por paridade), mas a trava de paridade
     * não afirmava o que o nome dela diz. Agora afirma.
     */
    const servidoAntes = fs.existsSync(path.join(RAIZ, "public/motor/motor.js"))
      ? fs.readFileSync(path.join(RAIZ, "public/motor/motor.js"), "utf8")
      : null;

    /* 1 · A CONFERÊNCIA FECHA. É o teste de "o arquivo servido é o
       registrado": recompila e compara com o manifesto do repositório. */
    const r = spawnSync("node",
      [path.join(RAIZ, "ferramentas", "empacotar-motor.mjs"), "--conferir"],
      { encoding: "utf8", cwd: RAIZ, timeout: 120000 });
    ok("recompilar o motor reproduz o hash registrado", r.status === 0,
       r.status === 0 ? undefined : ((r.stdout || "") + (r.stderr || "")).split("\n").filter(Boolean).slice(-6));

    const m = JSON.parse(fs.readFileSync(manif, "utf8"));

    /**
     * 2 · A VERSÃO DO esbuild ESTÁ PINADA, SEM `^`.
     *
     * Saída de bundler muda entre versões, inclusive em patch. Com `^0.28.2` no
     * package.json, um terceiro que rodar `npm install` seis meses depois pega
     * outra versão e obtém outro hash — e conclui que o motor mudou. A
     * reprodutibilidade prometida depende desta linha, e ela é fácil de
     * "arrumar" sem perceber.
     */
    const pkg = JSON.parse(fs.readFileSync(path.join(RAIZ, "package.json"), "utf8"));
    const dec = pkg.devDependencies?.esbuild ?? "";
    ok("o esbuild está pinado em versão exata, sem ^ nem ~",
       /^\d+\.\d+\.\d+$/.test(dec), dec);
    ok("...e o manifesto grava qual versão compilou", m.esbuild === dec, { manifesto: m.esbuild, pkg: dec });

    /**
     * 3 · O MANIFESTO NÃO PODE TER NADA QUE MUDE SOZINHO dentro do que ele
     * afirma. `gerado_em` existe para leitura humana e por isso NÃO entra na
     * comparação — a trava aqui é que a conferência passe duas vezes seguidas,
     * que é o que prova que a data não está sendo comparada.
     */
    const r2 = spawnSync("node",
      [path.join(RAIZ, "ferramentas", "empacotar-motor.mjs"), "--conferir"],
      { encoding: "utf8", cwd: RAIZ, timeout: 120000 });
    ok("a conferência passa DUAS vezes seguidas — a data do manifesto não entra na conta",
       r2.status === 0);

    /* 4 · o manifesto diz ONDE procurar quando divergir */
    ok("o manifesto guarda o hash de cada fonte, não só do bundle",
       m.fontes && Object.keys(m.fontes).length >= 1, Object.keys(m.fontes ?? {}));
    ok("...e lib/motor.ts está entre elas", "lib/motor.ts" in (m.fontes ?? {}));
    ok("o hash do bundle tem 64 hexadecimais (sha256)",
       typeof m.sha256 === "string" && /^[0-9a-f]{64}$/.test(m.sha256), m.sha256?.slice(0, 20));

    /* 5 · o arquivo servido existe e tem o tamanho registrado */
    const servido = path.join(RAIZ, m.saida ?? "public/motor/motor.js");
    ok("o bundle servido existe no caminho que o manifesto declara", fs.existsSync(servido), m.saida);
    if (fs.existsSync(servido)) {
      ok("...e tem exatamente o tamanho registrado",
         fs.statSync(servido).size === m.bytes, { disco: fs.statSync(servido).size, manifesto: m.bytes });
    }

    /**
     * 6 · O HASH ENTRA NO CARIMBO DA ANÁLISE.
     *
     * Sem isto o hash existe e nenhum documento aponta para ele — o terceiro
     * recompila, obtém um hash e não tem contra o que comparar. É o elo que
     * torna a promessa da seção 5 verificável em vez de declarada.
     */
    const par = semComentarios(fs.readFileSync(path.join(RAIZ, "lib/parametros-analise.ts"), "utf8"));
    ok("o carimbo da análise grava o hash do motor, além da versão",
       /motor_sha:\s*motorSha\(\)/.test(par) && /motor:\s*MOTOR_VERSAO/.test(par));
    const mh = semComentarios(fs.readFileSync(path.join(RAIZ, "lib/motor-hash.ts"), "utf8"));
    ok("...lendo o manifesto, não de constante gerada (que seria circular)",
       /readFileSync/.test(mh) && !/export const MOTOR_SHA\s*=/.test(mh));
    ok("...e sem manifesto a análise ainda sai, com null em vez de recusa",
       /cache = null/.test(mh) && !/throw/.test(mh));

    /**
     * 7 · O BUNDLE CALCULA O MESMO QUE O TYPESCRIPT.
     *
     * Esta é a trava que fecha a promessa, e a que faltaria se eu tivesse
     * parado no hash. Hash igual garante que o ARQUIVO é o mesmo; não garante
     * que o arquivo FUNCIONA. Um bundle que carrega e devolve número diferente
     * passaria em todas as seis travas acima.
     *
     * E é o caso que importa na prática: o bundle é o que vai rodar no
     * WordPress (trilha W), e a V1 em junho compara as duas stacks exigindo
     * resultado idêntico campo por campo. Se eles divergirem, é melhor
     * descobrir aqui do que em junho com o campo rodando.
     *
     * Roda num contexto de VM porque o bundle é IIFE com `var EnqMotor` — a
     * declaração só vira global num contexto de script de verdade. Minha
     * primeira tentativa usou `new Function`, onde o `var` fica no escopo da
     * função e `EnqMotor` nunca aparece; o erro parecia defeito do bundle e era
     * do harness.
     */
    {
      const vm = await import("node:vm");
      /* o conteúdo lido ANTES do --conferir: é este que o navegador recebe */
      const src = servidoAntes ?? fs.readFileSync(servido, "utf8");
      const ctx = vm.createContext({});
      vm.runInContext(src, ctx);
      const B = vm.runInContext("EnqMotor", ctx);
      ok("o bundle expõe EnqMotor com o motor dentro",
         B && typeof B.decidir === "function" && typeof B.dDASefetivo === "function",
         B ? Object.keys(B).length : null);

      /* a mesma grade dos cenários, nos dois motores, exigindo saída idêntica */
      const divergem = [];
      for (const b2b of [.2, .5, .8, 1]) for (const qual of [.2, .6, 1])
      for (const cred of [0, .3, .6]) for (const preco of [1, 2])
      for (const rbt12 of [360000, 1200000, 3000000]) {
        const r = { b2b, qual, cred, folha: .2, preco, conc: 1, exig: 0 };
        const das = motor.dDASefetivo(1, rbt12).das;
        const p = { ...motor.PARAMETROS_2027, das, rbt12 };
        const ts = motor.decidir(r, p);
        const bd = B.decidir(r, { ...B.PARAMETROS_2027, das: B.dDASefetivo(1, rbt12).das, rbt12 });
        if (ts.saida !== bd.saida || Math.abs(ts.folga - bd.folga) > 1e-12) {
          divergem.push({ b2b, qual, cred, preco, rbt12, ts: ts.saida, bundle: bd.saida });
        }
      }
      ok(`o bundle SERVIDO e o TypeScript dão a MESMA saída nos 216 casos da grade`,
         divergem.length === 0, divergem.slice(0, 4));

      /* e as constantes que o produto afirma em documento */
      ok("...e a mesma alíquota de trabalho",
         B.PARAMETROS_2027.aliquota === motor.PARAMETROS_2027.aliquota,
         { bundle: B.PARAMETROS_2027.aliquota, ts: motor.PARAMETROS_2027.aliquota });
      ok("...e o mesmo rqMin, que a Etapa 1 e a abertura também leem",
         B.PARAMETROS_2027.rqMin === motor.PARAMETROS_2027.rqMin);
    }
  }
}

/* ========= 1a3. SEM NOME NEM CNPJ — a seção 4.3, no código ============== */
/**
 * O instrumento guarda CASOS de-identificados, não carteira de clientes. Isto
 * não é preferência: é o que permite ao projeto declarar, na seção de ética,
 * que o dado que circula não identifica ninguém.
 *
 * Cinco coisas podem desfazer isso em silêncio, e cada uma tem uma trava:
 * o nome voltar a ser obrigatório, o código ser derivado de algo, o índice
 * único deixar de ser global, a RPC voltar a inventar nome, e a capa voltar a
 * imprimir o nome cru.
 */
secao("Sem nome nem CNPJ — o registro de caso (seção 4.3)");
{
  const rota = semComentarios(fs.readFileSync(path.join(RAIZ, "app/api/abertura/route.ts"), "utf8"));
  const mig = fs.readFileSync(path.join(RAIZ, "supabase/migrations/0071_codigo_de_caso.sql"), "utf8");
  const sqlSemComentario = mig.replace(/^\s*--.*$/gm, " ");
  const tela = semComentarios(fs.readFileSync(path.join(RAIZ, "components/EstudoDeAbertura.tsx"), "utf8"));
  const folha = semComentarios(fs.readFileSync(path.join(RAIZ, "components/FolhaAbertura.tsx"), "utf8"));

  /* 1 · a rota NÃO recusa mais por falta de nome */
  ok("a rota não recusa a emissão por falta de nome do negócio",
     !/dê um nome ao negócio/.test(rota) && !/!entrada\.nome_negocio\?\.trim\(\)/.test(rota));
  ok("...e manda null em vez de string vazia",
     /p_nome:\s*entrada\.nome_negocio\?\.trim\(\)\s*\|\|\s*null/.test(rota));

  /* 2 · a tela também não exige, e DIZ que é opcional */
  ok("o botão de emitir não depende do nome",
     !/!e\.nome_negocio\.trim\(\)\s*\|\|/.test(tela));
  /**
   * O PADRÃO É ESCOPADO AO CAMPO DO NOME, e a primeira versão não era.
   *
   * Eu havia escrito `/\(opcional\)/.test(tela)` — e a palavra JÁ EXISTIA no
   * arquivo, no campo "Para quem é o estudo (opcional)". A trava casava com
   * aquele e passaria mesmo com o nome voltando a parecer obrigatório. A
   * sabotagem mostrou: tirei a marca do campo do nome e a suíte ficou verde.
   *
   * Padrão largo demais não afirma o que o nome da asserção diz. Agora o
   * recorte é o bloco do rótulo "Nome do negócio".
   */
  const bloco = (() => {
    const i = tela.indexOf("Nome do negócio");
    if (i < 0) return "";
    /* até o fim do <label>, e não uma janela de N caracteres: a explicação do
       vazio está a 537 caracteres do rótulo, e a primeira versão cortava em
       400 — a trava falhava no arquivo CERTO. Janela arbitrária é a mesma
       classe de erro do padrão largo demais, do outro lado. */
    const fim = tela.indexOf("</label>", i);
    return tela.slice(i, fim < 0 ? i + 900 : fim);
  })();
  ok("...e o campo DO NOME é marcado como opcional, senão é lido como obrigatório",
     /\(opcional\)/.test(bloco), bloco.slice(0, 120));
  ok("...com a explicação de o que acontece quando fica vazio",
     /c[óo]digo de caso/i.test(bloco), bloco.slice(0, 200));

  /* 3 · o código é GERADO, nunca derivado */
  ok("o código vem de bytes aleatórios do servidor",
     /novoCodigoDeCaso\(randomBytes\(8\)\)/.test(rota));
  /**
   * A TRAVA DA DE-IDENTIFICAÇÃO. Derivar o código de qualquer coisa do caso —
   * nome, e-mail, tenant, data, número sequencial — o transformaria em dado
   * indireto: quem visse dois códigos saberia algo sobre a relação entre os
   * casos, e o CSV deixaria de ser anônimo.
   */
  const derivado = ["nome_negocio", "tenant", "email", "numero", "Date.now", "emitido"]
    .filter((x) => new RegExp(`novoCodigoDeCaso\\([^)]*${x}`).test(rota));
  ok("o código NÃO é derivado de nome, tenant, e-mail, número nem data",
     derivado.length === 0, derivado);

  /* 4 · o índice único é GLOBAL, não por tenant */
  ok("existe índice único no código",
     /create unique index[\s\S]*?aberturas_codigo_unico/.test(sqlSemComentario));
  /**
   * GLOBAL e não `(tenant_id, codigo)`. Em quase toda tabela deste schema o
   * único é por tenant, porque a unicidade que importa é dentro do escritório.
   * Aqui é o contrário: o código é a chave do CSV, que junta todos os
   * escritórios. Dois casos com o mesmo código em escritórios diferentes
   * virariam UM caso na análise, e o erro apareceria como dado estranho — não
   * como colisão.
   */
  const defIdx = (sqlSemComentario.match(/create unique index[\s\S]*?aberturas_codigo_unico[\s\S]*?;/) || [""])[0];
  ok("...e ele é GLOBAL, não (tenant_id, codigo) — é a chave do CSV da pesquisa",
     /\(\s*codigo\s*\)/.test(defIdx) && !/tenant_id/.test(defIdx), defIdx.slice(0, 160));

  /* 5 · a RPC parou de inventar nome */
  /**
   * O ACHADO DA RODADA. A versão antiga fazia
   * `coalesce(nullif(btrim(p_nome), ''), 'Novo negócio')`: o nome nunca foi
   * obrigatório no banco, era SUBSTITUÍDO em silêncio. Quem deixasse em branco
   * recebia um documento afirmando chamar-se "Novo negócio" — que parece um
   * nome, e o fundador não tem como saber se foi ele que digitou.
   */
  ok("a RPC não inventa nome para quem deixou em branco",
     !/'Novo negócio'/.test(sqlSemComentario), "ainda há o coalesce para 'Novo negócio'");
  ok("...e o DROP vem antes do CREATE, porque parâmetro novo cria SOBRECARGA",
     sqlSemComentario.indexOf("drop function if exists public.emitir_abertura") <
       sqlSemComentario.indexOf("create or replace function public.emitir_abertura"));

  /* 6 · a capa usa o rótulo do caso, não o nome cru */
  ok("a capa do documento identifica pelo rótulo do caso",
     /rotuloDoCaso\(/.test(folha));
  ok("...e tolera o registro antigo, que não tem código",
     /dados\.codigo\s*\?/.test(folha));
}

/* ============== 1a2. ASSERÇÃO INVERTIDA — O TESTE QUE SEMPRE PASSA ====== */
/**
 * O DEFEITO MAIS CARO POSSÍVEL NUMA SUÍTE: a asserção que não testa nada e
 * relata sucesso. Ela não falha nunca, não aparece em relatório, e sustenta a
 * frase "conferido por sabotagem" sem ter conferido coisa alguma.
 *
 * ACHADO EM 04/12/2026, nas minhas próprias rodadas. Este arquivo define
 * `ok(nome, condicao, detalhe)` — mensagem primeiro. Os 44 arquivos
 * `*.test.mjs` definem `ok(c, m, e)` — CONDIÇÃO primeiro. Duas ordens, e eu
 * carreguei o hábito deste arquivo para dentro de dois daqueles:
 *
 *     ok("nenhum dos 72 casos imprime Infinity", sujos.length === 0, sujos)
 *       ↑ a condição avaliada é a STRING, que é sempre verdadeira
 *
 * Oito asserções nessa forma, em duas suítes que eu escrevi hoje. Duas delas
 * eu havia relatado como travas conferidas da M3 e da M4 — e nunca testaram
 * nada. A medição que elas supostamente protegiam continua certa; o que não
 * existia era a proteção.
 *
 * A VARREDURA É SINTÁTICA e por isso é confiável: numa suíte cujo `ok` é
 * condição-primeiro, chamada cujo primeiro argumento é literal de string é
 * invertida, sem exceção. Não há caso legítimo — uma string nunca é a condição
 * que se quer testar.
 *
 * Por que não unificar as duas ordens em vez de travar: são 45 arquivos e
 * ~3.000 chamadas. A troca em massa é mais arriscada que o defeito, e uma
 * conversão parcial deixaria as duas ordens convivendo sem aviso. A trava
 * custa nada e pega o caso real.
 */
secao("Asserção invertida (o teste que sempre passa)");
{
  const invertidas = [];
  for (const f of fs.readdirSync(path.join(RAIZ, "testes")).filter((x) => x.endsWith(".test.mjs"))) {
    const src = fs.readFileSync(path.join(RAIZ, "testes", f), "utf8");
    /* só as suítes cujo `ok` é condição-primeiro; neste arquivo a ordem é a
       outra, e ali `ok("texto", cond)` é a forma CERTA */
    if (!/const ok = \(\s*c/.test(src)) continue;
    semComentarios(src).split("\n").forEach((l, i) => {
      if (/(^|[^A-Za-z_.$])ok\(\s*(["`'])/.test(l)) invertidas.push(`${f}:${i + 1}`);
    });
  }
  ok(`nenhuma asserção com a condição e a mensagem trocadas (${invertidas.length} achada(s))`,
     invertidas.length === 0, invertidas.slice(0, 12));

  /* e a varredura tem de estar olhando ALGO: se um dia nenhum arquivo casar o
     padrão de `ok` condição-primeiro, ela passa verde sem varrer nada */
  const comOkCond = fs.readdirSync(path.join(RAIZ, "testes"))
    .filter((x) => x.endsWith(".test.mjs"))
    .filter((x) => /const ok = \(\s*c/.test(fs.readFileSync(path.join(RAIZ, "testes", x), "utf8")));
  ok(`a varredura cobriu ${comOkCond.length} suítes de condição-primeiro`,
     comOkCond.length > 30, comOkCond.length);
}

/* ================================================ 1b. AUDITORIA DE UX ==== */
secao("Auditoria de UX (percepção, não estética)");
{
  // Dois botões seguidos foram reportados como "não funciona" e nenhum estava
  // quebrado: o efeito nascia fora da tela. Nada aqui pegava isso, porque o
  // código estava certo. Esta auditoria procura essa família — causa e efeito,
  // não beleza.
  const r = spawnSync("node", [path.join(RAIZ, "testes", "auditar-ux.mjs")], { encoding: "utf8" });
  const saida = (r.stdout || "") + (r.stderr || "");
  const regras = (saida.match(/^ok: /gm) || []).length;
  ok(`auditoria de UX (${regras} regras limpas)`, r.status === 0,
     r.status === 0 ? undefined : saida.split("\n").filter((l) => l.trim().startsWith("components/") || l.trim().startsWith("app/")).slice(0, 8));
}

/* ================================== 1b1. TEXTO QUE VOLTA A CRESCER ==== */
secao("Auditoria de texto (as telas de trabalho, não os documentos)");
{
  /**
   * A limpeza de 08/08/2026 cortou centenas de palavras das telas onde o
   * contador trabalha todo dia. Sem limite escrito elas voltam — e voltam com
   * boas intenções, uma frase por correção. Este auditor é o limite escrito:
   * parágrafo na tela de trabalho, frase repetida no mesmo arquivo e rótulo de
   * botão que não cabe numa promessa.
   */
  const r = spawnSync("node", [path.join(RAIZ, "testes", "auditar-texto.mjs")], { encoding: "utf8" });
  const saida = (r.stdout || "") + (r.stderr || "");
  const regras = (saida.match(/^ok: /gm) || []).length;
  ok(`auditoria de texto (${regras} regras limpas)`, r.status === 0,
     r.status === 0 ? undefined : saida.split("\n").filter((l) => l.trim().startsWith("components/")).slice(0, 8));
}

/* ============================================ 1b2. SCHEMA SEM LASTRO ==== */
secao("Auditoria de schema (colunas que ninguém garante que existem)");
{
  /**
   * O cliente do Supabase não é tipado aqui: `select()` recebe uma string, e
   * pedir uma coluna inexistente compila, passa nos testes de função pura e só
   * quebra em produção. Aconteceu com `termos.tenant_id`, dentro da rota de
   * ASSINATURA — o fecho da esteira derrubado por um aviso acessório.
   */
  const r = spawnSync("node", [path.join(RAIZ, "testes", "auditar-schema.mjs")], { encoding: "utf8" });
  const saida = (r.stdout || "") + (r.stderr || "");
  const tabelas = (saida.match(/^ok: /gm) || []).length;
  ok(`auditoria de schema (${tabelas} tabelas com proveniência)`, r.status === 0,
     r.status === 0 ? undefined : saida.split("\n").filter((l) => l.startsWith("SUSPEITA")).slice(0, 6));
}

/* ==================================== 1b3. UPSERT QUE O BANCO RECUSA ==== */
secao("Auditoria de upsert (o onConflict que o Postgres não consegue inferir)");
{
  /**
   * A central de faturas ficou VAZIA por dias com tudo aparentemente
   * funcionando: cobrança gerada, e-mail enviado, webhook recebido, 200 em
   * todo mundo. O culpado era um `where` numa linha de índice — `ON CONFLICT
   * (asaas_id)` não infere índice PARCIAL, e o supabase-js devolve o erro em
   * vez de lançar, então ninguém lia.
   *
   * Três upserts estavam quebrados pelo mesmo motivo (faturas, curso_leads,
   * convites) e nenhum teste alcançava: compilam, passam no lint, sobem, e só
   * o banco reclama — para ninguém.
   */
  const r = spawnSync("node", [path.join(RAIZ, "testes", "auditar-upsert.mjs")], { encoding: "utf8" });
  const saida = (r.stdout || "") + (r.stderr || "");
  const conferidos = (saida.match(/^ok: /gm) || []).length;
  ok(`auditoria de upsert (${conferidos} conferidos)`, r.status === 0,
     r.status === 0 ? undefined : saida.split("\n").filter((l) => l.startsWith("QUEBRADO")).slice(0, 8));
}

/* ============== 1b6. A CADEIA DE MIGRATIONS APLICA MESMO? ============== */
/**
 * Roda as 52 migrations num PostgreSQL 16 de verdade, duas vezes.
 *
 * É PENDÊNCIA DE AMBIENTE, não falha, quando não há Postgres na máquina: a
 * ferramenta precisa de `initdb` e do usuário `postgres`, e marcar isso como
 * defeito de código faria a suíte ficar vermelha em qualquer container magro —
 * que é como a saída vermelha deixa de ser sinal (ver `ambiente()`).
 *
 * A SEGUNDA PASSADA é o que importa mais, e foi ela que achou defeito em
 * 04/12/2026: três migrations não reaplicavam. `negocio_escritorios()` é criada
 * na 0020, recriada na 0021 e recriada na 0042, com listas de colunas
 * diferentes — e `create or replace` não muda tipo de retorno. Em banco vazio a
 * ordem resolvia; reaplicar a cadeia, que é EXATAMENTE o cenário da
 * recuperação, não funcionava.
 */
secao("A cadeia de migrations aplica, e reaplica");
{
  const temPg = fs.existsSync("/usr/lib/postgresql/16/bin/initdb");
  if (RAPIDO) {
    /* 15 s de 20 — e é checagem de DEPLOY, não de iteração: nenhuma rodada de
       motor ou de tela toca migration. `npm run completo` a roda, e ela fecha
       cada bloco. Fica como pendência para a linha aparecer no relatório em vez
       de a seção sumir calada. */
    ambiente("cadeia de migrations em Postgres real", "pulada no modo rápido — use npm run completo");
  } else if (!temPg) {
    ambiente("cadeia de migrations em Postgres real", "/usr/lib/postgresql/16/bin/initdb");
  } else {
    const r = spawnSync("node", [path.join(RAIZ, "ferramentas", "rodar-migrations.mjs")],
                        { encoding: "utf8", timeout: 300000 });
    const saida = (r.stdout || "") + (r.stderr || "");
    const passadas = [...saida.matchAll(/passada (\d+): (\d+)\/(\d+)/g)].map((m) => `${m[2]}/${m[3]}`);
    ok(`as 52 migrations aplicam num banco vazio e reaplicam (${passadas.join(" e ")})`,
       r.status === 0,
       r.status === 0 ? undefined : saida.split("\n").filter((l) => /FALHA|bucket|ERROR/.test(l)).slice(0, 8));
  }
}

/* ==================== 1b5. UM TEXTO, UM DONO =========================== */
secao("Cópias silenciosas do texto do documento");
{
  /**
   * As cláusulas de ciência do termo existiam em DOIS arquivos; quando o
   * cadeado do art. 41 § 5º entrou, ele entrou numa TERCEIRA cópia nova. O
   * termo que o cliente abre pelo link de assinatura continuou mostrando a
   * lista antiga — e é essa a lista que vira hash, que é a que ele assina.
   *
   * Nada quebrou: compilou, buildou, os testes passaram. O sinal só aparece
   * comparando duas telas, e ninguém compara duas telas toda semana.
   */
  const r = spawnSync("node", [path.join(RAIZ, "ferramentas", "auditar-copias.mjs"), "--autoteste"], { encoding: "utf8" });
  const saida = (r.stdout || "") + (r.stderr || "");
  const regras = (saida.match(/^ok: /gm) || []).length;
  ok(`um texto, um dono (${regras} conferências, com sabotagem)`, r.status === 0,
     r.status === 0 ? undefined : saida.split("\n").filter((l) => /FALHOU|CÓPIA/.test(l)).slice(0, 8));
}

/* ======================== 1b4. A FRONTEIRA SERVIDOR ↔ CLIENTE =========== */
secao("Fronteira servidor ↔ cliente (o proxy que compila e cai no ar)");
{
  /**
   * A tela de Contas devolveu "Application error: a server-side exception has
   * occurred" em produção com TUDO verde aqui: TypeScript aprovou, `next build`
   * passou, 254 verificações passaram. `comoMetrica()` morava dentro de um
   * módulo `"use client"` e era chamada por um Server Component — do lado do
   * servidor, todo export de módulo cliente é um PROXY, e chamá-lo lança.
   *
   * Nenhum teste de função pura alcança isso: em Node a função é uma função. É
   * uma regra do framework, e por isso precisa de um auditor próprio.
   *
   * Rodamos com `--autoteste`: além de varrer o código, ele reintroduz o bug
   * original e confere que a varredura o pega. Auditor que só sabe dizer "ok"
   * não é trava.
   */
  const r = spawnSync("node", [path.join(RAIZ, "ferramentas", "auditar-fronteira.mjs"), "--autoteste"], { encoding: "utf8" });
  const saida = (r.stdout || "") + (r.stderr || "");
  const regras = (saida.match(/^ok: /gm) || []).length;
  ok(`fronteira servidor ↔ cliente (${regras} conferências, com sabotagem)`, r.status === 0,
     r.status === 0 ? undefined : saida.split("\n").filter((l) => /FALHOU|FRONTEIRA/.test(l)).slice(0, 8));
}

/* ================= 1b5. AS DUAS METADES DO SITE, UM MENU SÓ ============= */
secao("Casca pública (o menu que existe em dois lugares)");
{
  /**
   * O site é HTML portado com o cabeçalho embutido em cada `const HTML`; o
   * app é Tailwind, com o cabeçalho em `CascaPublica`. São DUAS cópias do
   * mesmo menu, e nada aqui olhava para as duas ao mesmo tempo.
   *
   * Foi assim que /reforma e /curso foram para o ar com um menu diferente do
   * de /precos e /faq: marca de outro tamanho, botões de outra forma. Quem
   * navegava entre as metades tinha a impressão de ter saído do site.
   * Compilou, buildou, 327 verificações passaram.
   */
  const r = spawnSync("node", [path.join(RAIZ, "ferramentas", "auditar-casca.mjs"), "--autoteste"], { encoding: "utf8" });
  const saida = (r.stdout || "") + (r.stderr || "");
  const regras = (saida.match(/^ok: /gm) || []).length;
  ok(`um menu só nas duas metades (${regras} conferências, com sabotagem)`, r.status === 0,
     r.status === 0 ? undefined : saida.split("\n").filter((l) => /FALHOU|menu/.test(l)).slice(0, 8));
}

/* ============== 1b4. A PROMESSA DE SEGURANÇA TEM QUE TER LASTRO ========= */
secao("Segurança do dado — o que a tela promete no momento da fricção");
{
  /**
   * O momento mais caro do produto é pedir a CARTEIRA do contador: a lista de
   * clientes, o ativo do escritório, a alguém que conheceu o sistema há dez
   * minutos. Quem hesita ali não escreve perguntando — fecha a aba.
   *
   * Por isso a resposta foi para dentro da tarefa. E por isso ela precisa de
   * trava: promessa de segurança que descola do documento publicado é pior do
   * que promessa nenhuma, porque vira desmentido no dia em que alguém confere.
   * Cada afirmação do bloco tem que continuar existindo no documento.
   */
  const comp = fs.readFileSync(path.join(RAIZ, "components/SegurancaDoDado.tsx"), "utf8");
  const legal = fs.readFileSync(path.join(RAIZ, "lib/legal.json"), "utf8");
  const seg = JSON.parse(legal).documentos.find((d) => d.slug === "seguranca");
  const textoSeg = JSON.stringify(seg).toLowerCase();

  const AFIRMACOES = [
    ["separação no banco, não filtro de tela", "row level security"],
    ["não treina modelo com o conteúdo da conta", "treinar modelo"],
    ["nenhuma IA processa a carteira", "inteligência artificial"],
    ["o contador exporta quando quiser", "exporta"],
    ["tráfego em TLS", "tls"],
  ];
  for (const [nome, agulha] of AFIRMACOES) {
    ok(`a tela promete "${nome}" e o documento sustenta`, textoSeg.includes(agulha), agulha);
  }

  /**
   * O link tem que estar nas DUAS versões do bloco — a compacta (trilha) e a
   * inteira (tela de importar). Procurar no arquivo passava com o link
   * removido de uma delas, porque a outra ainda casava: o mesmo erro de
   * guarda que já apareceu três vezes nesta base.
   */
  const iComp = comp.indexOf("if (compacto)");
  const variante = { compacta: comp.slice(iComp, comp.indexOf("return (", comp.indexOf("}", iComp))), inteira: comp.slice(comp.lastIndexOf("return (")) };
  for (const [nome, trecho] of Object.entries(variante)) {
    ok(`a versão ${nome} do bloco linka Segurança e Privacidade`,
       /href="\/seguranca"/.test(trecho) && /href="\/privacidade"/.test(trecho),
       trecho.replace(/\s+/g, " ").slice(0, 100));
  }

  /* o pedido encolheu: uma empresa antes da carteira inteira */
  const trilha = fs.readFileSync(path.join(RAIZ, "components/Trilha.tsx"), "utf8");
  ok("a trilha pede UMA empresa antes da carteira inteira",
     /Comece por uma empresa/.test(trilha) && !/titulo: "Suba a carteira"/.test(trilha));
  ok("e mostra a segurança no passo em que a carteira é pedida",
     /SegurancaDoDado/.test(trilha));

  const imp = fs.readFileSync(path.join(RAIZ, "app/painel/importar/page.tsx"), "utf8");
  ok("a tela de importar mostra o bloco na PRIMEIRA vez",
     /jaTem === 0 &&[\s\S]{0,80}<SegurancaDoDado/.test(imp));
  /* quem já tem carteira já decidiu: repetir a conversa vira ruído, e ruído
     gasta a credibilidade que o texto deveria construir. A checagem é simples
     de propósito: UMA aparição, e ela dentro da guarda. */
  const semGuarda = imp.replace(/\{jaTem === 0 && \([\s\S]*?\n      \)\}/, "");
  ok("...e NÃO repete para quem já tem carteira",
     (imp.match(/<SegurancaDoDado/g) || []).length === 1 && !/<SegurancaDoDado/.test(semGuarda),
     `${(imp.match(/<SegurancaDoDado/g) || []).length} aparições · fora da guarda: ${/<SegurancaDoDado/.test(semGuarda)}`);
}

/* ============================ 1b2. LER POR UMA PORTA, NAVEGAR POR OUTRA == */
secao("Painel da plataforma — o link que a RLS derruba");
{
  /**
   * O CASO REAL, 05/08/2026: abrir um laudo de uma conta gratuita não funcionava.
   *
   * A tela de registros por conta lê por `plataforma_conta()`, que é
   * `security definer` e enxerga o banco inteiro — então o laudo de QUALQUER
   * escritório aparece na lista. O link ia para `/doc/laudo/[id]`, que lê
   * `laudos` com o cliente da SESSÃO, e a RLS de `laudos` é
   * `tenant_id = tenant_atual()`. Nenhuma linha volta, `notFound()`, 404.
   *
   * O resultado é a pior forma dessa falha: a tela mostra que o documento
   * existe e se recusa a abri-lo. Não quebra build, não quebra teste de função
   * pura, e só aparece quando alguém clica na conta de outra pessoa — o que,
   * num painel de dono de plataforma, pode demorar semanas.
   *
   * A REGRA: tela que lê por função security definer não navega para página
   * que lê pela sessão. Ou passa pela rota que confere e registra, ou vai para
   * o endereço público por token.
   */
  const RLS_DA_SESSAO = ["/doc/laudo/", "/doc/termo/", "/doc/comparativo/"];
  const telas = [];
  (function anda(d) {
    for (const n of fs.readdirSync(d)) {
      const p = path.join(d, n);
      if (fs.statSync(p).isDirectory()) anda(p);
      else if (/\.tsx?$/.test(n)) telas.push(p);
    }
  })(path.join(RAIZ, "app/painel/negocio"));

  /* comentário que EXPLICA a armadilha não é a armadilha — e proibir a
     explicação seria trocar a regra pelo silêncio sobre ela */
  const semComentario = (s) => s.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

  const infratores = [];
  for (const p of telas) {
    const src = semComentario(fs.readFileSync(p, "utf8"));
    for (const rota of RLS_DA_SESSAO) {
      if (src.includes(rota)) infratores.push(`${path.relative(RAIZ, p)} → ${rota}`);
    }
  }
  ok("o painel da plataforma não linka para página protegida por RLS de sessão",
     infratores.length === 0,
     infratores.join(" · ") + " — use /painel/negocio/registros/abrir, que confere e registra");

  /* e a rota que abre precisa CONFERIR e REGISTRAR, não só redirecionar:
     atalho de suporte sem rastro é o começo de todo acesso que ninguém explica */
  const abrir = path.join(RAIZ, "app/painel/negocio/registros/abrir/route.ts");
  const src = fs.existsSync(abrir) ? fs.readFileSync(abrir, "utf8") : "";
  ok("a rota de abrir documento existe e passa pela função que registra o acesso",
     src.includes("plataforma_documento_token"),
     src === "" ? "rota não encontrada" : "não chama plataforma_documento_token");
  ok("...e não usa o cliente admin para furar a RLS por conta própria",
     src !== "" && !src.includes("createAdminClient"),
     "importa createAdminClient — o acesso deixaria de passar pela conferência do banco");

  const mig = fs.readFileSync(path.join(RAIZ, "supabase/migrations/0053_abrir_documento_da_conta.sql"), "utf8");
  ok("...e a função confere e_plataforma() antes de devolver o token",
     mig.includes("e_plataforma()") && mig.includes("acessos_plataforma"),
     "a migration não confere quem pede ou não registra o acesso");
}

/* ======================================= 1c. O QUE O CLIENTE ALCANÇA ==== */
secao("Endereços públicos — o que chega ao cliente sem login");
{
  /**
   * O cliente do contador NÃO TEM CONTA e nunca vai ter — e no caso do estudo
   * de abertura ele nem cliente é ainda. Seis endereços
   * existem para ele, e todos dependem de continuar fora da guarda do
   * middleware. Proteger um deles por engano não quebra build nem teste de
   * função pura: quebra em produção, como um cliente batendo em tela de login
   * para ler o laudo que pagou — e o contador só descobre quando reclamam.
   */
  const PUBLICAS = ["assinar", "coleta", "laudo", "comparativo", "termo", "abertura"];
  const mw = fs.readFileSync(path.join(RAIZ, "middleware.ts"), "utf8");
  const guarda = mw.match(/path\.startsWith\("([^"]+)"\)/g) || [];
  const prefixos = guarda.map((g) => g.match(/"([^"]+)"/)[1]);

  for (const rota of PUBLICAS) {
    const existe = fs.existsSync(path.join(RAIZ, "app", rota, "[token]", "page.tsx"));
    const protegida = prefixos.some((p) => `/${rota}`.startsWith(p));
    ok(`/${rota}/[token] existe e é pública`, existe && !protegida,
       !existe ? "página não encontrada" : `bloqueada pelo middleware (${prefixos.join(", ")})`);
  }

  /**
   * E a página pública NÃO pode ler com a sessão: `createClient` de
   * supabase-server devolve o cliente do usuário, que não existe aqui. Uma
   * página assim compila, sobe, e devolve 404 para todo cliente.
   */
  for (const rota of PUBLICAS) {
    const arq = path.join(RAIZ, "app", rota, "[token]", "page.tsx");
    if (!fs.existsSync(arq)) continue;
    const src = fs.readFileSync(arq, "utf8");
    ok(`/${rota}/[token] lê por token, não por sessão`,
       src.includes("createAdminClient") && !/from "@\/lib\/supabase-server"/.test(src),
       src.includes("supabase-server") ? "importa o cliente de sessão" : "não usa createAdminClient");
  }

  /**
   * ═══════════════════════════════════════════════════════════════════════
   * O FIO DO TERMO — a peça pronta que não chegava ao papel.
   * ═══════════════════════════════════════════════════════════════════════
   *
   * O CASO REAL, 05/08/2026. `components/FolhaTermo.tsx` ganhou os campos
   * `recomendacao`, `pontos`, `tipo_decisao` e `motivo_divergencia`. As funções
   * que os produzem foram escritas e testadas — 60 asserções passando. E
   * NENHUMA das três páginas passava as props; a rota nunca gravava as colunas.
   *
   * Compilava, buildava, a suíte inteira ficava verde. Deploy mostraria só a
   * lista de ciência crescendo de 4 para 7 itens, e o resto — a recomendação,
   * os pontos, a divergência — invisível, com todo o código no lugar.
   *
   * Teste de função pura não pega isso: a função está certa, ninguém a chama.
   * O que pega é olhar o FIO — quem produz, quem grava, quem imprime.
   */
  {
    const FIO = [
      ["app/doc/termo/[id]/page.tsx", ["recomendacao=", "pontos=", "tipo_decisao=", "laudo_url=", "clausulas="],
       "o dossiê do contador"],
      ["app/termo/[token]/page.tsx", ["recomendacao=", "pontos=", "tipo_decisao=", "laudo_url=", "clausulas="],
       "a via do cliente"],
      ["app/assinar/[token]/page.tsx", ["recomendacao=", "pontos=", "tipoDecisao=", "parte.clausulas"],
       "a tela onde ele assina"],
      ["app/api/termo/route.ts", ["recomendacao:", "blocoDoTermo", "hash_proposta"],
       "a rota que emite"],
      ["app/api/termo/lote/route.ts", ["recomendacao:", "blocoDoTermo", "hash_proposta"],
       "a rota de lote"],
      /* o guarda inteiro, não o import: apagar a chamada e deixar o import é
         exatamente o que um refactor distraído faz */
      ["app/api/assinar/route.ts",
       ["ehTipoDecisao(corpo.tipo_decisao)", "validarDecisao({", "if (!valida.ok)", "resolverDecisao(",
        "hash_documento: hashDocumento"],
       "a rota que assina"],
    ];
    for (const [arq, exigidos, oque] of FIO) {
      const src = fs.existsSync(path.join(RAIZ, arq)) ? fs.readFileSync(path.join(RAIZ, arq), "utf8") : "";
      const faltando = exigidos.filter((e) => !src.includes(e));
      ok(`${oque} passa a recomendação adiante`, src !== "" && faltando.length === 0,
         src === "" ? "arquivo não encontrado" : `faltando: ${faltando.join(", ")}`);
    }

    /**
     * ═══════════════════════════════════════════════════════════════════════
     * O FIO DO RADAR — o campo que o cockpit jogava fora.
     * ═══════════════════════════════════════════════════════════════════════
     *
     * O CASO REAL, 06/08/2026. O primeiro item de radar com critério por
     * ANEXO foi publicado. A função `radar_alcance()` do banco respondeu
     * "39 empresas", a rota de aviso mandou cinco e-mails dizendo
     * "39 clientes seus" — e o cockpit mostrou NADA.
     *
     * Motivo: `empresasRadar` era montado a partir de `linhas`, e `Linha`
     * (lib/cockpit) não carrega anexo. O mapeamento escrevia `anexo: null`, e
     * `afeta()` — corretamente — descarta empresa sem anexo quando o critério
     * pede anexo.
     *
     * `afeta()` estava certa. Os testes dela passavam. O erro morava no
     * caminho até ela, e é por isso que só um teste de FIO o pega: o defeito
     * não é o que a função faz, é o que chega nela.
     *
     * A regra que fica: quem monta EmpresaRadar tem de ler a tabela de
     * empresas. `anexo: null` escrito à mão é sempre um campo perdido.
     */
    {
      const MONTAM_RADAR = [
        ["app/painel/page.tsx", "o cockpit"],
        ["app/api/digest/route.ts", "o digest mensal"],
        ["app/api/radar/avisar/route.ts", "a rota de aviso"],
      ];
      for (const [arq, oque] of MONTAM_RADAR) {
        const src = fs.existsSync(path.join(RAIZ, arq)) ? fs.readFileSync(path.join(RAIZ, arq), "utf8") : "";
        ok(`${oque} não zera o anexo ao montar o radar`,
           src !== "" && !/anexo:\s*null\s*,/.test(src),
           src === "" ? "arquivo não encontrado"
                      : "achei `anexo: null` — o critério por anexo não vai alcançar ninguém");
        ok(`${oque} lê o anexo da carteira`,
           src !== "" && /anexo:\s*(\(?e(\s|\)|\.)|e\.anexo)/.test(src),
           src === "" ? "arquivo não encontrado" : "não achei o anexo vindo de `empresas`");
      }
    }

    /**
     * ═══════════════════════════════════════════════════════════════════════
     * O QUE ENTRA NO COCKPIT — e o que sai dele quando é lido.
     * ═══════════════════════════════════════════════════════════════════════
     *
     * DOIS DEFEITOS RELATADOS EM 06/08/2026, do mesmo tipo: a intenção estava
     * escrita e o código não fazia.
     *
     *   1. "marco como lido e não some". A regra era `if (lidos.has(id) &&
     *      avisos.length >= 1) continue` — o primeiro item lido continuava na
     *      tela quando era o único. Botão que não muda nada ensina a não
     *      confiar na interface.
     *
     *   2. o filtro `no_cockpit` existia só no comentário. Publicação marcada
     *      como NOTÍCIA — que por definição não deve interromper — entrava no
     *      topo da fila de trabalho do mesmo jeito.
     *
     * As duas regressões são invisíveis: nada quebra, a tela só fica errada.
     * Por isso viram asserção de texto — feia, e a única que pega este caso.
     */
    {
      const arq = path.join(RAIZ, "app/painel/page.tsx");
      const src = fs.existsSync(arq) ? fs.readFileSync(arq, "utf8") : "";

      ok("o cockpit só mostra ALERTA, não notícia",
         /\.eq\(\s*["']no_cockpit["']\s*,\s*true\s*\)/.test(src),
         "faltou `.eq(\"no_cockpit\", true)` na busca do radar — notícia vai interromper a fila");

      ok("item lido some do cockpit, sem exceção",
         /if\s*\(\s*lidos\.has\(item\.id\)\s*\)\s*continue/.test(src),
         "não achei o corte seco do item lido");

      ok("e o corte não voltou a ter exceção por contagem",
         !/lidos\.has\(item\.id\)\s*&&/.test(src),
         "achei `lidos.has(item.id) &&` — a exceção que fazia o aviso lido ficar na tela");
    }

    /**
     * ═══════════════════════════════════════════════════════════════════════
     * A EMISSÃO NÃO DECIDE — a decisão é de quem assina.
     * ═══════════════════════════════════════════════════════════════════════
     *
     * Até 05/08/2026 o contador escolhia seguir/divergir/adiar na hora de
     * emitir, e o termo chegava ao cliente dizendo "a empresa decide optar".
     * A empresa assinava embaixo de uma decisão que nunca declarou — o papel
     * voltava a não distinguir quem decidiu o quê.
     *
     * O sinal mais confiável de recaída é o HASH: se a emissão volta a calcular
     * `hash_documento`, é porque voltou a achar que conhece a decisão. Um hash
     * feito antes de a decisão existir não cobre a decisão.
     */
    {
      const emissao = ["app/api/termo/route.ts", "app/api/termo/lote/route.ts"];
      for (const arq of emissao) {
        const src = fs.readFileSync(path.join(RAIZ, arq), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
        ok(`${arq.split("/").slice(2).join("/")} não calcula o hash do documento na emissão`,
           !/hash_documento:\s*hash\b/.test(src) && !/conteudoCanonico\(/.test(src),
           "voltou a selar o documento antes de a decisão existir");
        ok(`${arq.split("/").slice(2).join("/")} grava a decisão em branco`,
           /p_decisao:\s*"sem_decisao"/.test(src),
           "está gravando uma decisão que a empresa não declarou");
      }
      const assina = fs.readFileSync(path.join(RAIZ, "app/api/assinar/route.ts"), "utf8");
      ok("a rota de assinatura carimba a evidência com o hash NOVO",
         /montarEvidencia\([\s\S]{0,200}hash_documento:\s*hashDocumento/.test(assina) &&
           /carimbar\(hashDocumento/.test(assina),
         "a evidência ou o carimbo ainda usam o hash da emissão, que não cobre a decisão");
    }

    /**
     * A FOLHA IMPRIME A LISTA CONGELADA, não a constante viva.
     *
     * Quando a ciência cresceu de 4 para 7 itens em 05/08/2026, os 21 termos já
     * emitidos passaram a ser EXIBIDOS com 7 cláusulas — e o hash deles cobre 4.
     * Dois já estavam assinados: o papel passou a dizer que o signatário deu
     * ciência do cadeado do art. 41 § 5º, e ele não deu. O documento passou a
     * dizer MAIS do que foi aceito, que é a pior direção do erro.
     */
    {
      const folha = fs.readFileSync(path.join(RAIZ, "components/FolhaTermo.tsx"), "utf8")
        .replace(/\/\*[\s\S]*?\*\//g, "");
      /* termo pendente não pode imprimir escolha que ninguém fez */
      ok("a folha não afirma decisão em termo emitido e não assinado",
         /!tipo_decisao\s*&&\s*!assinado/.test(folha) && /AGUARDANDO_DECISAO/.test(folha),
         "as caixinhas voltam marcadas antes de a empresa decidir");
      ok("a folha imprime a lista de ciência CONGELADA, não a constante viva",
         /\(\s*clausulas\s*\?\?\s*CIENCIA_DOS_EFEITOS\s*\)/.test(folha),
         "usa CIENCIA_DOS_EFEITOS direto — termo antigo passa a exibir cláusula que o hash dele não cobre");
    }

    /* e as três superfícies leem o snapshot pela MESMA função — cada uma lendo
       do seu jeito é como o cliente acaba lendo uma coisa e assinando outra */
    for (const arq of ["app/doc/termo/[id]/page.tsx", "app/termo/[token]/page.tsx", "app/assinar/[token]/page.tsx"]) {
      const src = fs.readFileSync(path.join(RAIZ, arq), "utf8");
      ok(`${arq.split("/").slice(0, 3).join("/")} lê o snapshot pela função comum`,
         src.includes("decisaoDoSnapshot"), "não importa decisaoDoSnapshot de lib/termo");
    }
  }

  /**
   * O BOTÃO DO E-MAIL PRECISA ABRIR O DOCUMENTO.
   *
   * Bug real: o comprovante de assinatura dizia "guardar uma cópia do termo" e
   * apontava para /assinar/[token], que depois de assinado mostra um aviso e o
   * hash. O cliente ficava sem via nenhuma — e isso não aparece em build, em
   * tipo nem em teste de função: aparece na hora em que alguém contesta a
   * decisão e a única via imprimível está atrás do login da outra parte.
   */
  {
    const api = fs.readFileSync(path.join(RAIZ, "app/api/assinar/route.ts"), "utf8");
    const linha = (api.match(/const linkTermo = [^\n]+/) || [""])[0];
    ok("o comprovante do cliente linka o termo, não a página de assinatura",
       linha.includes("/termo/") && !linha.includes("/assinar/"), linha || "linha não encontrada");
  }

  /**
   * E O VÍDEO DA AULA aceita o link que o YouTube entrega no botão
   * compartilhar. `src={aula.video}` cru obrigava a colar a URL de embed —
   * quem colasse youtu.be publicava uma aula com o player recusando carregar.
   */
  {
    const aula = fs.readFileSync(path.join(RAIZ, "app/curso/[slug]/page.tsx"), "utf8");
    ok("a aula normaliza a URL do vídeo antes do iframe",
       aula.includes("urlDeEmbed") && !/src=\{aula\.video\}/.test(aula),
       /src=\{aula\.video\}/.test(aula) ? "iframe recebe a URL crua" : "não chama urlDeEmbed");
  }
}


/* ================================== 1d. OS DOCUMENTOS IMPRIMEM IGUAL ==== */
secao("Impressão — o PDF que chega ao cliente");
{
  /**
   * O CSS de impressão estava copiado em quatro folhas e já tinha divergido:
   * laudo 18mm, termo 18/16, relatório 22. Documento com margem diferente do
   * termo da mesma empresa parece montado em lugares diferentes — e é
   * exatamente o que o white-label promete que não acontece. Nada disso
   * quebra build: só aparece no papel.
   */
  const FOLHAS = [
    "components/LaudoFolha.tsx",
    "components/ComparativoFolha.tsx",
    "components/FolhaTermo.tsx",
    "app/doc/relatorio/page.tsx",
  ];
  for (const f of FOLHAS) {
    const src = fs.readFileSync(path.join(RAIZ, f), "utf8");
    const proprias = (src.match(/@page\s*\{/g) || []).length;
    ok(`${f} usa o CSS de impressão comum`,
       src.includes("CSS_IMPRESSAO") && proprias === 0,
       proprias > 0 ? "declara @page por conta própria" : "não importa CSS_IMPRESSAO");
  }

  const comum = fs.readFileSync(path.join(RAIZ, "lib/impressao.ts"), "utf8");
  ok("o CSS comum apaga o fundo cinza do app no papel",
     /html,\s*body\s*\{\s*background:\s*#fff/.test(comum));

  /**
   * A MARGEM NÃO PODE DEPENDER SÓ DO `@page`.
   *
   * Bug real: PDF com o texto encostado na borda. A opção "Margens" da janela
   * de impressão é do usuário e sobrescreve o `@page` — quem deixou em
   * "Nenhuma" uma vez imprime assim para sempre. Com a folha zerando o
   * próprio padding, não sobrava nada entre o texto e o corte.
   *
   * Este teste existe porque `padding: 0 !important` na impressão PARECE
   * limpeza correta: a folha imita papel na tela, então zerar soa certo. É
   * exatamente o tipo de "arrumação" que volta.
   */
  // a partir do CSS de verdade, não do comentário que o explica
  const css = comum.slice(comum.indexOf("export const CSS_IMPRESSAO"));
  const bloco = css.slice(css.indexOf(".sheet {"), css.indexOf("tr, li"));
  ok("a folha guarda a própria margem na impressão (o usuário pode zerar a do papel)",
     /padding:\s*\d+mm/.test(bloco) && !/padding:\s*0\s*!important/.test(bloco),
     bloco.replace(/\s+/g, " ").slice(0, 120));
  ok("e o @page também declara margem, para quando o navegador respeitar",
     /@page\s*\{\s*margin:\s*\d+mm/.test(comum));
  ok("e impede a linha de tabela partida entre páginas",
     /tr,\s*li\s*\{\s*page-break-inside:\s*avoid/.test(comum));

  /**
   * A margem do `@page` não apaga o cabeçalho do navegador — a URL e a data
   * no pé de cada página saem assim mesmo, num laudo com a marca do
   * escritório. Só a caixinha do usuário apaga, e ninguém desmarca uma opção
   * que não sabe que existe.
   */
  const botao = fs.readFileSync(path.join(RAIZ, "components/BotaoImprimir.tsx"), "utf8");
  ok("o botão de PDF ensina a desmarcar cabeçalhos e rodapés",
     /Cabeçalhos e rodapés/.test(botao) && /Salvar como PDF/.test(botao));
  ok("e a avisar sobre a opção de margens, que é a que corta o texto",
     /Margens/.test(botao));
}

/* =========================== 1e. TIRAR EMPRESA DA FILA TEM VOLTA ======== */
secao("Arquivar — a saída e o caminho de volta");
{
  /**
   * Arquivar sem tela de arquivadas é sumiço: a única tela que sabe
   * desarquivar é o dossiê, e o dossiê se abre a partir da fila — de onde a
   * empresa acabou de sair.
   */
  const dossie = fs.readFileSync(path.join(RAIZ, "app/api/dossie/route.ts"), "utf8");
  ok("o dossiê abre empresa arquivada (senão arquivar não tem volta)",
     !/\.is\("arquivada_em", null\)/.test(dossie) && /arquivada_em/.test(dossie));

  const fila = fs.readFileSync(path.join(RAIZ, "app/painel/page.tsx"), "utf8");
  ok("mas a FILA continua escondendo as arquivadas",
     /\.is\("arquivada_em", null\)/.test(fila));

  ok("existe a tela que lista as arquivadas",
     fs.existsSync(path.join(RAIZ, "app/painel/arquivadas/page.tsx")));

  const nav = fs.readFileSync(path.join(RAIZ, "lib/nav.ts"), "utf8");
  ok("e ela é alcançável pelo menu", /\/painel\/arquivadas/.test(nav));
}


/* ================================= 1f. O MENU NÃO PODE REGREDIR ========= */
secao("Menu — a estrutura que já foi desfeita sem querer");
{
  /**
   * Esta estrutura foi decidida, desfeita numa reorganização e redecidida.
   * Nada aqui quebra build: um item de menu que reaparece no lugar errado só
   * é percebido por quem usa o produto todo dia — e aí já foi ao ar.
   */
  const nav = fs.readFileSync(path.join(RAIZ, "lib/nav.ts"), "utf8");
  const bloco = (nome) => {
    const i = nav.indexOf(`export const ${nome}`);
    if (i < 0) return "";
    return nav.slice(i, nav.indexOf("];", i));
  };

  ok("Reforma e Curso andam juntos (o que a pessoa quer APRENDER)",
     /painel\/reforma/.test(bloco("ABAS_APRENDER")) && /"\/curso"/.test(bloco("ABAS_APRENDER")));
  ok("Ajuda e chamados andam juntos (o que ela quer RESOLVER)",
     /painel\/ajuda/.test(bloco("ABAS_AJUDA")) && /painel\/chamados/.test(bloco("ABAS_AJUDA")));
  ok("e as duas duplas não se misturam",
     !/painel\/reforma/.test(bloco("ABAS_AJUDA")) && !/painel\/chamados/.test(bloco("ABAS_APRENDER")));

  ok("o comparativo de regimes tem porta própria, fora da empresa",
     fs.existsSync(path.join(RAIZ, "app/painel/estudos/page.tsx")) &&
     /painel\/estudos/.test(bloco("ABAS_ESTUDOS")));
  ok("e divide a faixa com a abertura",
     /painel\/abertura/.test(bloco("ABAS_ESTUDOS")));

  /**
   * A área de plataforma é só do superadmin. Seis links dela no menu lateral
   * dobravam o menu de quem trabalha na carteira todo dia.
   */
  const plataforma = nav.slice(nav.indexOf("export const NAV_PLATAFORMA"), nav.indexOf("export const ABAS_ESCRITORIO"));
  const itensPlataforma = (plataforma.match(/href:/g) || []).length;
  ok("Plataforma é UM item de menu, com o resto dentro da página",
     itensPlataforma === 1, `${itensPlataforma} itens no menu`);

  const abasNegocio = fs.readFileSync(path.join(RAIZ, "components/NegocioAbas.tsx"), "utf8");
  ok("e a faixa de abas do Negócio não é uma segunda lista escrita à mão",
     abasNegocio.includes("ABAS_NEGOCIO") && !/const ABAS = \[/.test(abasNegocio));

  /* A trava "a tela de Planos não carrega as abas de Configurações/Equipe/
     Indique" saiu com a página, em 04/12/2026 (A2). O terceiro atalho do
     celular, que era "Planos", virou "Estudos" — a tela do instrumento. */
  const atalhos = fs.readFileSync(path.join(RAIZ, "lib/nav.ts"), "utf8");
  ok("nenhum item de menu aponta para uma tela que deixou de existir",
     !/painel\/planos|negocio\/cobrancas|negocio\/planos/.test(atalhos), atalhos.length);
}


/* ============================ 1g. O CAMINHO DO DINHEIRO NÃO PODE CALAR == */
secao("Contratação — o clique que não fazia nada");
{


  /**
   * ═════════════════════════════════════════════════════════════════════════
   * A FILA DE E-MAILS QUE NÃO ANDAVA.
   *
   * "e-mails proativos que nunca saem de próximos disparos": escritório sem
   * NENHUM usuário planeja e-mail em toda execução, não tem destinatário, e
   * volta amanhã igual. Eram 6 de 16 na base real. Misturados na mesma lista,
   * faziam o motor parecer quebrado.
   * ═════════════════════════════════════════════════════════════════════════
   */
  const telaEmails = fs.readFileSync(path.join(RAIZ, "app/painel/negocio/emails/page.tsx"), "utf8");
  /* olhar só por "separarFila" casava com a LINHA DO IMPORT e passava mesmo
     com a chamada trocada por `const sairao = previsao` — o defeito exato que
     a quebra proposital introduziu. A checagem é na chamada. */
  ok("a fila separa o que vai sair do que está travado sem destinatário",
     /=\s*separarFila\(previsao\)/.test(telaEmails) && /travados\.length/.test(telaEmails),
     (telaEmails.match(/const .*sairao.*=.*/) || ["não achei a chamada"])[0]);
  ok("e a contagem por grupo conta só o que REALMENTE sai",
     /for \(const p of sairao\)/.test(telaEmails));
  ok("o escritório órfão vira ação na fila do negócio, com conserto",
     /Escritório sem usuário/.test(fs.readFileSync(path.join(RAIZ, "lib/negocio.ts"), "utf8")));

  /* sem batimento, "o motor não rodou" e "rodou e não tinha nada" são
     indistinguíveis — e foi assim que a fila ficou dias parecendo entupida */
  /**
   * O CORPO DO CRON MUDOU DE ARQUIVO em 05/08/2026, e estas duas guardas
   * quebraram — o que é o comportamento certo delas.
   *
   * O que rodava dentro da rota foi para `lib/cron-negocio.ts`, porque agora
   * existem dois gatilhos: o Vercel Cron e o botão do painel. Enquanto eram
   * códigos diferentes, apertar o botão para reproduzir um problema do cron
   * reproduzia outra coisa — o botão só chamava as réguas.
   *
   * As guardas passam a ler o módulo, e ganharam uma terceira: a rota TEM de
   * delegar. Sem ela, alguém reimplementa o corpo na rota e os dois caminhos
   * divergem de novo, em silêncio.
   */
  const cronRota = fs.readFileSync(path.join(RAIZ, "app/api/cron/negocio/route.ts"), "utf8");
  const cron = fs.readFileSync(path.join(RAIZ, "lib/cron-negocio.ts"), "utf8");
  ok("cada execução do motor deixa um batimento", /reguas_execucao/.test(cron));
  ok("a rota do cron DELEGA para o módulo, em vez de ter cópia do corpo",
     /rodarCronNegocio\(/.test(cronRota) && !/executarReguas/.test(cronRota));
  ok("e o painel chama a MESMA função (um gatilho a mais, não um caminho a mais)",
     /rodarCronNegocio/.test(fs.readFileSync(path.join(RAIZ, "app/api/negocio/route.ts"), "utf8")));
  ok("e a tela mostra quando ele rodou pela última vez", /ultimaExec/.test(telaEmails));

  /**
   * ═════════════════════════════════════════════════════════════════════════
   * O CRON PRECISA CONSEGUIR LER A BASE — o bug mais caro desta sequência.
   *
   * `negocio_escritorios()` é SECURITY DEFINER e exigia superadmin. O cron usa
   * a service role, para quem `auth.uid()` é NULL: a função levantava
   * "acesso restrito". O erro era descartado (a linha desestruturava só o
   * `data`), a lista vinha vazia, e a resposta era {"planejados":0,"erros":[]}
   * — indistinguível de um dia sem nada a fazer. Dias mudos com a tela
   * mostrando 16 na fila, porque LÁ quem chama é a sessão do superadmin.
   * ═════════════════════════════════════════════════════════════════════════
   */
  const mig42 = path.join(RAIZ, "supabase/migrations/0042_cron_le_escritorios.sql");
  ok("existe a migration que deixa a service role ler os escritórios", fs.existsSync(mig42));
  if (fs.existsSync(mig42)) {
    const sql = fs.readFileSync(mig42, "utf8");
    /* A VARREDURA IGNORA COMENTÁRIOS, e isso não é detalhe: esta migration
       EXPLICA o bug em prosa, citando "service_role" e "current_user" no
       texto. Olhando o arquivo inteiro, a guarda passava mesmo com a
       liberação removida do código — porque a explicação continuava lá. */
    const codigo = sql.replace(/^\s*--.*$/gm, "");
    ok("a guarda nova aceita superadmin E service role",
       /= 'service_role'/.test(codigo) && /is_superadmin/.test(codigo),
       (codigo.match(/return[^;]*service_role[^;]*/) || ["não achei a liberação"])[0].trim());
    /* current_user dentro de SECURITY DEFINER é o DONO da função, não quem
       chamou: checar por ali daria "postgres" para todo mundo e liberaria geral */
    ok("...e não usa current_user, que mentiria dentro de SECURITY DEFINER",
       !/current_user/.test(codigo));
    ok("e a RPC de escritórios passou a usar a guarda nova",
       /negocio_escritorios[\s\S]*e_plataforma\(\)/.test(sql));
  }

  /**
   * ═════════════════════════════════════════════════════════════════════════
   * A TELA DE CONTAS PRECISA ENXERGAR AS CONTAS.
   *
   * Ela lê `tenants` pelo cliente do navegador, sujeita à RLS — e `tenants`
   * tinha UMA política: `id = tenant_atual()`. Uma linha, a própria. Era a
   * única tabela de plataforma sem política de gestor: faturas, chamados,
   * indicacoes, nps, ajuda, curso e assistente já tinham.
   * ═════════════════════════════════════════════════════════════════════════
   */
  const mig43 = path.join(RAIZ, "supabase/migrations/0043_contas_da_plataforma.sql");
  ok("existe a migration que deixa a plataforma ver todos os escritórios", fs.existsSync(mig43));
  if (fs.existsSync(mig43)) {
    const sql43 = fs.readFileSync(mig43, "utf8").replace(/^\s*--.*$/gm, "");
    ok("a política nova é sobre tenants e usa a guarda de plataforma",
       /on public\.tenants/.test(sql43) && /e_plataforma\(\)/.test(sql43));
    /* `tenants` é a raiz do grafo e as FK descem em CASCADE: um delete
       acidental na tela de administração apagaria a operação de um cliente */
    ok("...e NÃO concede delete (as FK descem em cascade)",
       !/for all/i.test(sql43) && !/for delete/i.test(sql43),
       (sql43.match(/for (all|delete)/i) || ["ok"])[0]);
  }

  /* A tela de Contas virou server component em 05/08/2026 e a gravação foi
     para `components/ContaLinha.tsx` — esta guarda seguiu o código, como a do
     cron. RLS que recusa escrita não devolve erro: devolve ZERO LINHAS. Sem
     pedir a linha de volta, a tela diz "salvo" tendo salvo nada. */
  const telaContas = fs.readFileSync(path.join(RAIZ, "components/ContaLinha.tsx"), "utf8");
  ok("a tela de contas confirma a gravação pedindo a linha de volta",
     /\.update\(campos\)[\s\S]{0,120}\.select\("id"\)/.test(telaContas) &&
     /!data\?\.length/.test(telaContas));
  /* e a tela é UMA: a de cobranças não pode voltar a editar assinatura por

  /**
   * ═════════════════════════════════════════════════════════════════════════
   * A VARREDURA DE 04/08 — quatro defeitos que mandavam e-mail errado ou
   * perdiam dinheiro, cada um com sua guarda.
   * ═════════════════════════════════════════════════════════════════════════
   */
  {
    const rgc = fs.readFileSync(path.join(RAIZ, "lib/reguas.ts"), "utf8");

    /* o map de carregarContexto esquecia `termos`, e a régua "laudo sem termo"
       ia para quem tinha TODOS os termos — de novo a cada laudo novo */
    const iMap = rgc.indexOf("})) as EscritorioRegua[]");
    const mapa = iMap < 0 ? "" : rgc.slice(Math.max(0, iMap - 1600), iMap);
    ok("o contexto das réguas copia `termos` da RPC",
       /termos:\s*Number\(/.test(mapa), "o map não copia termos");
    ok("...e também is_teste / emails_optout, que decidem quem NÃO recebe",
       /is_teste:/.test(mapa) && /emails_optout:/.test(mapa));

    /* a chave-mestra não pode falhar aberta */
    ok("erro ao ler a config PARA o motor (senão as réguas religam sozinhas)",
       /cfgErro/.test(rgc) && /não consegui ler a configuração/.test(rgc));

    /* a escada de cobrança dependia de um vencimento que ninguém gravava */
  }

  {
    const ng = fs.readFileSync(path.join(RAIZ, "app/api/negocio/route.ts"), "utf8");
    /* a tela manda o objeto de config inteiro com um `base` congelado: sem
       merge no servidor, ajustar um campo religava as réguas desligadas */
  }

  {
    const aj = fs.readFileSync(path.join(RAIZ, "app/painel/negocio/ajuda/page.tsx"), "utf8");
    /* coluna que o formulário grava tem que ser coluna que o formulário leu */
    const sel = (aj.match(/\.select\("id, slug[^"]*"\)/) || [""])[0];
    ok("o editor de ajuda LÊ tipo e destaque antes de gravá-los",
       /tipo/.test(sel) && /destaque/.test(sel), sel || "não achei o select");
    ok("e publicado_em só é gravado na PRIMEIRA publicação",
       /!jaPublicadoEm \? \{ publicado_em/.test(aj));

    const ncalc = fs.readFileSync(path.join(RAIZ, "lib/negocio.ts"), "utf8");
    ok("MRR em risco não conta o mesmo escritório duas vezes", /emRisco\.set\(e\.id, e\)/.test(ncalc));
    /* procurar só pelo nome da variável passava com a CONTA revertida: a
       declaração continuava lá, sem ninguém usar. A checagem é na expressão. */
    ok("a conversão do funil não passa de 100%",
       /const conversao = comLaudo \? Math\.round\(\(provaramEPagaram \/ comLaudo\)/.test(ncalc),
       (ncalc.match(/const conversao = [^;]*/) || ["não achei a conta"])[0]);
    ok("e o painel avisa quando um número zerou por falha de leitura",
       /avisos\.push/.test(ncalc));

    const calc2 = fs.readFileSync(path.join(RAIZ, "lib/negocio-calc.ts"), "utf8");
    /* o mês em UTC zerava o caixa depois das 21h do dia 31 */
    ok("o mês do caixa é o do calendário brasileiro",
       /export function mesBr/.test(calc2) && !/hoje\.toISOString\(\)\.slice\(0, 7\)/.test(calc2));
  }

  {
    const rg2 = fs.readFileSync(path.join(RAIZ, "lib/reguas.ts"), "utf8");
    /* degrau desligado não pode bloquear os de baixo */
    ok("a escada de cobrança só considera degrau LIGADO",
       /\.filter\(\(\[chave\]\) => !!regras\[chave\]\)/.test(rg2));
    /* a régua cobre um período; a chave por fase mandava dois e-mails iguais */
    ok("o pós-janela é um toque só, não um por fase",
       /`pos_janela_revisao:\$\{e\.id\}`/.test(rg2));
    /* aviso de vencimento pressupõe que já houve tempo de pagar */
    ok("o pré-vencimento não sai na rodada em que a cobrança nasce",
       /!geradaSaiAgora/.test(rg2));
    /* o corte de cota caía sempre nos mesmos, e em quem nem podia receber */
    ok("o limite por execução corta quem VAI sair, não quem está travado",
       /out\.filter\(\(x\) => !!x\.para\)\.slice\(0, teto\)/.test(rg2));
    ok("e as vencidas são apuradas pelo dia do Brasil",
       /America\/Sao_Paulo/.test(rg2.slice(rg2.indexOf("export async function vencidasPendentes"))));


    /* TRÊS TRAVAS SAÍRAM DAQUI em 04/12/2026 (A2), e uma delas merece nota
       porque o defeito que ela documentava é geral:

         "o destaque só é limpo depois de confirmar que o plano existe"

       Ela comparava `indexOf(A) < indexOf(B)` para cravar ORDEM no código. Só
       que `indexOf` de algo que não existe é -1, e -1 é menor que tudo: a
       asserção passava justamente quando a checagem era REMOVIDA. O conserto
       foi exigir `>= 0` nos dois antes de comparar.

       As três liam `criar_plano` e `salvar_plano`, que saíram com a cobrança.
       O erro de -1 continua valendo para qualquer trava de ordem escrita
       assim — é o motivo de registrar aqui em vez de deixar sumir no diff. */

  }

  /**
   * ═════════════════════════════════════════════════════════════════════════
   * O AVISO AO CONTATIA — a costura que era manual.
   *
   * Sem ele, quem cria conta na terça recebe "você conhece o Enquadria?" na
   * quarta, porque continua na cadência de prospecção até alguém aplicar a tag
   * à mão. As guardas abaixo protegem as três propriedades que fazem isto
   * poder existir num caminho crítico.
   * ═════════════════════════════════════════════════════════════════════════
   */
  {
    const ct = fs.readFileSync(path.join(RAIZ, "lib/contatia.ts"), "utf8");

    /* o segredo não pode trafegar: assina-se `timestamp.corpo` */
    ok("o aviso é assinado com HMAC sobre timestamp+corpo",
       /createHmac\("sha256", segredo\)/.test(ct) && /\$\{ts\}\.\$\{corpo\}/.test(ct));
    /* sem timeout, um CRM lento vira espera na cara de quem confirmou o e-mail */
    ok("...com timeout, para não segurar o cadastro", /AbortController/.test(ct) && /TIMEOUT_MS/.test(ct));
    /* a função NÃO pode lançar: ela roda no meio do login */
    ok("...e nunca lança: devolve o motivo em vez de estourar",
       /catch \(e\)/.test(ct) && !/throw /.test(ct));

    const cb = fs.readFileSync(path.join(RAIZ, "app/auth/callback/route.ts"), "utf8");
    ok("o cadastro ativo é avisado na confirmação do e-mail",
       /avisarContatia/.test(cb) && /cadastro_ativo/.test(cb));
    /* a chave é o TENANT: clicar duas vezes no link de confirmação não pode
       inscrever a pessoa duas vezes na cadência do outro lado */
    ok("...com chave idempotente por escritório",
       /chaveDe\("cadastro_ativo", tenantId \?\? user\.id\)/.test(cb));
    /* falha do CRM não pode impedir alguém de entrar no produto */
    /* 08/08/2026: a versão anterior media a DISTÂNCIA em caracteres entre o
       `try {` e o `avisarContatia` (900 no máximo). Isso não testava a
       propriedade — testava o tamanho do bloco: acrescentar qualquer coisa
       dentro do mesmo try quebrava o teste sem que nada tivesse piorado. Agora
       o bloco é extraído e a pergunta é a certa: a chamada está DENTRO dele? */
    const blocoTry = cb.slice(cb.indexOf("try {"), cb.lastIndexOf("} catch"));
    ok("...dentro de try/catch, sem segurar o redirecionamento",
       blocoTry.includes("avisarContatia") && /\} catch/.test(cb));


    const ng3 = fs.readFileSync(path.join(RAIZ, "app/api/negocio/route.ts"), "utf8");
    ok("existe reprocesso para quem se cadastrou antes do webhook",
       /case "avisar_contatia"/.test(ng3));
    /* conta de teste marcada no painel não pode entrar no CRM */
    ok("...que respeita is_teste e pula escritório sem usuário",
       /if \(t\.is_teste\)/.test(ng3) && /if \(!email\)/.test(ng3));
  }

  const rg = fs.readFileSync(path.join(RAIZ, "lib/reguas.ts"), "utf8");
  /* olhar por "error" no arquivo inteiro casaria com qualquer coisa: a
     checagem é na desestruturação da RPC, que era exatamente o que faltava */
  ok("o contexto das réguas LÊ o erro da RPC em vez de descartá-lo",
     /\{ data: escRaw, error: escErro \}/.test(rg),
     (rg.match(/const \[\{ data: escRaw[^\]]*/) || ["não achei a leitura"])[0].slice(0, 90));
  ok("e fonte quebrada não vira fila vazia silenciosa",
     /if \(ctx\.erro\)/.test(rg) && /erros: \[ctx\.erro\]/.test(rg));
  ok("o cron não relata 0 planejados sem dizer nada",
     /planejados === 0 && !r\.erros\.length/.test(cron));
}

/* ============================================== 2. A MASSA NO PARSER ==== */
secao("Massa de empresas no parser do app");
const GOLDEN_IMPORT = { lidas: 47, importadas: 45, duplicadas: 1, descartadas: 1 };
const GOLDEN_FAIXAS = { A: 23, B: 6, C: 1, D: 9, MEI: 2, FORA: 4 };

if (!fs.existsSync(CSV)) {
  ambiente("massa de empresas no parser", CSV);
} else {
  const r = csvlib.parsearCarteira(fs.readFileSync(CSV, "utf8"));
  ok(`lê ${GOLDEN_IMPORT.lidas} linhas`, r.total_lidas === GOLDEN_IMPORT.lidas, r.total_lidas);
  ok(`importa ${GOLDEN_IMPORT.importadas}`, r.linhas.length === GOLDEN_IMPORT.importadas, r.linhas.length);
  ok(`acha ${GOLDEN_IMPORT.duplicadas} duplicada`, r.duplicadas === GOLDEN_IMPORT.duplicadas, r.duplicadas);
  ok(`descarta ${GOLDEN_IMPORT.descartadas}`, r.descartadas === GOLDEN_IMPORT.descartadas, r.descartadas);

  const email = r.linhas.find((l) => l.razao_social.includes("Formato Estranho"));
  ok("e-mail inválido NÃO é gravado", email && !email.contato_email, email?.contato_email);
  ok("RBT12 escrito como moeda vira número", email?.rbt12 === 1850000, email?.rbt12);
  const semNome = r.linhas.find((l) => l.razao_social === "(sem razão social)");
  ok("linha sem razão social entra com rótulo", !!semNome);
  const faixaTxt = r.linhas.find((l) => l.razao_social.includes("Faixa Textual"));
  ok("faturamento em faixa textual não vira RBT12", faixaTxt && faixaTxt.rbt12 === undefined, faixaTxt?.rbt12);

  const dist = {};
  for (const l of r.linhas) {
    const t = triagem.triar({
      cnpj: l.cnpj, razao_social: l.razao_social, cnae_principal: l.cnae_principal,
      porte: l.porte, situacao: l.situacao, regime: l.regime,
      faturamento_faixa: l.faturamento_faixa,
    });
    dist[t.faixa] = (dist[t.faixa] || 0) + 1;
  }
  for (const [f, n] of Object.entries(GOLDEN_FAIXAS)) {
    ok(`triagem: faixa ${f} = ${n}`, dist[f] === n, dist[f]);
  }
  ok("prioridade máxima na de faixa textual",
     triagem.triar({ cnpj: faixaTxt?.cnpj ?? "", razao_social: "x", cnae_principal: "4639-7/01",
                     porte: "EPP", situacao: "ATIVA", regime: "Simples Nacional",
                     faturamento_faixa: "acima de 3,6mi" }).prioridade_maxima === true);

  /* ═══ OS VALORES COMO OS SISTEMAS ESCREVEM (07/08/2026) ═══════════════════
     A primeira carteira REAL veio com o regime em sigla e a triagem jogou
     TUDO em FORA — o produto pareceu não ter lido o arquivo. E o inverso,
     silencioso: "Não" numa coluna não reconhecida deixava Presumido entrar
     na fila como optante. Estes casos são a carteira real, não a de exemplo. */
  const triaCom = (regime, extra = {}) => triagem.triar({
    cnpj: "33000167000101", razao_social: "x", cnae_principal: "2599-3/99",
    porte: "EPP", situacao: "ATIVA", regime, ...extra,
  }).faixa;
  ok("regime 'SN' é Simples (era o bug: virava FORA)", triaCom("SN") === "A", triaCom("SN"));
  ok("regime 'Sim' é Simples", triaCom("Sim") === "A", triaCom("Sim"));
  ok("regime 'Optante' é Simples", triaCom("Optante") === "A", triaCom("Optante"));
  ok("regime '1 - Simples Nacional' é Simples", triaCom("1 - Simples Nacional") === "A");
  ok("regime 'Não' é FORA (o silencioso: entrava na fila)", triaCom("Não") === "FORA", triaCom("Não"));
  ok("regime 'Não optante' é FORA — a negação vence o 'optante' contido",
     triaCom("Não optante") === "FORA", triaCom("Não optante"));
  ok("regime 'Lucro Presumido' segue FORA", triaCom("Lucro Presumido") === "FORA");
  ok("porte por extenso vira MEI", triaCom("Simples Nacional", { porte: "MICROEMPREENDEDOR INDIVIDUAL" }) === "MEI");
  ok("situação desconhecida NÃO derruba (falso-FORA é carteira sumindo)",
     triaCom("Simples Nacional", { situacao: "Habilitada" }) === "A");
  ok("situação '8 - BAIXADA' derruba", triaCom("Simples Nacional", { situacao: "8 - BAIXADA" }) === "FORA");

  /* o cabeçalho também: a coluna dos exports reais tem que cair em REGIME */
  const cab = (csv) => csvlib.parsearCarteira(csv).colunas_reconhecidas;
  const c1 = cab("CNPJ;Optante pelo Simples\n33.000.167/0001-01;Sim");
  ok("coluna 'Optante pelo Simples' cai em regime (era ignorada)", c1.regime === "Optante pelo Simples", c1);
  const c2 = cab("CNPJ;Situação Simples Nacional\n33.000.167/0001-01;Optante");
  ok("coluna 'Situação Simples Nacional' cai em REGIME, não em situação",
     c2.regime === "Situação Simples Nacional" && !c2.situacao, c2);
  const c3 = cab("CNPJ;Situação Cadastral\n33.000.167/0001-01;ATIVA");
  ok("'Situação Cadastral' continua caindo em situação", c3.situacao === "Situação Cadastral", c3);
  const c4 = cab("CNPJ;Anexo Simples\n33.000.167/0001-01;2");
  ok("'Anexo Simples' continua caindo em anexo, não em regime", c4.anexo === "Anexo Simples", c4);


}

/* ═══ A COLUNA DE ANEXO LIDA COMO REGIME (08/08/2026) ══════════════════════
   O caso que o teste acima quase pegava e não pegava: "Anexo Simples" tem 13
   caracteres e vence "simples" (7) — mas "Anexo Simples NACIONAL" contém
   "simples nacional", de 16, e 16 vence 13. A coluna com os valores 1..5 ia
   para REGIME, `leRegime("3")` devolvia "fora", e toda empresa de Anexo II a
   V sumia da fila rotulada "Empresa já fora do Simples". Em silêncio: a rede
   do importador só acende acima de 55% de FORA, e o Anexo I continuava
   entrando como optante, segurando o total abaixo do corte.
   É o defeito mais caro que este produto pode ter — acontece no primeiro
   contato, com a carteira real, e o contador conclui que o produto não leu o
   arquivo dele. Duas travas: o mapeamento da coluna e a leitura do valor. */
/* helper próprio: estes casos rodam SEMPRE, inclusive em máquina sem o CSV de
   conferência. O defeito que eles guardam é caro demais para ficar atrás de um
   arquivo que pode não estar lá — foi assim que ele passou despercebido. */
const cabecalhoDe = (csv) => csvlib.parsearCarteira(csv).colunas_reconhecidas;

const c5 = cabecalhoDe("CNPJ;Anexo Simples Nacional\n33.000.167/0001-01;3");
ok("'Anexo Simples Nacional' cai em ANEXO, não em regime (a carteira sumia)",
   c5.anexo === "Anexo Simples Nacional" && !c5.regime, c5);
const c6 = cabecalhoDe("CNPJ;ANEXO DO SIMPLES NACIONAL\n33.000.167/0001-01;5");
ok("qualquer cabeçalho que comece com 'anexo' é anexo", c6.anexo === "ANEXO DO SIMPLES NACIONAL", c6);

const linhaAnexo = csvlib.parsearCarteira(
  "CNPJ;Razao Social;Anexo Simples Nacional;CNAE\n33.000.167/0001-01;ACME;3;2599399"
).linhas[0];
ok("...e o valor vira o anexo da empresa", linhaAnexo.anexo === 3, linhaAnexo.anexo);
ok("...com o regime intocado, para a triagem decidir pelo CNAE",
   linhaAnexo.regime === undefined, linhaAnexo.regime);
ok("...e a empresa entra na fila em vez de sumir",
   triagem.triar(linhaAnexo).faixa === "A", triagem.triar(linhaAnexo).faixa);

/* a segunda trava: dígito sozinho é anexo, não regime — "não sei" segue pela
   triagem por CNAE, "fora" some da tela */
ok("leRegime('3') é 'não sei', não 'fora'", triagem.leRegime("3") === null, triagem.leRegime("3"));
ok("leRegime('1') idem — sem inventar que é optante", triagem.leRegime("1") === null);
ok("mas '1 - Simples Nacional' continua sendo Simples",
   triagem.leRegime("1 - Simples Nacional") === "simples");

/* o anexo em romano vinha do export e virava NaN, caindo no chute por CNAE */
ok("parseAnexo lê romano", csvlib.parseAnexo("Anexo III") === 3, csvlib.parseAnexo("Anexo III"));
ok("parseAnexo lê 'ANEXO V'", csvlib.parseAnexo("ANEXO V") === 5, csvlib.parseAnexo("ANEXO V"));
ok("parseAnexo lê dígito", csvlib.parseAnexo("2") === 2);
ok("parseAnexo recusa lixo", csvlib.parseAnexo("x") === undefined);
ok("parseAnexo recusa fora da faixa 1..5", csvlib.parseAnexo("9") === undefined);

/* ═══ O CSV QUE SOBROU (08/08/2026) ════════════════════════════════════════
   Cinco defeitos do mesmo tipo: o arquivo é lido, alguma coisa se perde, e
   NADA na tela conta. Os quatro primeiros grupos guardam consertos do parser;
   o último lê a tela, porque o defeito era ela contradizer o parser.

   Estes casos rodam SEMPRE, sem depender do CSV de conferência — foi debaixo
   dessa dependência que a coluna de anexo passou despercebida. ═════════════ */
secao("O CSV que sobrou: coluna trocada, linha perdida e aviso engolido");
{
  /* ── 1 · COLISÃO DE SINÔNIMO: a coluna que parece outra ─────────────────
     "Inscrição Estadual" casava `cnpj` pelo sinônimo "inscricao". Vindo ANTES
     do CNPJ no arquivo ela ficava com a vaga, todo documento era inválido, e
     como `colunas_reconhecidas.cnpj` existia o erro específico não disparava:
     o contador lia "confira os 14 dígitos" sobre documentos corretos. */
  const cIE = cabecalhoDe("Inscrição Estadual;CNPJ;Razão Social\n123456789;33.000.167/0001-01;ACME");
  ok("'Inscrição Estadual' NÃO ocupa a vaga do CNPJ, mesmo vindo antes",
     cIE.cnpj === "CNPJ", cIE);
  ok("...e a coluna vetada aparece na lista do que não usei (visível, não sumida)",
     csvlib.parsearCarteira("Inscrição Estadual;CNPJ\n123;33.000.167/0001-01")
       .colunas_ignoradas.includes("Inscrição Estadual"));
  ok("'Inscrição Municipal' também não vira CNPJ",
     cabecalhoDe("CNPJ;Inscrição Municipal\n33.000.167/0001-01;99").cnpj === "CNPJ");
  ok("e o cabeçalho 'CNPJ' continua sendo CNPJ (o veto não pode comer o certo)",
     cabecalhoDe("CNPJ\n33.000.167/0001-01").cnpj === "CNPJ");

  /* nome fantasia não tem valor jurídico e ia para a capa do laudo e do termo */
  const cNF = cabecalhoDe("CNPJ;Nome Fantasia;Razão Social\n33.000.167/0001-01;Padaria da Ana;Ana Alimentos ME");
  ok("'Nome Fantasia' não vence 'Razão Social' quando as duas existem",
     cNF.razao_social === "Razão Social", cNF);
  const soFantasia = csvlib.parsearCarteira("CNPJ;Nome Fantasia\n33.000.167/0001-01;Padaria da Ana");
  ok("...e sozinha ela também não vira razão social — o nome vem da Receita",
     !soFantasia.colunas_reconhecidas.razao_social &&
     soFantasia.linhas[0].razao_social === "(sem razão social)", soFantasia.linhas[0].razao_social);

  /* o contador do escritório virava o signatário do termo do cliente dele */
  const cCT = cabecalhoDe("CNPJ;Contador Responsável;Responsável\n33.000.167/0001-01;João;Maria");
  ok("'Contador Responsável' não vira o signatário do termo do cliente",
     cCT.contato_nome === "Responsável", cCT);
  ok("...e 'Responsável' sozinho continua sendo o contato",
     cabecalhoDe("CNPJ;Responsável\n33.000.167/0001-01;Maria").contato_nome === "Responsável");

  /* ── 2 · A LINHA DESCARTADA TEM NOME ────────────────────────────────────
     "2 descartadas" numa carteira de 300 é a mesma informação que nada: o
     contador sabe que perdeu clientes e não sabe quais nem onde corrigir. */
  const rej = csvlib.parsearCarteira(
    "CNPJ;Razão Social\n11.222.333/0001-99;Padaria Aurora\n07.526.557/0001-00;Casa Nova\n" +
    "07.526.557/0001-00;Casa Nova 2\nxxx;"
  );
  ok("a lista de rejeitadas nomeia o CNPJ com DV inválido",
     rej.rejeitadas[0].motivo === "cnpj_invalido" &&
     rej.rejeitadas[0].razao_social === "Padaria Aurora", rej.rejeitadas[0]);
  ok("...com o documento COMO VEIO no arquivo, que é como ele o acha na planilha",
     rej.rejeitadas[0].cnpj_bruto === "11.222.333/0001-99", rej.rejeitadas[0].cnpj_bruto);
  ok("...a repetida entra com o motivo 'duplicada'",
     rej.rejeitadas[1].motivo === "duplicada" && rej.rejeitadas[1].razao_social === "Casa Nova 2",
     rej.rejeitadas[1]);
  ok("...razão social vazia vira null, e não string vazia (a tela decide o rótulo)",
     rej.rejeitadas[2].razao_social === null, rej.rejeitadas[2]);
  ok("...e os contadores agregados continuam batendo com a lista",
     rej.descartadas === 2 && rej.duplicadas === 1 &&
     rej.rejeitadas.length === rej.descartadas + rej.duplicadas,
     [rej.descartadas, rej.duplicadas, rej.rejeitadas.length]);

  /* a lista tem teto; a CONTAGEM não pode ter — ela é o que vai para o banco */
  const muitas = csvlib.parsearCarteira(
    "CNPJ\n" + Array.from({ length: 60 }, (_, i) => `1122233300019${i % 10}`).join("\n")
  );
  ok("60 linhas ruins: a lista para em 50 e a contagem segue exata",
     muitas.rejeitadas.length === 50 && muitas.descartadas + muitas.duplicadas === 60,
     [muitas.rejeitadas.length, muitas.descartadas, muitas.duplicadas]);

  /* ── 3 · `parsed.errors` ERA DESCARTADO ─────────────────────────────────
     Uma aspa aberta e não fechada engole o resto do arquivo dentro de um campo
     só: o parse termina sem lançar nada, a carteira de 300 chega com 1, e a
     tela comemora. O aviso do papaparse existia e ninguém lia. */
  const aspas = csvlib.parsearCarteira(
    'CNPJ;Razão Social\n33.000.167/0001-01;"Padaria Aurora\n07.526.557/0001-00;Casa Nova\n22.333.444/0001-81;Vale Verde'
  );
  ok("aspas abertas: o arquivo trunca e agora a tela tem o que dizer",
     aspas.linhas.length === 1 && aspas.erros_leitura.length === 1,
     [aspas.linhas.length, aspas.erros_leitura]);
  ok("...o aviso está em português e cita a linha do ARQUIVO, não o índice",
     /^Linha 2: /.test(aspas.erros_leitura[0]) && /aspas/.test(aspas.erros_leitura[0]),
     aspas.erros_leitura[0]);
  ok("...e não sobrou inglês do papaparse",
     !/quoted|field|delimiter/i.test(aspas.erros_leitura[0]), aspas.erros_leitura[0]);
  const sobra = csvlib.parsearCarteira("CNPJ,Razão Social\n33.000.167/0001-01,ACME,sobra\n07.526.557/0001-00,Casa Nova");
  ok("linha com mais colunas que o cabeçalho também é relatada, com a linha",
     /^Linha 2: .*colunas/.test(sobra.erros_leitura[0] ?? ""), sobra.erros_leitura);
  ok("arquivo bem formado não inventa aviso nenhum",
     csvlib.parsearCarteira("CNPJ;Razão Social\n33.000.167/0001-01;ACME").erros_leitura.length === 0);

  /* ── 4 · RBT12 ABAIXO DE MIL, RECUSADO EM SILÊNCIO ──────────────────────
     A regra do parser NÃO muda: sem o corte de R$ 1.000, o "3" de uma coluna
     de faixa viraria receita. O que faltava era a tela distinguir "o arquivo
     não tem RBT12" de "o arquivo tem e eu recusei todos". */
  ok("parseValorBRL('480') segue recusado — a regra não foi afrouxada",
     csvlib.parseValorBRL("480") === undefined, csvlib.parseValorBRL("480"));
  ok("parseValorBRL('480000') segue aceito", csvlib.parseValorBRL("480000") === 480000);
  ok("parseValorBRL('1.200.000,00') segue aceito", csvlib.parseValorBRL("1.200.000,00") === 1200000);
  ok("pareceValorEmMilhares reconhece o número pequeno", csvlib.pareceValorEmMilhares("480") === true);
  ok("...e não confunde faixa textual com valor em milhares",
     csvlib.pareceValorEmMilhares("acima de 3,6mi") === false);
  const mil = csvlib.parsearCarteira("CNPJ;RBT12\n33.000.167/0001-01;480\n07.526.557/0001-00;220");
  ok("planilha em milhares: nenhum RBT12 aceito, e a tela sabe por quê",
     mil.rbt12_recusados === 2 && mil.rbt12_em_milhares === 2 &&
     mil.linhas.every((l) => l.rbt12 === undefined),
     [mil.rbt12_recusados, mil.rbt12_em_milhares]);
  const faixa = csvlib.parsearCarteira("CNPJ;Faturamento\n33.000.167/0001-01;acima de 3,6mi");
  ok("faixa textual conta como recusada, mas NÃO como milhares",
     faixa.rbt12_recusados === 1 && faixa.rbt12_em_milhares === 0,
     [faixa.rbt12_recusados, faixa.rbt12_em_milhares]);
  ok("RBT12 de verdade não acusa nada",
     csvlib.parsearCarteira("CNPJ;RBT12\n33.000.167/0001-01;480000").rbt12_recusados === 0);

  /* ── 5 · A TELA CONTRADIZIA O PARSER ────────────────────────────────────
     Ela dizia "Só o CNPJ é obrigatório" e, seis linhas acima, marcava a razão
     social como essencial: chip vermelho e rodapé no plural. O parser nunca
     barrou a falta do nome. Vermelho gasto em campo opcional ensina a ignorar
     vermelho — inclusive o do CNPJ, que barra de verdade. */
  const imp = fs.readFileSync(path.join(RAIZ, "components/Importador.tsx"), "utf8");
  ok("só o CNPJ é marcado como essencial na tabela de campos",
     (imp.match(/essencial: true/g) || []).length === 1,
     (imp.match(/essencial: true/g) || []).length);
  ok("a razão social não é mais campo essencial",
     !/chave: "razao_social"[^\n]*essencial/.test(imp));
  ok("o rodapé da tabela fala de UM obrigatório", /\* o único obrigatório/.test(imp));
  ok("e a frase de sempre continua dizendo a mesma coisa",
     /Só o CNPJ é obrigatório/.test(imp));

  /* a tela precisa MOSTRAR o que o parser passou a devolver, senão o conserto
     morre na metade do caminho */
  ok("a tela lista quem ficou de fora", /parse\.rejeitadas/.test(imp) && /MOTIVO_REJEICAO/.test(imp));
  ok("a tela mostra os avisos de leitura do arquivo", /parse\.erros_leitura/.test(imp));
  ok("a tela explica o RBT12 recusado em bloco e sugere os milhares",
     /rbt12_recusados/.test(imp) && /milhares/.test(imp));
}

/* ══ A ABA SEGUE A AÇÃO, E A TELA DIZ O QUE FAZER (07/08/2026) ═════════════
   "Confirmar premissas" abria o Dossiê quando a gaveta já estava aberta:
   `useState(abaInicial)` lê a prop uma vez, e a gaveta não desmonta entre um
   clique e outro. O contador via a ficha, não o formulário — e concluía que
   não havia o que analisar. ══════════════════════════════════════════════ */
secao("Primeiro acesso da empresa: a aba certa e a instrução certa");
{
  const painel = fs.readFileSync(path.join(RAIZ, "components/PainelEmpresa.tsx"), "utf8");
  ok("a aba sincroniza quando a ação muda de destino",
     /useEffect\(\s*\(\)\s*=>\s*\{\s*setAba\(abaInicial\);?\s*\}\s*,\s*\[abaInicial\]\)/.test(painel));

  const cock = fs.readFileSync(path.join(RAIZ, "components/Cockpit.tsx"), "utf8");
  /* 08/08/2026: a regra saiu do ternário escrito no Cockpit e virou o mapa
     `DESTINO_DA_ACAO`, em lib/cockpit.ts — a mesma fonte que a Trilha lê. Havia
     TRÊS cópias da mesma decisão (Cockpit, Trilha e um `ACAO_ABRE_GAVETA` sem
     nenhum importador, que declarava o oposto das outras duas). Este teste
     passa a conferir o mapa, que é o que agora governa o clique. */
  ok("a ação de confirmar/analisar abre a ANÁLISE, não o dossiê",
     cockLib.DESTINO_DA_ACAO.confirmar.aba === "decisao" &&
     cockLib.DESTINO_DA_ACAO.analisar.aba === "decisao",
     cockLib.DESTINO_DA_ACAO.confirmar);
  ok("...e 'cadastrar contato' abre o DOSSIÊ, que é onde o dado que falta mora",
     cockLib.DESTINO_DA_ACAO.contato.aba === "dossie", cockLib.DESTINO_DA_ACAO.contato);
  ok("sem trabalho pendente não há destino — o botão fica apagado",
     cockLib.DESTINO_DA_ACAO.pronto.tipo === "nenhum" &&
     cockLib.DESTINO_DA_ACAO.fora.tipo === "nenhum");
  ok("o Cockpit LÊ o mapa em vez de reescrever a regra",
     /DESTINO_DA_ACAO\[l\.acao\]/.test(cock));
  /* ESTE TESTE MEDIA A LINHA, NÃO A REGRA — reescrito em 10/08/2026.
     Ele exigia o texto exato `aba: l.analise_id ? "dossie" : "decisao"`. Quando
     o clique ganhou um terceiro destino (a aba dos pontos da Reforma, quando a
     fila está filtrada por eles), o teste quebrou sem que nada piorasse: a
     regra antiga continua valendo, só deixou de caber numa linha. Agora ele
     recorta o handler do nome e confere os TRÊS destinos — o que é uma trava
     mais forte, não mais fraca. */
  const iNome = cock.indexOf('className="min-w-0 flex-1 text-left');
  const cliqueNome = iNome > 0 ? cock.slice(Math.max(0, iNome - 900), iNome) : "";
  ok("clicar no nome de empresa SEM análise leva ao formulário",
     /l\.analise_id[\s\S]{0,80}"dossie"[\s\S]{0,40}"decisao"/.test(cliqueNome),
     cliqueNome.slice(-220));
  ok("...e, com o filtro dos pontos da Reforma ligado, abre a aba deles",
     /reforma_pendente[\s\S]{0,120}"apontamentos"/.test(cliqueNome),
     cliqueNome.slice(-220));

  /* ═══ os apontamentos deixaram de existir em dois lugares (10/08/2026) ═══
     A tela /painel/apontamentos mostrava as MESMAS linhas, com os MESMOS três
     botões, que a ficha da empresa. Quem tratava num lugar não sabia se tinha
     tratado no outro, e o ponto voltava a aparecer. */
  ok("a tela duplicada de apontamentos não existe mais",
     !fs.existsSync(path.join(RAIZ, "app/painel/apontamentos/page.tsx")) &&
     !fs.existsSync(path.join(RAIZ, "components/PainelApontamentos.tsx")));

  const navSrc = fs.readFileSync(path.join(RAIZ, "lib/nav.ts"), "utf8");
  ok("...e nenhum menu aponta para a rota que saiu",
     !/\/painel\/apontamentos/.test(navSrc));

  /* o balanço anual morava naquela tela: some a tela, some a peça de renovação
     — e ninguém repara, porque número que ninguém procura não faz falta */
  const reformaSrc = fs.readFileSync(path.join(RAIZ, "app/painel/reforma/page.tsx"), "utf8");
  ok("o balanço 'o que a Reforma rendeu' sobreviveu, na Reforma",
     /RendimentoDaCarteira/.test(reformaSrc));

  const ficha = fs.readFileSync(path.join(RAIZ, "components/PainelEmpresa.tsx"), "utf8");
  ok("a ficha da empresa tem as quatro abas, com os apontamentos entre elas",
     /\["decisao"/.test(ficha) && /\["dossie", "Dossiê"\]/.test(ficha) &&
     /\["comparativo", "Comparativo"\]/.test(ficha) && /"apontamentos",/.test(ficha));
  ok("...e a aba mostra quantos pontos estão em aberto, sem precisar abrir",
     /Apontamentos da Reforma · \$\{pendentes\}/.test(ficha));
  /* montar só dentro da aba ativa faria o rótulo saber o número DEPOIS de
     alguém abrir a aba — ou seja, só para quem já não precisava do aviso */
  ok("...e a lista monta mesmo com a aba fechada, senão o número nunca chega",
     /aba === "apontamentos" \? "pb-4" : "hidden"/.test(ficha));

  ok("o cockpit sabe filtrar os pontos da Reforma em aberto",
     cockLib.filtrarPorEtapa(
       [{ id: "a", faixa: "A", apontamentos: 2 }, { id: "b", faixa: "A", apontamentos: 0 }],
       "reforma_pendente"
     ).length === 1);
  /* o lote só pode REGISTRAR que olhou: "não se aplica" tira a empresa do
     relatório anual e "virou serviço" põe dinheiro nele — nenhum dos dois se
     decide sem ler a norma */
  ok("o lote do cockpit marca 'tratado', e só isso",
     /status: "tratado"/.test(cock) &&
     !/status: "nao_se_aplica"/.test(cock) && !/status: "virou_servico"/.test(cock));

  const rotaApont = fs.readFileSync(path.join(RAIZ, "app/api/apontamentos/route.ts"), "utf8");
  ok("a rota resolve os pontos por empresa e só alcança o que está em aberto",
     /corpo\.empresas/.test(rotaApont) && /\.eq\("status", "novo"\)/.test(rotaApont));

  /* nem `truncate` (reticências na primeira linha) nem `line-clamp` (corte
     silencioso na segunda): razão social aparece inteira, quebrando em quantas
     linhas precisar. A trava confere as duas formas de esconder. */
  /* ═══ o que a gravação de 10/08/2026 revelou ═══════════════════════════
     Três defeitos que só apareceram quando uma carteira de teste passou pelo
     caminho inteiro: o Excel comendo o CNAE, a Receita sobrescrevendo o
     arquivo e a faixa C afirmando "baixo risco" sobre empresa desconhecida. */
  ok("CNAE que voltou do Excel como data é reconhecido",
     csvlib.pareceDataNoLugarDoCnae("08/04/4649") === true &&
     csvlib.pareceDataNoLugarDoCnae("02/02/4930") === true);
  ok("...e o CNAE de verdade NÃO é confundido com data",
     csvlib.pareceDataNoLugarDoCnae("4649-4/08") === false &&
     csvlib.pareceDataNoLugarDoCnae("2511-0/00") === false &&
     csvlib.pareceDataNoLugarDoCnae("") === false);

  const receitaLib = await import(path.join(TMP, "receita.js"));
  {
    /* a Receita COMPLETA o que falta... */
    const semCnae = receitaLib.fundir(
      { cnpj: "1", razao_social: "ALFA", cnae_principal: undefined },
      { cnae_principal: "4649-4/08", porte: "EPP" }
    );
    ok("a Receita completa o que o arquivo não trouxe",
       semCnae.cnae_principal === "4649-4/08" && semCnae.porte === "EPP");

    /* ...e NÃO troca o que o escritório declarou */
    const divs = [];
    const comCnae = receitaLib.fundir(
      { cnpj: "2", razao_social: "BETA", cnae_principal: "4649-4/08", regime: "Simples Nacional" },
      { cnae_principal: "5611-2/01", regime: "MEI" },
      divs
    );
    ok("a Receita NÃO sobrescreve o que veio no arquivo",
       comCnae.cnae_principal === "4649-4/08" && comCnae.regime === "Simples Nacional",
       comCnae);
    ok("...e a divergência é registrada, com os dois valores",
       divs.length === 2 &&
       divs.some((d) => d.campo === "regime" && d.do_arquivo === "Simples Nacional" && d.da_receita === "MEI"),
       divs);
    /* a razão social continua com a regra antiga: a do arquivo manda */
    ok("a razão social do arquivo continua vencendo a da Receita",
       receitaLib.fundir({ cnpj: "3", razao_social: "Padaria do Zé" },
                         { razao_social: "JOSE DA SILVA COMERCIO LTDA" }).razao_social === "Padaria do Zé");
  }

  ok("empresa SEM CNAE não é chamada de baixo risco",
     triagem.ROTULO_FAIXA.C === "Análise rápida" &&
     /Sem CNAE para triar/.test(triagem.triar({ cnpj: "x", razao_social: "y" }).motivo),
     triagem.triar({ cnpj: "x", razao_social: "y" }).motivo);

  const zerar = path.join(RAIZ, "app/api/dev/zerar-carteira/route.ts");
  /* a trava é o IMPORT, não a palavra: o comentário da rota cita
     `createAdminClient` justamente para explicar por que ele não está lá, e a
     primeira versão deste teste caiu nessa armadilha */
  ok("o reset da conta de teste existe e é do cliente de SESSÃO",
     fs.existsSync(zerar) &&
     /import \{ createClient \} from "@\/lib\/supabase-server"/.test(fs.readFileSync(zerar, "utf8")) &&
     !/createAdminClient\(/.test(fs.readFileSync(zerar, "utf8")));
  ok("...e exige a frase digitada e a conta declarada de demonstração",
     /APAGAR A CARTEIRA/.test(fs.readFileSync(zerar, "utf8")) &&
     /NEXT_PUBLIC_CONTA_DEMO/.test(fs.readFileSync(zerar, "utf8")));

  /* ═══ a segunda gravação quebrada (10/08/2026) ═══════════════════════════
     O roteiro mandava responder "5%" numa pergunta cujos botões são
     "nenhum · poucos · cerca de um terço · mais da metade". Não existe campo
     livre em pergunta nenhuma do formulário: o valor vem do BOTÃO. E os dois
     únicos botões sem percentual no rótulo não diziam quanto valiam — o
     contador clicava "quase todos" e o motor gravava 0,92 sem que nada na tela
     explicasse de onde vinha a "receita qualificada" da linha de baixo. */
  const formOpcoes = fs.readFileSync(path.join(RAIZ, "components/FormAnalise.tsx"), "utf8");
  ok("as opções qualitativas dizem quanto valem",
     /\["quase todos", 0\.92, "mais de 90%"\]/.test(formOpcoes) &&
     /\["poucos", 0\.15, "uns 15%"\]/.test(formOpcoes));
  /* equivalência é TEXTO e não `Math.round(v*100)`: o valor é ponto
     representativo da faixa, não medida — "92%" fingiria precisão */
  ok("...e a equivalência é declarada, não calculada do valor",
     !/Math\.round\(v \* 100\)/.test(formOpcoes));
  /* "sim"/"não" valem 1 e 0: mostrar percentual ali seria pior do que não
     mostrar nada */
  ok("...e as perguntas que não são percentuais continuam sem número",
     /\["sim", 1\], \["não", 0\]/.test(formOpcoes));
  /**
   * A ESCALA DE PREÇO VEM DO MOTOR, não escrita na tela — M5, 04/12/2026.
   *
   * O formulário tinha os quatro rótulos literais ("tem poder de preço",
   * "com esforço", "contratos travados", "não, o mercado define"), e esta
   * trava os cravava. Medido em 25.200 casos: 3 e 2 dão a MESMA saída em 100%
   * dos casos, 1 e 0 também. O contador escolhia entre quatro e o cálculo lia
   * duas — e a escolha ia gravada na análise como se fosse premissa.
   *
   * Agora as opções saem de `OPCOES_PRECO`, em lib/motor.ts, onde a divisa
   * mora. A trava passou a exigir isso: rótulo de preço escrito à mão na tela é
   * como a quinta cópia da escala nasce.
   */
  /* `semComentarios` e não filtro por prefixo de linha: a primeira versão desta
     trava acusou o COMENTÁRIO que eu havia escrito logo acima das opções, onde
     cito os quatro rótulos antigos para explicar por que saíram. Ver o cabeçalho
     da função — é o terceiro tropeço desse tipo na mesma semana. */
  const formSemC = semComentarios(formOpcoes);
  ok("as opções de preço vêm de OPCOES_PRECO, e não escritas na tela",
     /opcoes=\{OPCOES_PRECO\.map/.test(formSemC) &&
     !/tem poder de preço/.test(formSemC) &&
     !/o mercado define/.test(formSemC));

  ok("a razão social não é mais cortada na fila",
     !/truncate text-\[13\.5px\] font-semibold/.test(cock) &&
     !/line-clamp-\d[^"]*text-\[13\.5px\] font-semibold/.test(cock) &&
     /break-words text-\[13\.5px\] font-semibold/.test(cock));

  const form = fs.readFileSync(path.join(RAIZ, "components/FormAnalise.tsx"), "utf8");
  ok("premissa estimada vira TAREFA numerada, não só aviso de estado",
     /confirme antes de emitir/.test(form) && /Salve a an\u00e1lise/.test(form));
  ok("empresa sem análise nenhuma também recebe instrução",
     /semAnalise/.test(form) && /ainda n\u00e3o tem an\u00e1lise/.test(form));

  /* ═══ a terceira gravação quebrada (10/08/2026) ══════════════════════════
     Quatro defeitos numa tela só, todos do mesmo tipo: a tela contava uma
     história diferente da que o roteiro contava, e a diferença só apareceu com
     a câmera ligada. */

  /* 1 · O RBT12 CRU. Nascia `String(2400000)` e recebia dígito por dígito sem
     formatação: para saber se eram 2,4 milhões ou 24 milhões era preciso
     contar zero com o olho — num campo que TROCA A ALÍQUOTA e vira número no
     laudo. `mascaraMoeda` acumula centavos da direita para a esquerda (como
     terminal de cartão) em vez de reformatar, que jogaria o cursor para o fim
     a cada tecla e impediria corrigir o meio do número. */
  ok("a receita bruta é digitada com máscara de milhar, não como número cru",
     /mascaraMoeda\(e\.target\.value\)/.test(form) &&
     /valorDaMascara\(rbt12\)/.test(form) &&
     /moedaParaMascara\(rbt12Inicial\)/.test(form));

  /* 2 · O CAMPO DO CRESCIMENTO. Pedia medição do ano que passou; quem não tem
     o número na mão deixa em branco, e em branco o laudo perde a projeção
     inteira. Agora é expectativa declarada — e o nome do campo precisa dizer
     isso, ou vira medição fingida dentro de um documento assinado. */
  /* a negativa roda SEM os comentários: a nota que documenta a mudança cita a
     pergunta antiga entre aspas, de propósito, e um teste que confunde a
     história do defeito com o defeito obriga a apagar a história para ficar
     verde — foi o que quase aconteceu com o `createAdminClient` do reset */
  const formSemNota = form.replace(/\/\*[\s\S]*?\*\//g, "");
  ok("o campo de crescimento pede EXPECTATIVA, não medição do ano passado",
     /Expectativa de crescimento anual/.test(formSemNota) &&
     !/quanto a receita cresceu/i.test(formSemNota));
  ok("...e é isso que viaja para o servidor",
     /crescimento_esperado:/.test(form) &&
     /crescimento_esperado/.test(
       fs.readFileSync(path.join(RAIZ, "app/api/analise/route.ts"), "utf8")
     ));

  /* 3 · A ORDEM DA TELA. O botão ficava DEPOIS do resultado, e o resultado era
     calculado ao vivo: a decisão aparecia enquanto o contador ainda respondia,
     e "salvar" virava burocracia no fim de uma leitura. Invertido, a tela conta
     a história que o laudo depois afirma — você responde, você manda calcular,
     o sistema devolve. A verificação é de POSIÇÃO no arquivo, porque texto
     certo na ordem errada é exatamente o defeito. */
  {
    const posBotao = form.indexOf("Calcular e salvar a análise");
    const posResultado = form.indexOf("A decisão em uma linha");
    ok("o botão de calcular vem ANTES do resultado na tela",
       posBotao > 0 && posResultado > 0 && posBotao < posResultado,
       { posBotao, posResultado });
    ok("...e o resultado fica escondido até mandarem calcular",
       /mostrarResultado = calculou \|\| salvo/.test(form) &&
       /useState\(!semAnalise && !estimada\)/.test(form));
  }

  /* 4 · O CAMINHO "PREENCHER DIRETAMENTE". Escolher preencher e encontrar tudo
     preenchido pelo chute do CNAE é a armadilha que o roteiro existe para
     desarmar. As perguntas passam por `vis`, que devolve NaN enquanto o campo
     não foi tocado — e NaN não casa com botão nenhum. */
  {
    const comVis = (form.match(/valor=\{vis\("/g) || []).length;
    ok("todas as perguntas passam pelo filtro do modo em branco", comVis === 10, comVis);
    /* a soma derivada é o vazamento que sobra: os botões não nascem marcados,
       mas o estado por trás deles tem o padrão do sistema, e a linha
       "receita qualificada = 90% × 78,2% = 70,4%" apareceria com as três
       perguntas acima intocadas — número que ninguém respondeu, no lugar exato
       onde a tela promete que nada vem preenchido */
    ok("...e as somas derivadas não aparecem antes das parcelas",
       /!emBranco \|\| \(tocadas\.has\("b2b"\) && tocadas\.has\("qual\.fora_simples"\) && tocadas\.has\("qual\.sem_aproveitamento"\)\)/.test(form) &&
       /!emBranco \|\| \(tocadas\.has\("cred\.insumos"\) && tocadas\.has\("cred\.servicos"\) && tocadas\.has\("cred\.outros"\)\)/.test(form));
    /* CADA sub-pergunta tem chave própria. Com a chave agregada, um clique em
       "insumos" acendia as outras duas do bloco mostrando `nada` selecionado —
       resposta que ninguém deu, no modo cuja promessa é que nada vem
       preenchido. E o aviso dizia "faltam 3" com seis botões apagados. */
    ok("...e cada sub-pergunta é contada e acesa por si",
       /const CHAVES_OBRIGATORIAS = \[[^\]]*"qual\.fora_simples"[^\]]*"cred\.outros"[^\]]*\]/s.test(form) &&
       (form.match(/tocar\("(qual|cred)", "(qual|cred)\./g) || []).length === 5 &&
       !/valor=\{vis\("(qual|cred)",/.test(form));
    ok("...e o botão trava enquanto faltar resposta, para não gravar padrão como premissa",
       /const faltamResponder = emBranco/.test(form) &&
       /disabled=\{salvando \|\| \(segregar && !fechado\) \|\| faltamResponder > 0\}/.test(form));
  }

  /* 5 · O EM BRANCO SÓ VALE ANTES DE SALVAR. `caminhoPremissas` é estado de
     tela e sobrevive ao salvamento; sem a guarda, quem escolhesse "preencher
     diretamente" e salvasse veria a própria análise recém-gravada em branco de
     novo — a tela apagando o trabalho que ela acabou de aceitar. */
  ok("o formulário em branco só é oferecido enquanto não há análise do contador",
     /emBranco=\{caminhoPremissas === "direto" && \(!a \|\| estimada\)\}/.test(painel));
  ok("...e cada porta do roteiro tem um destino para onde rolar",
     /coletaRef = useRef<HTMLDivElement>\(null\)/.test(painel) &&
     /if \(c === "coleta"\) coletaRef\.current\?\.scrollIntoView/.test(painel) &&
     /<div ref=\{coletaRef\}>/.test(painel));
}

/* ══ O LAUDO NÃO PODE DISCORDAR DE SI MESMO (10/08/2026) ═══════════════════
   Achados relendo um laudo emitido de verdade. Nenhum deles muda a saída — são
   todos de leitura, que é onde o documento se defende ou não numa reunião. ══ */
secao("O laudo diz a mesma coisa uma vez só");
{
  const folha = fs.readFileSync(path.join(RAIZ, "components/LaudoFolha.tsx"), "utf8");
  const laudoTs = fs.readFileSync(path.join(RAIZ, "lib/laudo.ts"), "utf8");

  /* 1 · "GANHO ESTIMADO NO ANO" era o topo da faixa de negociação chamado de
     resultado — quatro linhas abaixo de "+R$ 55.376 de tributo". Era a linha
     que fazia o laudo parecer que se contradizia, e ela promete resultado, que
     o produto não pode prometer. */
  ok("o laudo não chama o teto da negociação de ganho estimado",
     !/Ganho estimado no ano/.test(folha));
  ok("...e mostra as DUAS pontas da faixa, com o piso valendo zero",
     /Se o repasse ficar no mínimo que equilibra/.test(folha) &&
     /Se o repasse for negociado até o limite do cliente/.test(folha) &&
     /R\$ 0/.test(folha));
  ok("...dizendo que o teto não é previsão",
     /não é previsão/.test(folha) && /nada neste laudo garante/.test(folha));
  ok("...e nem a nota do valor bruto volta a chamá-lo de ganho",
     !/O ganho acima é/.test(folha) && /O teto acima é/.test(folha));
  ok("...e a outra ponta é a absorção, nomeada como ponta da mesma faixa",
     /Se não houver repasse nenhum, a empresa absorve/.test(folha) &&
     /outra ponta da mesma faixa/.test(folha));

  /* 2 · IRRETRATÁVEL × CANCELÁVEL. A seção 2 dizia "semestral e irretratável" e
     a 9 dizia "cancelável até novembro", sem a frase que reconcilia. Um
     advogado lendo as duas encontra contradição onde há só dois momentos. */
  ok("irretratável e cancelável aparecem reconciliados, não soltos",
     /Irretratável e cancelável não se contradizem/.test(laudoTs) &&
     /iniciado o efeito, vale o semestre inteiro sem volta/.test(laudoTs));
  ok("...e a seção de riscos aponta para a reconciliação em vez de repetir a metade",
     /ANTES de o efeito começar; iniciado o semestre, ela é irretratável/.test(laudoTs));

  /* 3 · MESMA GRANDEZA, MESMAS CASAS. A memória imprimia 10,66% e a nota
     10,7%; o dDAS saía 1,653% na memória e 1,7% na nota; a folga era 4,16 no
     passo 9 e 4,2 nas seções 5 e 7. Quem confere um laudo procura o mesmo
     número em dois lugares — achar dois é achar um erro, mesmo sem erro. */
  ok("a alíquota efetiva sai com as mesmas casas na memória e na nota",
     /Alíquota efetiva do Simples: \$\{pct\(d\.aliquota, 2\)\}/.test(laudoTs));
  ok("o dDAS também — em 1,7% some o dígito que separa um cl de 2,3% de um de 2,4%",
     /= \$\{pct\(d\.das, 3\)\} da receita/.test(laudoTs));
  ok("e a folga da negociação sai com uma casa, como nas seções 5 e 7",
     !/\(Number\(a\.fc\) - liq\) \* 100\)\.toFixed\(2\)/.test(laudoTs));

  /* ═══ A TELA TEM DE DIZER O MESMO QUE O LAUDO QUE ELA GERA ═══════════════
     O laudo parou de chamar o topo da faixa de "ganho"; a tela não foi junto e
     passou horas afirmando um resultado que o documento gerado a partir dela
     recusava afirmar. Duas telas discordando sobre o mesmo número é pior do que
     as duas erradas do mesmo jeito: o contador confere uma contra a outra, e é
     assim que ele perde a confiança nas duas. Este bloco amarra as duas. ══ */
  const formTela = fs.readFileSync(path.join(RAIZ, "components/FormAnalise.tsx"), "utf8");
  /* as negativas rodam SEM comentário — a nota que documenta o conserto cita o
     rótulo antigo entre aspas, de propósito, e um teste que confunde a história
     do defeito com o defeito obriga a apagar a história para ficar verde. Mesma
     armadilha do `createAdminClient` na rota de reset. */
  const semNota = (t) => t.replace(/\/\*[\s\S]*?\*\//g, "");
  ok("a tela da análise não chama o teto da negociação de ganho",
     !/Ganho da empresa se optar/.test(semNota(formTela)));
  for (const [conceito, na] of [
    ["o piso que não gera ganho", /Se o repasse ficar no mínimo que equilibra/],
    ["o teto, condicionado ao cliente", /limite do cliente/],
    ["a absorção como a outra ponta", /Se não houver repasse nenhum, a empresa absorve/],
  ]) {
    ok(`tela e laudo nomeiam ${conceito} do mesmo jeito`,
       na.test(formTela) && na.test(folha), { tela: na.test(formTela), laudo: na.test(folha) });
  }
  ok("...e o payback aponta para o teto nas duas",
     /Em quanto tempo o teto da faixa cobre esse custo/.test(formTela) &&
     /Em quanto tempo o teto da faixa cobre esse custo/.test(folha));
  ok("...e a alíquota efetiva sai com as mesmas casas na tela e no documento",
     /efetiva \$\{pct\(ddas\.aliquota, 2\)\}/.test(formTela));

  /* ═══ A PROVENIÊNCIA CHEGA À TELA E AO DOCUMENTO PELO MESMO CAMINHO ═════
     A regra saiu de dentro do formulário para lib/origem-premissa.ts, com
     suíte própria. O que sobra de estrutural é: a tela usa a regra em vez de
     reimplementá-la, e o painel entrega o que já estava gravado — sem isso, a
     preservação testada lá não acontece aqui. ══════════════════════════════ */
  ok("a tela resolve a origem pela regra compartilhada, sem reimplementar",
     /resolverOrigem\(\{/.test(formTela) &&
     /from "@\/lib\/origem-premissa"/.test(formTela) &&
     !/if \(tocadas\.has\(chave\)\) return "informada";/.test(formTela));
  ok("...e o painel entrega as origens já gravadas, senão não há o que preservar",
     /origensIniciais=\{\(a\?\.parametros\?\.origens/.test(
       fs.readFileSync(path.join(RAIZ, "components/PainelEmpresa.tsx"), "utf8")
     ) &&
     /origensIniciais\?\.\[chave\]/.test(formTela));
  /* uma premissa não fala pelas sete: a linha resumia tudo lendo `b2b`, e num
     caso real as sete se dividiam em quatro estimadas e três do contador */
  ok("o resumo da origem conta as sete, em vez de amostrar a primeira",
     /origem das premissas: \{resumoDasOrigens\}/.test(formTela) &&
     !/ROTULO_ORIGEM\[origemDe\("b2b"\)\]/.test(formTela));
  /* ═══ SEM GANHO NÃO HÁ FAIXA ═════════════════════════════════════════════
     As duas pontas entraram certas no caso S4. No primeiro S2 a tabela dizia
     "no mínimo que equilibra: R$ 0" seguido de "até o limite do cliente: sem
     ganho no cenário" — piso e teto para uma faixa que não existe. Mesmo
     cuidado que `pressaoComercial` toma no motor, e pela mesma razão escrita
     lá: tabela degenerada parece número sem ser. ═══════════════════════════ */
  /* `semNota` de novo, e é a terceira vez hoje: toda nota que documenta um
     conserto cita o texto que saiu, e toda negativa escrita sobre o arquivo
     cru acusa a própria explicação. A regra é a mesma sempre — negativa lê
     código, positiva pode ler o arquivo inteiro. */
  for (const [onde, txt] of [["o laudo", folha], ["a tela", formTela]]) {
    /* A DERIVAÇÃO, não o identificador. A primeira versão testava
       `/temFaixaDeNegociacao/`, que continua casando com
       `const temFaixaDeNegociacao = true` — e foi assim que a sabotagem passou
       batida. Presença de nome não é prova de regra: o que precisa estar preso
       é a origem do valor. */
    const atrib = semNota(txt).match(/temFaixaDeNegociacao\s*=\s*([^;]+);/);
    ok(`${onde} decide a faixa a partir do ganho, não de um literal`,
       atrib != null && /ganho_anual/.test(atrib[1]) && !/^\s*(true|false)\s*$/.test(atrib[1]),
       atrib ? atrib[1].trim() : null);
    ok(`${onde} não desenha piso e teto quando não há faixa`,
       /Não há faixa de negociação neste cenário/.test(txt) &&
       !/sem ganho no cenário/.test(semNota(txt)));
  }

  /* E O DOCUMENTO DESTACA AS DUAS FRACAS — nas DUAS tabelas.
     O laudo tem duas: a curta (faixas C/D) e a longa. A primeira versão desta
     asserção usava `.test()`, que acha uma ocorrência e para — e a sabotagem,
     que troca só a primeira, passou batida. Um teste que prova metade de uma
     regra presente em dois lugares é meio teste. */
  {
    const marcadas = (folha.match(/pr\.origem === "estimada" \|\| pr\.origem === "padrao"/g) || []).length;
    const tabelas = (folha.match(/className=\{`org /g) || []).length;
    ok("o laudo destaca também a premissa que ninguém escolheu",
       tabelas > 0 && marcadas === tabelas,
       { tabelasDePremissa: tabelas, comDestaqueCompleto: marcadas });
  }

  /* ═══ O GRÁFICO ESTAVA COM AS DUAS BARRAS EM UNIDADES DIFERENTES ═════════
     A de cima desenhava `fc` (ganho por operação); a de baixo, `re` (aumento de
     PREÇO). A distância entre elas não era a folga que a frase logo abaixo
     anunciava — 1,8 pontos no desenho contra 2,3 no texto. E a legenda de `fc`
     dizia "teto do aumento de preço", que é fc ÷ (1 − alíquota): 7,8%, não
     7,1%. A tela afirmava um limite de negociação que o laudo contradiz. ══ */
  const gauge = fs.readFileSync(path.join(RAIZ, "components/Gauge.tsx"), "utf8");
  ok("o gráfico desenha as duas barras na mesma régua",
     /const desenhar = isFinite\(reLiquido\) \? reLiquido : re;/.test(gauge) &&
     /larguraRe = \(Math\.min\(isFinite\(desenhar\)/.test(gauge));
  ok("...e não chama o ganho do comprador de teto do aumento de preço",
     !/Teto do aumento de preço/.test(semNota(gauge)));
  ok("...e recebe o repasse líquido de quem o calculou, em vez de refazer a conta",
     /<Gauge re=\{res\.re\} reLiquido=\{res\.re_liquido\} fc=\{res\.fc\} \/>/.test(formTela) &&
     !/1 - .*aliquota/.test(semNota(gauge)));
  /* a folga tem UM dono. Um segundo lugar na tela com o mesmo nome e outro
     arredondamento é o defeito que este conserto acabou de tirar das barras. */
  ok("...e o gráfico não imprime uma segunda versão da folga",
     !/pontos entre as duas barras/.test(semNota(gauge)) &&
     !/toFixed\(1\)/.test(semNota(gauge)));
}

/* ══ O MATERIAL DO CURSO CONTRA O PRODUTO (11/08/2026) ═════════════════════
   A Planilha da Conta calculava `folga = fc − re`, com o repasse CHEIO, quando
   o motor usa o líquido desde 08/08. No exemplo que ela trazia preenchido isso
   dava 0,38 contra 0,99 ponto de folga e R$ 4.076 contra R$ 10.684 de ganho, e
   8,9% das combinações saíam com decisão diferente. A planilha é o que o
   contador leva para a frente do cliente — divergir dela é pior do que não
   ter. ══════════════════════════════════════════════════════════════════════ */
secao("O material do curso não contradiz o produto");
{
  const cursoTs = fs.readFileSync(path.join(RAIZ, "lib/curso.ts"), "utf8");

  /* os rótulos das faixas: o curso descrevia "baixo risco", que saiu do
     produto em 10/08 por ser veredito sobre o que ele não avaliou */
  ok("o curso não descreve mais a faixa C como baixo risco",
     !/baixo risco/i.test(cursoTs));
  ok("...e nomeia a D como permanência documentada, que é entrega e não descarte",
     /permanência documentada/i.test(cursoTs));

  /* a aula 8 vendia três origens de premissa; hoje são quatro, e a que faltava
     era a coleta — a mais forte que o produto sabe produzir */
  ok("a aula do laudo fala de QUEM respondeu a premissa, não de três rótulos",
     /quem respondeu foi o cliente, você ou o CNAE/.test(cursoTs) &&
     !/informada, estimada ou padrão/.test(cursoTs));

  /* download versionado: sem isto, quem já baixou continua com o arquivo de
     01/08 no cache, e o material errado é o que fica na máquina dele */
  const arquivos = [...cursoTs.matchAll(/arquivo:\s*"([^"]+)"/g)].map((m) => m[1]);
  ok(`os ${arquivos.length} materiais existem em public/`,
     arquivos.length === 5 &&
     arquivos.every((a) => fs.existsSync(path.join(RAIZ, "public", a.split("?")[0]))),
     arquivos.filter((a) => !fs.existsSync(path.join(RAIZ, "public", a.split("?")[0]))));
  ok("...e todos carregam versão na URL, para o cache não devolver o antigo",
     arquivos.every((a) => /\?v=/.test(a)), arquivos.filter((a) => !/\?v=/.test(a)));
}

/* ============================ 2a. ROTAS CITADAS NOS E-MAILS EXISTEM? ===== */
secao("Links das réguas apontam para rotas que existem");
{
  // O painel foi de treze rotas para uma. As réguas semeadas na 0020 ficaram
  // apontando para /painel/entrega, /fila, /lote e /radar — quatro 404 dentro
  // de e-mails de ativação e conversão, mandados justamente para quem tinha
  // acabado de decidir agir. Nada na tela acusa isso, e nenhum teste de
  // runtime pega: o link é DADO, mora no banco e no seed.
  const migr = path.join(RAIZ, "supabase", "migrations");
  const rotas = new Set();
  for (const f of fs.readdirSync(migr).filter((f) => f.endsWith(".sql"))) {
    const txt = fs.readFileSync(path.join(migr, f), "utf8");
    for (const m of txt.matchAll(/\{\{\s*link_app\s*\}\}\/painel\/([a-z-]+)/g)) {
      // a 0025 é a que CONSERTA — o que ela cita entre aspas de regexp não conta
      if (f.startsWith("0025")) continue;
      rotas.add(m[1]);
    }
  }
  const existem = new Set(
    fs.readdirSync(path.join(RAIZ, "app", "painel"), { withFileTypes: true })
      .filter((d) => d.isDirectory())
      .map((d) => d.name)
  );
  const mortas = [...rotas].filter((r) => !existem.has(r));
  ok(`rotas citadas nos e-mails: ${[...rotas].join(", ") || "(nenhuma)"}`, true);
  ok("nenhum e-mail semeado aponta para rota removida", mortas.length === 0, mortas);
  if (mortas.length > 0) {
    ok("(a migration 0025 reescreve esses links no banco — rode-a)", false, mortas);
  }
}

/* ===================================== 2b. CNPJs COLADOS (importação) ==== */
secao("CNPJs colados — o caminho sem export do sistema");
{
  // A primeira versão desta extração buscava o padrão do CNPJ no texto inteiro
  // com uma expressão que aceitava espaço no meio. Como quebra de linha é
  // espaço, ela emendava linhas seguidas num número de 42 dígitos e devolvia
  // ZERO — no caso mais comum de todos. Estes casos existem para isso não
  // voltar: cada um é uma forma real de o contador colar a carteira dele.
  const casos = [
    ["um por linha, formatado", "11.222.333/0001-81\n07.526.557/0001-00\n22.333.444/0001-55", 3],
    ["um por linha, só dígitos", "11222333000181\n07526557000100", 2],
    ["separados por vírgula", "11.222.333/0001-81, 07.526.557/0001-00", 2],
    ["separados por ponto e vírgula", "11222333000181;07526557000100", 2],
    ["colado de planilha, com o nome junto",
      "Distribuidora Aurora\t11.222.333/0001-81\nRestaurante X\t07.526.557/0001-00", 2],
    ["CPF no meio não vira CNPJ", "CPF 123.456.789-00\n11.222.333/0001-81", 1],
    ["telefone não vira CNPJ", "(11) 98765-4321 e 11.222.333/0001-81", 1],
    ["data e valor em reais não viram CNPJ", "01/01/2027 R$ 1.234.567,89 11.222.333/0001-81", 1],
    ["texto sem documento nenhum", "nenhum documento aqui", 0],
    ["vazio", "", 0],
  ];
  for (const [nome, entrada, esperado] of casos) {
    const achados = csvlib.extrairCnpjs(entrada);
    ok(nome, achados.length === esperado, `${achados.length} ≠ ${esperado}`);
  }

  // o CSV montado precisa passar pelo MESMO parser do upload, senão o caminho
  // colado seria um segundo jeito de ler carteira para manter em dia
  const colado = csvlib.parsearCarteira(
    csvlib.csvDeCnpjs(csvlib.extrairCnpjs("11.222.333/0001-81\n07.526.557/0001-00"))
  );
  ok("o texto colado atravessa o parser do upload", colado.linhas.length === 2, colado.linhas.length);
  ok("sem razão social, entra com o rótulo (a Receita completa depois)",
     colado.linhas[0].razao_social === "(sem razão social)", colado.linhas[0].razao_social);
  ok("CNPJ com dígito verificador errado é descartado pelo parser",
     csvlib.parsearCarteira(csvlib.csvDeCnpjs(["11222333000199"])).descartadas === 1);
}

/* ================================================ 3. OS 15 CENÁRIOS ===== */
secao("Cenários da decisão");
const CEN = [
  ["C01", { b2b: .9, qual: .92, cred: .7, folha: .12, preco: 3, conc: 1, exig: 1 }, null, "S4"],
  ["C02", { b2b: .9, qual: .9, cred: .05, folha: .35, preco: 1, conc: 1, exig: 0 }, null, "S2"],
  ["C03", { b2b: .05, qual: .5, cred: .6, folha: .18, preco: 2, conc: 0, exig: 0 }, null, "S1"],
  ["C04", { b2b: .5, qual: .25, cred: .5, folha: .2, preco: 2, conc: 0, exig: 0 }, null, "S1"],
  ["C05", { b2b: .7, qual: .7, cred: .4, folha: .2, preco: 2, conc: 1, exig: 0 }, null, "S3"],
  ["C06", { b2b: .8, qual: .9, cred: .9, folha: .1, preco: 2, conc: 1, exig: 1 }, null, "S5"],
  /**
   * C07 MUDOU DE S1 PARA S3 em 05/08/2026, e a mudança é a correção do repasse.
   *
   *   re 8,923% · re × (1 − 8,8%) = 8,138% · fc 7,327% · 1,2 × fc = 8,792%
   *
   * O repasse CRU estourava o teto por 13 centésimos de ponto. O que o
   * comprador SENTE — descontado o crédito que o próprio reajuste gera — cabe
   * dentro da banda. É o caso limítrofe que a correção existe para acertar: a
   * empresa recebia "não optar" por causa de um efeito que não existe.
   */
  ["C07", { b2b: .85, qual: .85, cred: .1, folha: .4, preco: 2, conc: 1, exig: 1 }, null, "S3"],
  ["C08", { b2b: .9, qual: .95, cred: .65, folha: .15, preco: 3, conc: 1, exig: 1 }, null, "S4"],
  ["C09", { b2b: .6, qual: .5, cred: .5, folha: .2, preco: 3, conc: 1, exig: 0 }, null, "S1"],
  ["C10", { b2b: .6, qual: .49, cred: .5, folha: .2, preco: 3, conc: 1, exig: 0 }, null, "S1"],
  ["C11", { b2b: .9, qual: .9, cred: .7, folha: .15, preco: 0, conc: 1, exig: 1 }, null, "S2"],
  ["C12", { b2b: .8, qual: .9, cred: .6, folha: .15, preco: 3, conc: 1, exig: 1 }, 3550000, "S3"],
  ["C13", { b2b: .8, qual: .9, cred: .6, folha: .15, preco: 3, conc: 1, exig: 1 }, 1200000, "S4"],
  ["C14", { b2b: .05, qual: .9, cred: .85, folha: .1, preco: 3, conc: 1, exig: 0 }, null, "S1"],
  ["C15", { b2b: .9, qual: .05, cred: .6, folha: .15, preco: 3, conc: 1, exig: 0 }, null, "S1"],
];
for (const [id, r, rbt12, esperada] of CEN) {
  const res = motor.decidir(r, { ...motor.PARAMETROS_2027, rbt12 });
  ok(`${id} → ${esperada}`, res.saida === esperada, res.saida);
}
ok("C12 é o único que cai na banda do sublimite",
   motor.decidir(CEN[11][1], { ...motor.PARAMETROS_2027, rbt12: 3550000 }).banda_sublimite === true &&
   motor.decidir(CEN[12][1], { ...motor.PARAMETROS_2027, rbt12: 1200000 }).banda_sublimite === false);

/* ====================================== 4. OS 10 DE SEGREGAÇÃO ========== */
secao("Cenários de receita segregada");
const R_G = { b2b: .8, qual: .9, cred: .35, folha: .15, preco: 2, conc: 1, exig: 0 };
const SEG = [
  ["G01", [{ anexo: 2, share: .7 }, { anexo: 1, share: .3 }], 2, 1800000,
   { b2b: .85, qual: .9, cred: .55, folha: .16, preco: 2, conc: 1, exig: 0 }, 0.014145, "S4", "S4"],
  ["G02", [{ anexo: 3, share: .6 }, { anexo: 1, share: .4 }], 3, 1200000,
   { b2b: .8, qual: .85, cred: .4, folha: .32, preco: 2, conc: 1, exig: 0 }, 0.018449, "S4", "S4"],
  ["G03", [{ anexo: 5, share: .5 }, { anexo: 1, share: .5 }], 5, 1200000, R_G, 0.025104, "S4", "S4"],
  /**
   * G04 e G08: a coluna "pelo cadastro" virou S4. Esses dois cenários existem
   * para mostrar que tratar empresa mista pelo anexo do cadastro TROCA a saída
   * — e continuam mostrando, só que agora o erro aparece em outro par.
   *
   * Pelo Anexo I sozinho: re 6,045% · líquido 5,513% · 0,8 × fc 5,946%.
   * O repasse cru caía DENTRO da banda de fronteira; o líquido fica abaixo
   * dela. Mesma correção do C07, mesmo mecanismo.
   */
  ["G04", [{ anexo: 5, share: .5 }, { anexo: 1, share: .5 }], 1, 1200000, R_G, 0.025104, "S4", "S4"],
  /**
   * G05 e G06 MUDARAM em 05/08/2026, e não por conveniência de teste.
   *
   * São os dois únicos cenários deste gabarito com receita de serviço na 5ª
   * faixa — ou seja, os dois em que o TETO DE 5% DO ISS morde (nota de rodapé
   * dos Anexos XX e XXI da LC 214/2025). O excedente do ISS é redistribuído aos
   * tributos federais INCLUSIVE à CBS, então sai MAIS do DAS do que a tabela
   * sozinha sugeriria.
   *
   *   G05: anexo 3 a 2,4 mi · efetiva 15,7650% > gatilho 14,92537% → morde
   *        0,028759 → 0,029156   (+1,38%)
   *   G06: anexo 4 a 3,0 mi · efetiva 15,8740% > gatilho 12,5%     → morde
   *        anexo 3 a 3,0 mi · efetiva 16,8120% > gatilho 14,92537% → morde
   *        0,030575 → 0,033793   (+10,52%, os dois segmentos afetados)
   *
   * Os outros oito cenários não mudaram um dígito. É assim que se sabe que o
   * que mudou foi a regra do ISS, e não a tabela inteira desandando.
   */
  ["G05", [{ anexo: 3, share: .6 }, { anexo: 5, share: .4 }], 3, 2400000,
   /* G05 divergia a 8,8% ("S4" segregado contra "S3" pelo cadastro) pelo
      mecanismo do repasse líquido. A 11,3% os dois caminhos dão S3: com a
      alíquota maior, o repasse necessário sobe nos DOIS e os dois saem da
      banda de fronteira pelo mesmo lado. Ver a nota de G12. */
   { b2b: .75, qual: .85, cred: .3, folha: .30, preco: 2, conc: 1, exig: 0 }, 0.029156, "S3", "S3"],
  ["G06", [{ anexo: 4, share: .5 }, { anexo: 3, share: .5 }], 4, 3000000,
   { b2b: .9, qual: .9, cred: .45, folha: .34, preco: 2, conc: 1, exig: 0 }, 0.033793, "S4", "S4"],
  ["G07", [{ anexo: 1, share: .4 }, { anexo: 2, share: .3 }, { anexo: 5, share: .3 }], 1, 2000000,
   { b2b: .85, qual: .9, cred: .5, folha: .18, preco: 2, conc: 1, exig: 0 }, 0.020774, "S4", "S4"],
  ["G08", [{ anexo: 5, share: .5 }, { anexo: 1, share: .5 }], 1, 1200000,
   { ...R_G, preco: 3 }, 0.025104, "S4", "S4"],
  ["G09", [{ anexo: 5, share: .4 }, { anexo: 1, share: .6 }], 1, 1200000,
   { b2b: .75, qual: .9, cred: .3, folha: .15, preco: 2, conc: 1, exig: 0 }, 0.022819, "S3", "S3"],
  ["G10", [{ anexo: 1, share: 1 }], 1, 1200000, R_G, 0.013679, "S4", "S4"],
  /**
   * G11 ENTROU EM 05/08/2026, e ele é a razão de esta suíte existir.
   *
   * Com a correção do repasse (`re × (1 − a)` contra `fc`), G04 e G08 deixaram
   * de divergir: os dois caminhos passaram a dar S4. Aceitar isso e apagar a
   * invariante seria transformar a suíte num carimbo — ela foi escrita para
   * guardar UMA propriedade: tratar empresa mista pelo anexo do cadastro pode
   * TROCAR a decisão, não só mexer no terceiro decimal.
   *
   * A propriedade continua verdadeira; só mudou onde ela aparece. Neste
   * cenário o dDAS vai de 2,5104% (segregado) para 1,3679% (só Anexo I), e a
   * diferença joga o caso de "zona de fronteira" para "não optar".
   */
  ["G11", [{ anexo: 5, share: .5 }, { anexo: 1, share: .5 }], 1, 1200000,
   { b2b: .5, qual: .6, cred: .45, folha: .15, preco: 2, conc: 1, exig: 0 }, 0.025104, "S1", "S1"],
  /**
   * G12 ENTROU EM 03/12/2026, e é a reancoragem da invariante.
   *
   * Com a alíquota de trabalho indo de 8,8% para os 11,3% do TCU, G05 e G11 —
   * as duas que divergiam, G11 a âncora nomeada — pararam de divergir. Em
   * ambos, os dois caminhos passaram a cair do mesmo lado da banda: a alíquota
   * maior exige repasse maior nas duas pontas ao mesmo tempo. A suíte gritou,
   * que é exatamente o que ela deve fazer quando NENHUM cenário demonstra mais
   * a propriedade.
   *
   * A pergunta não era "que valor eu escrevo para passar", e sim: a propriedade
   * ficou FALSA, ou estes cenários é que deixaram de mostrá-la?
   *
   * MEDIDO antes de reescrever, e a varredura ficou no arquivo (seção 4c,
   * logo abaixo): dos 6.480 casos da grade, 713 divergem — 11,00%. A
   * propriedade está viva e é frequente; o que morreu foi a capacidade
   * daqueles dois casos de exibi-la.
   *
   * G12 saiu dessa varredura: 30% no Anexo II e 70% no Anexo V, a 1,8 mi de
   * RBT12, dá 3,0386% segregado contra 1,3930% pelo anexo do cadastro — mais
   * que o dobro. E a decisão vai de "não optar" (S1) para "zona de fronteira"
   * (S3), que é a mesma lição de G11, com o número novo.
   *
   * Se um dia G12 também parar de divergir, a resposta certa continua sendo
   * esta: medir se a propriedade existe, e só então reancorar.
   */
  ["G12", [{ anexo: 2, share: .3 }, { anexo: 5, share: .7 }], 2, 1800000,
   { b2b: .5, qual: .6, cred: .45, folha: .2, preco: 2, conc: 1, exig: 0 }, 0.030386, "S3", "S1"],
];
for (const [id, mix, cadastro, rbt12, r, dasEsperado, saidaSeg, saidaCad] of SEG) {
  const seg = motor.dDASsegregado(mix, rbt12);
  const uni = motor.dDASefetivo(cadastro, rbt12);
  ok(`${id} dDAS ponderado = ${(dasEsperado * 100).toFixed(3)}%`,
     Math.abs(seg.das - dasEsperado) < 5e-7, seg.das);
  const s1 = motor.decidir(r, { ...motor.PARAMETROS_2027, das: seg.das, rbt12 }).saida;
  const s2 = motor.decidir(r, { ...motor.PARAMETROS_2027, das: uni.das, rbt12 }).saida;
  ok(`${id} saída segregada ${saidaSeg} · pelo cadastro ${saidaCad}`,
     s1 === saidaSeg && s2 === saidaCad, { s1, s2 });
}
/**
 * A INVARIANTE DEIXOU DE SER UMA LISTA, e isso é conserto de teste, não
 * afrouxamento.
 *
 * Ela era `join(",") === "G04,G08"` — uma lista fixa. Quebrou duas vezes hoje
 * por motivo legítimo: a correção do repasse mudou QUAIS cenários divergem,
 * sem tocar na propriedade que a suíte existe para guardar — que tratar empresa
 * mista pelo anexo do cadastro pode TROCAR a decisão.
 *
 * Agora a asserção é a propriedade em si, com uma âncora nomeada: ela foi
 * construída para demonstrá-la e precisa continuar demonstrando. Se um dia
 * NENHUM cenário divergir, a suíte grita — que é o único caso em que ela
 * realmente deve gritar.
 *
 * E ela gritou, em 03/12/2026, quando a alíquota de trabalho foi a 11,3%: G11
 * e G05 pararam de divergir. A resposta não foi reescrever expectativa — foi
 * MEDIR se a propriedade ainda existia (seção 4c) e reancorar em G12. A nota
 * dele conta.
 */
const divergem = SEG.filter(([, , , , , , a, b]) => a !== b).map(([id]) => id);
ok(`tratar pelo anexo do cadastro TROCA a decisão em ${divergem.length} cenário(s)`,
   divergem.length >= 1 && divergem.includes("G12"), divergem);
ok("G10 (um anexo a 100%) devolve o mesmo do caminho antigo",
   motor.dDASsegregado([{ anexo: 1, share: 1 }], 1200000).das === motor.dDASefetivo(1, 1200000).das);

/* ========== 4d. A ESCALA DE PREÇO E AS CATEGÓRICAS — M5 ================ */
/**
 * O PLANO AFIRMAVA TRÊS COISAS. Aqui elas são medidas, e o que a medida mostra
 * fica cravado — porque é a medida que autoriza reduzir a escala, e uma medida
 * que ninguém refaz é só uma frase antiga.
 *
 * Medido em 25.200 casos, 04/12/2026:
 *
 *     preco 0 vs 1   →   0,00% das saídas diferem
 *     preco 2 vs 3   →   0,00%
 *     preco 1 vs 2   →  28,89%   ← a única divisa que a árvore lê
 *     conc 0 vs 1    →   0,00% na saída  ·  13,33% no selo prioridade
 *     exig 0 vs 1    →   0,00% na saída  ·  100%   no selo prioridade
 *
 * O plano dizia que `preco` responde por 15% das trocas de saída; a medição a
 * 11,3% dá 28,89%. A divisa importa MAIS do que ele supunha, e os dois bits de
 * ruído ao lado dela importavam zero.
 *
 * A grade é reduzida no modo rápido pelos mesmos motivos da 4b, mantendo `das`
 * variando — foi o congelamento dele que produziu a medição falsa da M1.
 */
secao("A escala de preço tem uma divisa, e as categóricas estão fora da árvore");
{
  const B2B = amostra([.2, .45, .6, .75, .85, .95], 3);
  const QUAL = amostra([.1, .35, .6, .8, .95], 3);
  const CRED = amostra([0, .2, .35, .5, .65], 3);
  const FOLHA = amostra([.1, .2, .28, .36], 2);
  const RBT = amostra([360000, 1200000, 1800000, 2400000, 3000000, 3600000], 3);
  const DAS = amostra([.010, .013679, .018449, .022819, .025104, .030386, .0365], 4);

  let n = 0;
  const dif = { "0vs1": 0, "2vs3": 0, "1vs2": 0 };
  const saidaCE = { conc: 0, exig: 0 };
  const prioCE = { conc: 0, exig: 0 };

  for (const b2b of B2B) for (const qual of QUAL) for (const cred of CRED)
  for (const folha of FOLHA) for (const rbt12 of RBT) for (const das of DAS) {
    const p = { ...motor.PARAMETROS_2027, das, rbt12 };
    const base = { b2b, qual, cred, folha, conc: 1, exig: 0 };
    const s = (preco) => motor.decidir({ ...base, preco }, p).saida;
    n++;
    if (s(0) !== s(1)) dif["0vs1"]++;
    if (s(2) !== s(3)) dif["2vs3"]++;
    if (s(1) !== s(2)) dif["1vs2"]++;

    const r0 = { b2b, qual, cred, folha, preco: 2, conc: 0, exig: 0 };
    const d0 = motor.decidir(r0, p);
    for (const k of ["conc", "exig"]) {
      const d1 = motor.decidir({ ...r0, [k]: 1 }, p);
      if (d1.saida !== d0.saida) saidaCE[k]++;
      if (d1.prioridade !== d0.prioridade) prioCE[k]++;
    }
  }

  /* ── a escala: os dois bits de ruído ──────────────────────────────────── */
  ok(`preco 0 e 1 dão a MESMA saída em todos os ${n} casos`, dif["0vs1"] === 0, dif["0vs1"]);
  ok("preco 2 e 3 também", dif["2vs3"] === 0, dif["2vs3"]);
  /* e a divisa tem de IMPORTAR — sem isto, zerar os três passaria verde e a
     entrada inteira seria ruído sem ninguém notar */
  ok(`...e a divisa 1 vs 2 troca a saída em ${((100 * dif["1vs2"]) / n).toFixed(2)}% dos casos`,
     dif["1vs2"] / n > 0.1, dif["1vs2"] / n);

  /* ── as categóricas: fora da árvore, dentro do selo ───────────────────── */
  ok("variar `conc` NÃO muda nenhuma saída S1–S5", saidaCE.conc === 0, saidaCE.conc);
  ok("variar `exig` NÃO muda nenhuma saída S1–S5", saidaCE.exig === 0, saidaCE.exig);
  /**
   * E O OUTRO LADO DA MESMA MOEDA, que o plano não dizia: elas não são inertes.
   * As duas alimentam o selo `prioridade`, que ordena a fila de trabalho da
   * carteira. Cravar só "não mudam a saída" deixaria alguém concluir que dá
   * para apagá-las — e apagar levaria embora a ordenação da fila.
   */
  ok(`...mas conc muda o selo prioridade em ${((100 * prioCE.conc) / n).toFixed(2)}% dos casos`,
     prioCE.conc > 0, prioCE.conc);
  ok(`...e exig liga o selo em ${((100 * prioCE.exig) / n).toFixed(0)}% — sozinha, por construção`,
     prioCE.exig === n, { prioCE: prioCE.exig, n });

  /* ── a divisa mora num lugar só ───────────────────────────────────────── */
  /**
   * A DIVISA MORA NUM LUGAR SÓ — e a primeira versão desta trava, que olhava
   * apenas `lib/motor.ts`, achou zero leituras e me deu verde.
   *
   * O padrão estava errado (`preco <= 1`, quando o código é
   * `Number(r.preco) >= 2`) e o alcance também. Ao corrigir os dois, apareceram
   * TRÊS cópias da regra, não uma: duas em `lib/laudo.ts` — uma como `<= 1` e
   * outra como `> 1`, que é a negação escrita de outro jeito. Duas formas da
   * mesma regra no mesmo arquivo é precisamente como elas divergem.
   *
   * A varredura agora cobre todo o lib/ e casa qualquer comparação com o
   * número da divisa, venha `r.preco`, `a.respostas.preco` ou `preco` solto.
   */
  {
    const COMPARA = /\bpreco\s*\)?\s*(<=|>=|<|>)\s*[12]\b/g;
    const achados = [];
    for (const arq of fs.readdirSync(path.join(RAIZ, "lib")).filter((f) => f.endsWith(".ts"))) {
      const fonte = semComentarios(fs.readFileSync(path.join(RAIZ, "lib", arq), "utf8"));
      for (const m of fonte.match(COMPARA) || []) achados.push(`${arq}: ${m.trim()}`);
    }
    ok("a divisa de preço é comparada num lugar só, dentro de podeRenegociar()",
       achados.length === 1 && achados[0].startsWith("motor.ts"), achados);
    const motorSrc = semComentarios(fs.readFileSync(path.join(RAIZ, "lib/motor.ts"), "utf8"));
    ok("...e `podeRenegociar` é exportada, para os outros módulos não recriarem a regra",
       /export function podeRenegociar/.test(motorSrc));
    const laudoSrc = semComentarios(fs.readFileSync(path.join(RAIZ, "lib/laudo.ts"), "utf8"));
    ok("o laudo imprime o rótulo pela função, não por tabela de quatro nomes",
       /rotuloPreco\(/.test(laudoSrc) && !/tem poder de preço/.test(laudoSrc));
    ok("...e lê a divisa pela função também", /podeRenegociar\(/.test(laudoSrc));
  }

  /* ── e a coleta pergunta duas, não quatro ─────────────────────────────── */
  {
    const col = semComentarios(fs.readFileSync(path.join(RAIZ, "lib/coleta.ts"), "utf8"));
    const i = col.indexOf('chave: "preco"');
    /* o recorte vai até o FECHO DO ARRAY (`],`) e não até o primeiro `},`, que
       é o fecho da primeira OPÇÃO — a primeira versão pegava uma opção só e
       contava 1 onde há 2. */
    const bloco = col.slice(i, col.indexOf("],", col.indexOf("opcoes:", i)));
    const quantas = (bloco.match(/valor:\s*\d/g) || []).length;
    ok("a coleta com o cliente oferece DUAS alternativas de preço", quantas === 2, quantas);
    ok("...e os valores gravados são 2 e 1, no meio de cada lado da divisa",
       /valor:\s*2/.test(bloco) && /valor:\s*1/.test(bloco) &&
       !/valor:\s*3/.test(bloco) && !/valor:\s*0/.test(bloco), bloco.slice(-160));
  }
}

/* ============ 4c. A PROPRIEDADE DA SEGREGAÇÃO, VARRIDA ================= */
/**
 * Os doze cenários acima são ÂNCORAS: casos nomeados, com a conta conferível à
 * mão. Esta varredura é a outra metade — ela responde "a propriedade existe?",
 * que é a pergunta que os doze não conseguem responder quando param de
 * divergir.
 *
 * Foi escrita em 03/12/2026 porque eu precisei dela e ela não existia. G05 e
 * G11 pararam de divergir com a alíquota nova, e sem uma varredura eu teria de
 * escolher entre duas conclusões opostas sem evidência: "a propriedade morreu,
 * apague a invariante" ou "reescreva as expectativas". Medir decidiu: ela está
 * viva em 11% da grade. A varredura fica para que a próxima vez não dependa de
 * eu lembrar de medir.
 */
secao("Tratar empresa mista pelo anexo do cadastro (varredura)");
{
  const PARES = amostra([[2, 1], [3, 1], [5, 1], [5, 2], [3, 5], [4, 3], [2, 5], [1, 5], [3, 2], [4, 1]], 5);
  const SH = [.3, .5, .7], RBT = amostra([1200000, 1800000, 2400000, 3000000], 2);
  const B2B = amostra([.5, .7, .85], 2), QUAL = amostra([.6, .8, .9], 2), CRED = [.3, .45, .6], PRECO = [1, 2];
  let n = 0, div = 0;
  for (const [x, y] of PARES) for (const sh of SH) for (const rbt12 of RBT)
  for (const b2b of B2B) for (const qual of QUAL) for (const cred of CRED) for (const preco of PRECO) {
    const mix = [{ anexo: x, share: sh }, { anexo: y, share: +(1 - sh).toFixed(2) }];
    const r = { b2b, qual, cred, folha: .2, preco, conc: 1, exig: 0 };
    const seg = motor.dDASsegregado(mix, rbt12), uni = motor.dDASefetivo(x, rbt12);
    const s1 = motor.decidir(r, { ...motor.PARAMETROS_2027, das: seg.das, rbt12 }).saida;
    const s2 = motor.decidir(r, { ...motor.PARAMETROS_2027, das: uni.das, rbt12 }).saida;
    n++;
    if (s1 !== s2) div++;
  }
  const pct = (100 * div / n).toFixed(2);
  /* A trava é "não zero", não "exatamente 713". O número exato é refém de
     qualquer mexida legítima na árvore; a EXISTÊNCIA da propriedade é o que o
     produto afirma quando pondera o dDAS por segmento em vez de usar o anexo
     do cadastro. Se isto zerar, essa ponderação deixou de ter efeito sobre a
     decisão — e aí ou a ponderação quebrou, ou ela nunca foi necessária. */
  ok(`segregar contra cadastro troca a decisão em ${div} de ${n} casos (${pct}%)`,
     div > 0, { div, n });
  /* ...e a ordem de grandeza, com folga larga, para o comentário de G12 não
     envelhecer calado. */
  /* Mesmo motivo da 4b: o número citado é da grade cheia. */
  if (!RAPIDO) {
    ok(`a fração bate com a citada na nota de G12 (11,00%) — hoje ${pct}%`,
       Math.abs(div / n - 0.1100) < 0.02, pct);
  }
}

/* ======================= 4b. A BANDA DE ALÍQUOTA, MEDIDA =============== */
/**
 * A GRADE QUE O COMENTÁRIO DE `lib/motor.ts` PROMETE. Ela está aqui porque o
 * comentário diz "reproduzir: a grade está em testes/rodar-tudo.mjs" — e
 * número citado em comentário sem o código que o produz é número que apodrece.
 *
 * O DEFEITO QUE ELA EXISTE PARA IMPEDIR é um que eu cometi, em 03/12/2026. A
 * primeira versão desta medição varria b2b × qual × cred × folha × RBT12 e
 * deixava `das` FIXO no padrão. Deu "a saída muda em ZERO casos", e eu escrevi
 * isso no comentário do motor como propriedade do modelo. Não era: com o dDAS
 * congelado, o lado direito da comparação (`fc = a − dDAS`) não se move junto,
 * e o zero era artefato da grade.
 *
 * Quem pegou foram G05 e G11 na seção acima — duas expectativas de saída que
 * mudaram, o que é impossível se nada muda. Daí as duas travas abaixo:
 *
 *   1. a contagem NÃO pode ser zero. Se alguém congelar uma dimensão outra vez,
 *      ou se a árvore virar insensível à alíquota, isto acusa.
 *   2. todas as mudanças vão para o MESMO LADO. Essa é a propriedade de
 *      verdade, e é a que o laudo usa: alíquota maior nunca melhora a
 *      recomendação. Se um dia aparecer uma mudança na direção contrária, ou é
 *      defeito na árvore, ou a tese do documento mudou — e as duas merecem
 *      parar a suíte.
 */
secao("A banda de alíquota (8,8% da Fazenda contra 11,3% do TCU)");
{
  /* S1 … S5 em ordem de favorabilidade à opção. É a escala que dá sentido a
     "mesma direção" — sem ela, "mudou" é só "ficou diferente". */
  const ORDEM = { S1: 0, S2: 1, S3: 2, S4: 3, S5: 4 };
  const B2B = amostra([.2, .45, .6, .75, .85, .95], 3), QUAL = amostra([.1, .35, .6, .8, .95], 3);
  const CRED = amostra([0, .2, .35, .5, .65], 3), FOLHA = amostra([.1, .2, .28, .36], 2);
  const RBT = amostra([360000, 1200000, 1800000, 2400000, 3000000, 3600000], 3);
  /* `das` VARIA — é a dimensão cuja ausência produziu o zero falso. Os valores
     são dDAS reais, tirados dos cenários de segregação acima. */
  const DAS = [0.010, 0.013679, 0.018449, 0.022819, 0.025104, 0.030386, 0.0365];
  const PRECO = [1, 2];

  let n = 0, mudam = 0, paraMelhor = 0;
  const transicoes = {};
  for (const b2b of B2B) for (const qual of QUAL) for (const cred of CRED)
  for (const folha of FOLHA) for (const rbt12 of RBT) for (const das of DAS)
  for (const preco of PRECO) {
    const r = { b2b, qual, cred, folha, preco, conc: 1, exig: 0 };
    const alta = motor.decidir(r, { ...motor.PARAMETROS_2027, aliquota: 0.113, das, rbt12 }).saida;
    const baixa = motor.decidir(r, { ...motor.PARAMETROS_2027, aliquota: 0.088, das, rbt12 }).saida;
    n++;
    if (alta === baixa) continue;
    mudam++;
    transicoes[`${baixa}→${alta}`] = (transicoes[`${baixa}→${alta}`] ?? 0) + 1;
    if (ORDEM[alta] > ORDEM[baixa]) paraMelhor++;
  }
  const pct = (100 * mudam / n).toFixed(2);

  ok(`a alíquota TROCA a saída em ${mudam} de ${n} casos (${pct}%)`,
     mudam > 0, { mudam, n });
  ok("e toda troca é para a saída MAIS conservadora — alíquota maior nunca melhora a recomendação",
     paraMelhor === 0, { paraMelhor, transicoes });

  /* O número do comentário do motor, cravado. Não é tautologia: é o que faz uma
     mudança na árvore que mexa na sensibilidade aparecer aqui, em vez de deixar
     o comentário mentindo por meses. A folga é de um décimo de ponto. */
  /* A FRAÇÃO EXATA SÓ VALE NA GRADE CHEIA, e isto é decisão, não desleixo.
     No modo rápido a amostragem dá 5,29% em vez de 3,85% — não porque o motor
     mudou, mas porque a grade é outra. Eu abri a folga para um ponto primeiro,
     vi que não cabia, e a saída errada seria alargar até caber: uma asserção
     com folga de dois pontos e meio não afirma nada.
     Então aqui ela não roda. As duas travas ACIMA rodam nos dois modos — são
     elas que pegam o defeito (contagem zerada, direção invertida). Esta pega
     outra coisa: o comentário de lib/motor.ts envelhecendo calado, e isso é
     trabalho da rodada completa. */
  if (!RAPIDO) {
    ok(`a fração medida bate com a citada em lib/motor.ts (3,85%) — hoje ${pct}%`,
       Math.abs(mudam / n - 0.0385) < 0.001, pct);
  }
}

/**
 * E A ALÍQUOTA NÃO PODE TER CÓPIA FORA DO MOTOR.
 *
 * Achado de 04/12/2026, durante esta mesma rodada:
 * `app/painel/negocio/registros/page.tsx` imprimia `pct(0.088)` literal. A
 * troca da alíquota de trabalho passou pelo motor, pela suíte e pelo tsc — e
 * aquela tela continuou dizendo 8,8% ao administrador, com cara de número do
 * sistema. Ninguém quebra nada ao escrever um literal; só se cria uma segunda
 * fonte da verdade que ninguém lembra de atualizar.
 *
 * A varredura é por LITERAL de alíquota em tela, não por qualquer número: é
 * essa a classe de defeito. Quem precisar de um valor fixo de propósito
 * (cenário histórico, exemplo congelado) escreve na linha de cima:
 *     // aliquota-ok: <o motivo>
 */
{
  const LITERAIS = /\b0\.(?:088|113|094|087|112)\b/;
  const achados = [];
  const varrer = (dir) => {
    if (!fs.existsSync(dir)) return;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const f = path.join(dir, e.name);
      if (e.isDirectory()) { varrer(f); continue; }
      if (!/\.tsx?$/.test(e.name)) continue;
      const linhas = fs.readFileSync(f, "utf8").split("\n");
      linhas.forEach((l, i) => {
        if (!LITERAIS.test(l)) return;
        if (/aliquota-ok:/.test(linhas[i - 1] ?? "")) return;
        achados.push(`${path.relative(RAIZ, f)}:${i + 1}`);
      });
    }
  };
  varrer(path.join(RAIZ, "app"));
  varrer(path.join(RAIZ, "components"));
  ok("nenhuma tela carrega cópia literal da alíquota — o motor é a única fonte",
     achados.length === 0, achados);
}

/* ================================ 5. LAUDO DE ANÁLISE SEGREGADA ========= */
secao("Memória de cálculo do laudo com receita segregada");
{
  const mix = [{ anexo: 5, share: 0.5 }, { anexo: 1, share: 0.5 }];
  const ddas = motor.dDASsegregado(mix, 1200000);
  const base = { ...motor.PARAMETROS_2027, das: ddas.das, rbt12: 1200000 };
  const res = motor.decidir(R_G, base);
  const analise = {
    id: "x", rq: res.rq, ch: res.ch, cl: res.cl, re: res.re, fc: res.fc,
    saida: res.saida, prioridade: res.prioridade, respostas: R_G,
    calculado_em: "2026-08-02T12:00:00.000Z",
    parametros: {
      ddas, segmentos: mix, segregado: true, aliquota: base.aliquota, das: ddas.das,
      rbt12: 1200000, anexo: ddas.anexo, sublimite: base.sublimite,
      bandaSublimite: base.bandaSublimite, exercicio: 2027,
    },
  };
  const passos = laudo.memoriaDeCalculo(analise);
  const rotulos = passos.map((p) => p.passo);
  ok("imprime um passo por anexo", rotulos.filter((r) => /^1\.\d/.test(r)).length === 2, rotulos);
  ok("o passo 2 diz que a receita é segregada",
     rotulos.some((r) => r.includes("receita segregada")), rotulos);
  const somaPasso = passos.find((p) => p.passo.includes("receita segregada"));
  ok("o passo 2 mostra a soma ponderada", (somaPasso?.substituicao ?? "").includes("+"), somaPasso?.substituicao);
  ok("o resultado do passo 2 é o dDAS final",
     (somaPasso?.resultado ?? "").includes((ddas.das * 100).toFixed(3).replace(".", ",")),
     somaPasso?.resultado);

  const cond = laudo.condicoesDeValidade(analise);
  ok("condição sobre a composição da receita", cond.some((c) => c.includes("composição da receita")), cond.length);
  ok("condição sobre o fator R (há serviço no mix)", cond.some((c) => c.includes("fator R")), cond.length);

  // e a análise SEM segregação continua com a memória antiga
  const simples = { ...analise, parametros: { ...analise.parametros, ddas: motor.dDASefetivo(1, 1200000), segmentos: null, segregado: false } };
  const p2 = laudo.memoriaDeCalculo(simples).map((p) => p.passo);
  ok("análise de um anexo só mantém o passo 1 de sempre",
     p2.some((r) => r.startsWith("1. Alíquota")) && !p2.some((r) => /^1\.\d/.test(r)), p2);
}

/* =============================================== 6. NAVEGADOR =========== */
secao("Navegador — curso estático e formulário da coleta");
const SITE = process.env.SITE_DIR || "/root/work/enquadria-site";
let chromium = null;
/**
 * O PLAYWRIGHT É CARREGADO PELO `require`, NÃO PELO `import`, e isso é conserto
 * de 04/12/2026, não gosto pessoal.
 *
 * `await import("playwright")` falhava com ERR_MODULE_NOT_FOUND e a suíte
 * concluía "playwright disponível: false — instale". Estava errado: o pacote
 * ESTÁ instalado, globalmente. A resolução de ESM não percorre o caminho global
 * de módulos; a de CommonJS percorre. Ou seja, a suíte pedia instalação de algo
 * já instalado, e eu teria instalado uma segunda cópia que não encontra o
 * navegador deste container.
 *
 * `createRequire` resolve pelas regras do CJS e acha a cópia global.
 */
try {
  const { createRequire } = await import("module");
  ({ chromium } = createRequire(import.meta.url)("playwright"));
} catch {
  try { ({ chromium } = await import("playwright")); } catch { /* nem global, nem local */ }
}
if (!chromium) ambiente("checagens de navegador", "playwright (nem global, nem em node_modules)");
else if (!fs.existsSync(SITE)) ambiente("checagens de navegador", `${SITE} (site estático)`);

if (chromium && fs.existsSync(SITE)) {
  const navegador = await chromium.launch({
    executablePath: process.env.CHROMIUM || "/opt/pw-browsers/chromium",
  });

  /* ---- curso: gate, progresso, certificado ---- */
  {
    const ctx = await navegador.newContext({ viewport: { width: 414, height: 900 } });
    const p = await ctx.newPage();
    await p.route("**/api/**", (r) =>
      r.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true,"codigo":"EQ-TEST-0001","emitido_em":"2026-03-15T10:00:00Z"}' })
    );
    await p.goto("file://" + path.join(SITE, "curso/index.html"));

    const medalha = await p.$eval(".cert-medalha svg", (e) => Math.round(e.getBoundingClientRect().width));
    ok("medalhão com CSS = 32px", medalha === 32, medalha);
    await p.evaluate(() => document.querySelectorAll("style,link[rel=stylesheet]").forEach((e) => e.remove()));
    const semCss = await p.$eval(".cert-medalha svg", (e) => Math.round(e.getBoundingClientRect().width));
    ok("medalhão SEM css continua 32px (não vira cartaz)", semCss === 32, semCss);

    await p.goto("file://" + path.join(SITE, "curso/index.html"));
    const refs = await p.evaluate(() =>
      [...document.querySelectorAll('link[rel=stylesheet],script[src]')]
        .map((e) => e.href || e.src).filter((u) => u.includes("assets/")));
    ok("assets carimbados com ?v=", refs.length > 0 && refs.every((u) => /\?v=[0-9a-f]{8}/.test(u)), refs);

    const travados = await p.$$eval(".mat-lock", (e) => e.filter((x) => x.offsetParent !== null).length);
    const livres = await p.$$eval(".mat-link", (e) => e.filter((x) => x.offsetParent !== null).length);
    ok("materiais travados antes do e-mail", travados > 0 && livres === 0, { travados, livres });

    await p.fill('[data-gate-form] input[type=email]', "teste@exemplo.com.br");
    await p.click("[data-gate-form] button");
    // ESPERA POR CONDIÇÃO, NÃO POR RELÓGIO. O gate só libera depois do
    // Promise.allSettled das duas chamadas de rede reais; com um sleep fixo de
    // 400ms este teste falhava sozinho de vez em quando, e teste que grita
    // sem motivo é pior do que teste que não existe — em pouco tempo ninguém
    // olha mais o resultado.
    let livres2 = 0;
    try {
      await p.waitForFunction(
        () => [...document.querySelectorAll(".mat-link")].some((x) => x.offsetParent !== null),
        null,
        { timeout: 8000 }
      );
      livres2 = await p.$$eval(".mat-link", (e) => e.filter((x) => x.offsetParent !== null).length);
    } catch {
      livres2 = 0;
    }
    ok("materiais liberam depois do e-mail", livres2 > 0, livres2);

    const prog = () => p.$eval("[data-prog-texto]", (e) => e.textContent.trim());
    ok("progresso começa em 0", (await prog()) === "0 de 9 aulas", await prog());
    await p.evaluate(() => {
      localStorage.setItem("enquadria_curso_progresso", JSON.stringify([1, 2, 3, 4, 5, 6, 7, 8, 9]));
    });
    await p.reload();
    ok("progresso vai a 9 de 9", (await prog()) === "9 de 9 aulas", await prog());
    const liberado = await p.$eval("[data-cert-liberado]", (e) => !e.hidden);
    ok("certificado libera com 9 de 9", liberado);

    await p.evaluate(() => {
      localStorage.setItem("enquadria_curso_progresso", JSON.stringify([1, 2, 3, 4, 6, 7, 8, 9]));
    });
    await p.reload();
    const bloq = await p.$eval("[data-cert-liberado]", (e) => e.hidden);
    ok("desmarcar uma aula tranca o certificado de novo", bloq);

    // a data que vai ao LinkedIn é a de EMISSÃO
    await p.evaluate(() =>
      localStorage.setItem("enquadria_curso_certificado",
        JSON.stringify({ codigo: "EQ-4KMR-8TQZ", nome: "Fulano de Tal", emitido_em: "2026-03-15T10:00:00Z" })));
    await p.reload();
    const q = Object.fromEntries(
      new URL(await p.getAttribute("[data-cert-linkedin]", "href")).searchParams);
    ok("LinkedIn: mês da EMISSÃO, não de hoje", q.issueYear === "2026" && q.issueMonth === "3", q);
    ok("LinkedIn: código e url de verificação", q.certId === "EQ-4KMR-8TQZ" &&
       q.certUrl === "https://app.enquadria.com.br/certificado/EQ-4KMR-8TQZ", q);
    await ctx.close();
  }

  /* ---- formulário da coleta, servido do próprio pacote do app ---- */
  {
    const html = montarPreviaColeta();
    const ctx = await navegador.newContext({ viewport: { width: 414, height: 900 } });
    const p = await ctx.newPage();
    let enviado = null;
    await p.route("**/api/coleta/**", async (r) => {
      enviado = JSON.parse(r.request().postData());
      await r.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true}' });
    });
    await p.setContent(html);

    const opcoes = await p.$$eval("#p1 button", (bs) => bs.map((b) => b.innerText.replace(/\n/g, " | ")));
    ok("cada opção mostra o percentual equivalente",
       opcoes.length === 5 && opcoes.every((o) => o.includes("%")), opcoes);
    ok("pergunta de sim/não NÃO ganha percentual",
       (await p.$$eval("#p3 button", (bs) => bs.map((b) => b.innerText))).every((t) => !t.includes("%")));
    await ctx.close();
  }

  await navegador.close();
}
/* A pendência do site já foi registrada onde o `chromium` é resolvido — este
   ramo era uma segunda contagem da mesma ausência, e contava como FALHA. */

/* ===================================================== RELATÓRIO ======== */
function montarPreviaColeta() {
  // Desenha as perguntas a partir de lib/coleta COMPILADO — é a mesma lista que
  // a página pública usa. Testar contra uma cópia do HTML validaria a cópia.
  const { PERGUNTAS } = coleta;
  const bloco = (p, i) => `
    <div id="p${i + 1}">${p.opcoes.map((o) =>
      `<button>${o.rotulo}${o.equivale ? `<span> ${o.equivale}</span>` : ""}</button>`).join("")}</div>`;
  return `<!doctype html><meta charset="utf-8"><body>${PERGUNTAS.map(bloco).join("")}</body>`;
}

/* ══ O PRODUTO ATRAVESSA OUTUBRO? (08/08/2026) ═══════════════════════════════
   Três defeitos desta frente tinham a mesma forma: a regra existia, estava
   certa, e a tela não a consultava. As fases da janela existiam e o subtítulo
   do cockpit era string fixa. O carimbo do laudo tinha `fixada: false` cravado,
   então publicar a Resolução do Senado deixaria o documento dizendo
   "estimativa, prazo até 31/10/2026" embaixo de um número que já é norma. E a
   rodada nova gravava seis campos, produzindo um laudo mais pobre justamente
   na revisão que o produto vende por e-mail.
   Testar aqui é barato; descobrir em novembro, não. */
secao("Depois da janela — a frase, o carimbo e a segunda rodada");
{
  const janela = await import(path.join(TMP, "janela.js"));
  const params = await import(path.join(TMP, "parametros-analise.js"));

  /* a frase principal da tela segue a fase — antes dizia "até 30 de setembro"
     em março de 2027, ao lado de um selo que já sabia que a fase era outra.
     ATUALIZADO em 03/12/2026: a Res. CGSN 194/2026 moveu os três prazos e
     criou a janela da abertura. Estas asserções cravavam as datas revogadas e
     acusaram na primeira rodada depois da norma — é o que elas existem para
     fazer. Agora cravam as novas, e uma delas proíbe as velhas de voltarem. */
  const frase = (f) => janela.chamadaDaCarteira(f, 12, 40);
  ok("na janela aberta, a frase cita 30 de outubro",
     /30 de outubro/.test(frase("aberta")), frase("aberta"));
  ok("na fase da abertura, diz que a geral fechou e que quem abriu CNPJ decide até 31/12",
     /31\/10/.test(frase("abertura")) && /31\/12/.test(frase("abertura")), frase("abertura"));
  ok("na fase da alíquota, para de citar setembro e cita 15/12",
     !/setembro/.test(frase("aliquota")) && /15\/12/.test(frase("aliquota")), frase("aliquota"));
  ok("na fase de cancelamento, cita o prazo de 20/12",
     /20\/12/.test(frase("cancelamento")), frase("cancelamento"));
  ok("em 'proxima', fala da nova janela e não do prazo vencido",
     /nova janela/.test(frase("proxima")) && !/30 de setembro/.test(frase("proxima")), frase("proxima"));
  /* NENHUMA fase pode repetir data revogada: é o defeito que a norma criou */
  ok("nenhuma fase repete 30/09 ou 30/11, revogadas pela 194/2026",
     !["antes","aberta","abertura","aliquota","cancelamento","efeito","proxima"]
       .some((f) => /30 de setembro|30\/09|30\/11/.test(frase(f))));
  ok("sem trabalho na fila, a frase é só a contagem da carteira",
     janela.chamadaDaCarteira("aberta", 0, 40) === "40 clientes na carteira.");

  /* o carimbo impresso no laudo passa a saber quando o número virou norma */
  const semNorma = motor.carimboAliquota(0.088, "2026-08-08T00:00:00Z");
  ok("sem origem, o carimbo é o de hoje: estimativa, não fixada",
     semNorma.fixada === false && /Resolução do Senado/.test(semNorma.fonte));
  const comNorma = motor.carimboAliquota(0.091, "2026-11-02T00:00:00Z", {
    fixada: true, fonte: "Resolução do Senado Federal nº 55/2026",
  });
  ok("com a norma publicada, o carimbo cita a norma e marca fixada",
     comNorma.fixada === true && comNorma.fonte === "Resolução do Senado Federal nº 55/2026", comNorma.fonte);
  ok("...e a nota do cenário alternativo deixa de chamá-lo de estimativa declarada",
     !/sensibilidade declarada/.test(comNorma.nota_alternativa), comNorma.nota_alternativa);

  /* a segunda rodada não pode gerar laudo mais pobre que a primeira: o laudo
     não recalcula nada, então o que não for congelado aqui não sai no papel */
  const respostas = { pj: 0.7, credito: 0.8, preco: 3, folha: 0.2 };
  const { resultado, parametros } = params.calcularEcongelar({
    respostas, anexo: 1, rbt12: 1_200_000, exercicio: 2027, param: null,
    origemPremissas: params.ORIGEM_RODADA, agora: "2026-11-02T00:00:00Z",
  });
  for (const campo of ["cenarios", "sensibilidade", "dinheiro", "carimbo", "partilha",
                       "motivo", "fator_r", "origens", "motor", "ddas", "rqMin", "absorcaoMax"]) {
    ok(`a rodada nova congela '${campo}' — o laudo lê e não recalcula`,
       parametros[campo] !== undefined, parametros[campo]);
  }
  ok("...e devolve o resultado do motor junto, para não calcular duas vezes",
     !!resultado.saida, resultado.saida);
  ok("os dois cenários de alíquota vão no congelado", Array.isArray(parametros.cenarios) && parametros.cenarios.length >= 2,
     parametros.cenarios?.length);

  /* a alíquota do banco manda sobre a constante — era o que não tinha porta */
  const comBanco = params.calcularEcongelar({
    respostas, anexo: 1, rbt12: 1_200_000, exercicio: 2027,
    param: { aliquota_cbs: 0.09, aliquota_ibs: 0.001, corte_s1: 0, fronteira_min: 0.8,
             fronteira_max: 1.2, fixada: true, fonte: "Resolução do Senado Federal nº 55/2026" },
    origemPremissas: "contador", agora: "2026-11-02T00:00:00Z",
  }).parametros;
  ok("a alíquota publicada no banco vence a constante do motor",
     Math.abs(comBanco.aliquota - 0.091) < 1e-9, comBanco.aliquota);
  ok("...e a procedência dela viaja para o carimbo do laudo",
     comBanco.carimbo.fixada === true, comBanco.carimbo);
}

/* ══ O ANUÁRIO — a peça de renovação (08/08/2026) ═══════════════════════════
   "Virou serviço" era só um rótulo: mudava a cor do botão e a informação
   morria ali. O que estes casos guardam é o comportamento de um documento que
   vai para a MESA DO CLIENTE do contador — e onde um número errado não é um bug
   de tela, é o escritório cobrando por trabalho que não fez.

   Três invariantes: o total só soma o que foi declarado; o trabalho invisível
   (analisado e descartado) aparece; e o corte de período segue a data do FATO,
   não a do registro. */
secao("O anuário — o que a Reforma exigiu no ano");
{
  const an = await import(path.join(TMP, "anuario.js"));
  const P = an.anoCivil(2026);
  const materia = (titulo) => ({ titulo, resumo: null, o_que_fazer: "providência", fonte: "Res. X", severidade: "alta", publicado_em: null, vigencia_em: null });
  const ponto = (o) => ({
    id: o.id ?? "p", status: o.status, nota: o.nota ?? null,
    criado_em: o.criado_em ?? "2026-03-10T00:00:00Z",
    tratado_em: o.tratado_em ?? null, virou_servico_em: o.virou_servico_em ?? null,
    honorario_centavos: o.honorario ?? null, materia: materia(o.titulo ?? "Norma"),
  });

  const base = [
    ponto({ id: "1", status: "virou_servico", virou_servico_em: "2026-05-02T00:00:00Z", honorario: 35000 }),
    ponto({ id: "2", status: "virou_servico", virou_servico_em: "2026-06-02T00:00:00Z" }), // sem valor
    ponto({ id: "3", status: "nao_se_aplica", tratado_em: "2026-04-01T00:00:00Z" }),
    ponto({ id: "4", status: "superado", tratado_em: "2026-04-02T00:00:00Z" }),
    ponto({ id: "5", status: "novo" }),
  ];
  const a = an.montarAnuario(base, [], P);

  ok("conta as normas que alcançaram a empresa no ano", a.pontos === 5, a.pontos);
  ok("o TRABALHO INVISÍVEL aparece: analisado e descartado é resultado",
     a.descartados === 2, a.descartados);
  ok("conta os serviços prestados", a.servicos === 2, a.servicos);
  ok("o total soma SÓ o que foi declarado", a.honorario_centavos === 35000, a.honorario_centavos);
  ok("...e diz quantos ficaram sem valor, em vez de esconder num total incompleto",
     a.servicos_sem_valor === 1, a.servicos_sem_valor);
  ok("o que segue em aberto é contado à parte", a.abertos === 1, a.abertos);
  ok("as linhas saem em ordem de tempo",
     a.linhas.map((l) => l.quando.slice(0, 7)).join("|") === "2026-03|2026-04|2026-04|2026-05|2026-06",
     a.linhas.map((l) => l.quando.slice(0, 10)));

  /* o desfecho é escrito para o EMPRESÁRIO: "nao_se_aplica" é vocabulário de
     fila de trabalho e não pode chegar ao papel */
  const textos = a.linhas.map((l) => l.desfecho).join(" ");
  ok("nenhum estado interno vaza para o documento",
     !/nao_se_aplica|virou_servico|superado|\bnovo\b/.test(textos), textos);
  ok("o descarte é dito como trabalho feito, não como ausência",
     /não alcança esta empresa/.test(an.desfechoDoPonto("nao_se_aplica").texto));
  ok("só 'virou serviço' é marcado como cobrável",
     an.desfechoDoPonto("virou_servico").cobravel === true &&
     an.desfechoDoPonto("tratado").cobravel === false);

  /* a nota do contador sobre AQUELE cliente vence o texto genérico da norma */
  const comNota = an.montarAnuario(
    [ponto({ id: "n", status: "tratado", tratado_em: "2026-07-01T00:00:00Z", nota: "migramos o emissor em 12/07" })],
    [], P
  );
  ok("a nota do contador vence o texto genérico da norma",
     comNota.linhas[0].detalhe === "migramos o emissor em 12/07", comNota.linhas[0].detalhe);

  /* o corte é pela data do FATO: tratar em janeiro de 2027 um ponto criado em
     dezembro de 2026 tem de aparecer no anuário de 2027, senão o trabalho de
     janeiro some do relatório do ano em que foi feito */
  const virada = [ponto({ id: "v", status: "tratado", criado_em: "2026-12-20T00:00:00Z", tratado_em: "2027-01-15T00:00:00Z" })];
  ok("o ponto tratado em 2027 NÃO entra no anuário de 2026",
     an.montarAnuario(virada, [], an.anoCivil(2026)).pontos === 0);
  ok("...e entra no de 2027, que é quando o trabalho aconteceu",
     an.montarAnuario(virada, [], an.anoCivil(2027)).pontos === 1);

  /* documentos: a prova material do serviço, recortada pelo mesmo período */
  const docs = [
    { tipo: "laudo", numero: 7, em: "2026-09-15T00:00:00Z" },
    { tipo: "termo", numero: null, em: "2025-09-15T00:00:00Z", assinado: true },
  ];
  ok("os documentos são recortados pelo período do relatório",
     an.montarAnuario([], docs, P).documentos.length === 1);

  /* a abertura: o caso mais difícil de cobrar é aquele em que nada precisou
     ser feito, e é o que o cliente mais confunde com "não fizeram nada" */
  const vazio = an.montarAnuario([], [], P);
  const aberturaVazia = an.aberturaDoAnuario(vazio, "ACME LTDA");
  ok("sem nenhuma norma, a abertura afirma o acompanhamento em vez de calar",
     /nenhuma das normas/.test(aberturaVazia) && /também é resultado/.test(aberturaVazia), aberturaVazia);
  const abertura = an.aberturaDoAnuario(a, "ACME LTDA");
  ok("com movimento, a abertura cita o volume, o descarte e os serviços",
     /5 normas/.test(abertura) && /2 foram analisadas/.test(abertura) && /2 viraram serviços/.test(abertura),
     abertura);

  /* a carteira: a pergunta que o próprio código dizia não saber responder */
  const carteira = an.resumirCarteira([
    { empresa_id: "e1", nome: "ACME", anuario: a },
    { empresa_id: "e2", nome: "BETA", anuario: an.montarAnuario([ponto({ id: "b", status: "virou_servico", virou_servico_em: "2026-08-01T00:00:00Z", honorario: 90000 })], [], P) },
    { empresa_id: "e3", nome: "SEM NADA", anuario: vazio },
  ], P);
  ok("empresa sem nenhum ponto não entra na conta da carteira",
     carteira.empresas_tocadas === 2, carteira.empresas_tocadas);
  ok("o total da carteira é a soma do declarado",
     carteira.honorario_centavos === 125000, carteira.honorario_centavos);
  ok("os destaques vêm por dinheiro, para a conversa de renovação começar certo",
     carteira.destaques[0].nome === "BETA", carteira.destaques.map((d) => d.nome));
  ok("e os serviços sem valor continuam visíveis no consolidado",
     carteira.servicos_sem_valor === 1, carteira.servicos_sem_valor);

  ok("R$ sai redondo — honorário não se fala em centavos",
     an.emReaisRedondos(125000) === "R$ 1.250", an.emReaisRedondos(125000));

  /* a ressalva é o que impede o total de ser lido como cobrança, economia ou
     promessa — as três leituras erradas de um número num papel com marca */
  ok("a ressalva nega apuração, cobrança e promessa de resultado",
     /não constitui apuração fiscal/.test(an.RESSALVA_ANUARIO) &&
     /cobrança/.test(an.RESSALVA_ANUARIO) &&
     /resultado futuro/.test(an.RESSALVA_ANUARIO));
  ok("...e deixa claro que o valor foi informado pelo escritório",
     /informados pelo próprio escritório/.test(an.RESSALVA_ANUARIO));
}

/* ================================ 12. O QUE SOBRA DEPOIS DA JANELA ======= */
secao("Radar sem critério e o calendário depois de setembro");
{
  /**
   * ═══════════════════════════════════════════════════════════════════════
   * ALERTA SEM CRITÉRIO ALCANÇAVA A BASE INTEIRA — 08/08/2026.
   * ═══════════════════════════════════════════════════════════════════════
   *
   * `afeta()` devolve `true` quando o critério não tem nenhuma dimensão — a
   * leitura certa para a aba Reforma, que é feed. No cockpit ela vira outra
   * coisa: o item publicado assim gera um apontamento para CADA empresa de
   * CADA escritório, e a fila de trabalho de todo mundo abre com o mesmo
   * aviso. A validação já DESCREVIA isso ("Alcança TODAS as empresas de todos
   * os escritórios") e não bloqueava nada — descrever o estrago não impede o
   * estrago.
   */
  const rf = await import(path.join(TMP, "radar-form.js"));

  const rascunho = (x = {}) => ({
    titulo: "Resolução fixa a janela de setembro",
    resumo: "A opção por apurar IBS/CBS fora do DAS vai de 1º a 30 de setembro de 2026.",
    o_que_fazer: "Abra a carteira e separe quem vende para PJ antes do dia 30.",
    fonte: "https://www.gov.br/receitafederal",
    publicado_em: "2026-08-05", vigencia_em: "2026-09-01",
    severidade: "alta", criterio: {}, ativo: true, no_cockpit: true, ...x,
  });

  ok("alerta sem critério nenhum NÃO publica",
     rf.bloqueado(rf.validar(rascunho())),
     rf.validar(rascunho()));

  ok("...e o erro diz o tamanho do estrago e a saída",
     rf.validar(rascunho()).some((p) => p.bloqueia && /todos os escritórios/.test(p.texto) && /notícia/.test(p.texto)),
     rf.validar(rascunho()));

  ok("com uma dimensão preenchida, o alerta volta a publicar",
     !rf.bloqueado(rf.validar(rascunho({ criterio: { anexos: [3] } }))),
     rf.validar(rascunho({ criterio: { anexos: [3] } })));

  ok("faixa, saída, CNAE ou 'só com análise' bastam — não é o anexo que salva",
     [{ faixas: ["A"] }, { saidas: ["S4"] }, { divisoes_cnae: ["62"] }, { somente_com_analise: true }]
       .every((c) => !rf.bloqueado(rf.validar(rascunho({ criterio: c })))));

  /* notícia é feed, não fila: continua podendo valer para todo mundo */
  ok("notícia sem critério continua publicando — quem decide é o no_cockpit",
     !rf.bloqueado(rf.validar(rascunho({ no_cockpit: false }))),
     rf.validar(rascunho({ no_cockpit: false })));

  /**
   * ═══════════════════════════════════════════════════════════════════════
   * A DATA DA PRÓXIMA JANELA EM DOIS LUGARES — 08/08/2026.
   * ═══════════════════════════════════════════════════════════════════════
   *
   * `lib/reguas.ts` tinha `const MARCOS_PROXIMA = "2027-03"`, cópia à mão do
   * `MARCOS.proxima_prevista` de `lib/janela.ts`. As duas nunca são lidas
   * juntas: uma decide quando a fase vira, a outra entra na chave de dedupe.
   * Mudar a de lá quando a data for publicada e esquecer a daqui não dá erro
   * — a fase muda no dia certo e a chave carimba o mês antigo, então o aviso
   * da janela nova não sai para quem recebeu o da anterior.
   */
  {
    const src = fs.readFileSync(path.join(RAIZ, "lib/reguas.ts"), "utf8");
    ok("a chave de dedupe não repete a data da próxima janela à mão",
       !/MARCOS_PROXIMA\s*=\s*["']\d{4}-\d{2}/.test(src),
       "achei a data escrita à mão em lib/reguas.ts");
    ok("...ela é derivada do MARCOS de lib/janela.ts",
       /import\s*\{[^}]*\bMARCOS\b[^}]*\}\s*from\s*["']\.\/janela["']/.test(src) &&
       /MARCOS_PROXIMA\s*=\s*MARCOS\.proxima_prevista/.test(src),
       "não achei a derivação de MARCOS.proxima_prevista");
  }

  /**
   * ═══════════════════════════════════════════════════════════════════════
   * O SILÊNCIO QUE COMEÇAVA EM 02/03/2027.
   * ═══════════════════════════════════════════════════════════════════════
   *
   * A categoria `janela` cobria `aliquota`, `cancelamento` e `efeito`. A fase
   * `proxima` — para onde o calendário vai e onde ele fica, já que não há fase
   * depois dela — não tinha régua nenhuma: dali em diante sobravam cutucada de
   * inatividade e cobrança.
   */
  {
    const src = fs.readFileSync(path.join(RAIZ, "lib/reguas.ts"), "utf8");
    ok("a fase `proxima` tem régua no planejador",
       /f\.fase\s*===\s*["']proxima["']/.test(src) && /monta\(\s*\n?\s*["']nova_janela["']/.test(src),
       "não achei o disparo da régua `nova_janela` na fase proxima");

    const mig = path.join(RAIZ, "supabase/migrations/0069_regua_da_proxima_janela.sql");
    const sql = fs.existsSync(mig) ? fs.readFileSync(mig, "utf8") : "";
    ok("o texto da régua nova está no banco, não no código",
       sql.includes("'nova_janela'") && /on conflict \(chave\) do nothing/.test(sql),
       sql === "" ? "migration 0069 não encontrada" : "faltou a chave ou o on conflict");
    ok("e o e-mail da janela prevista não promete resultado nem anuncia data não publicada",
       sql !== "" && !/economia|economizar|garantid[ao]|blindagem/i.test(sql) &&
       /depende de publicação/.test(sql),
       "o corpo da régua promete resultado ou trata a previsão como norma");
  }
}

/* ══ A PÁGINA QUE PROVA QUE O PRODUTO NÃO MENTE (08/08/2026) ═══════════════
   `/exemplo` é pública e o argumento dela é "confira com os seus olhos". Ela
   afirmava, em `lib/exemplo.ts` e na própria tela, que os CNPJs fictícios têm
   dígito verificador válido — e DEZ dos doze não tinham. A página não quebrava
   porque `triar()` não valida DV, mas qualquer contador que colasse um daqueles
   números no importador via a linha ser descartada pelo próprio produto.
   Afirmação verificável e falsa é o pior defeito que uma página de prova pode
   ter, e é o tipo de coisa que volta sozinha na próxima empresa inventada. */
secao("A carteira de exemplo é verificável");
{
  const ex = await import(path.join(TMP, "exemplo.js"));
  const cnpjlib = await import(path.join(TMP, "cnpj.js"));
  const carteira = ex.CARTEIRA_EXEMPLO;
  ok("a carteira de exemplo tem as doze empresas que a página anuncia",
     carteira.length === 12, carteira.length);
  const invalidos = carteira.filter((e) => !cnpjlib.cnpjValido(e.cnpj)).map((e) => e.cnpj);
  ok("TODOS os CNPJs do exemplo passam no dígito verificador",
     invalidos.length === 0, invalidos);
  /* e continuam fictícios: DV válido não pode virar desculpa para usar CNPJ de
     empresa real numa página aberta */
  ok("nenhum deles é o CNPJ de conferência usado nos testes de CNPJ",
     !carteira.some((e) => e.cnpj === "33000167000101"));
}

/* ══ UMA FRASE, NÃO SETE (08/08/2026) ══════════════════════════════════════
   A única frase idêntica nas seis páginas públicas estava no RODAPÉ. O H1 da
   home, o de /precos e o de /como-funciona vendiam três produtos diferentes, e
   a frase que de fato diferencia vivia no lead do hero e em nenhum outro lugar.
   Um contador decide em cinco segundos se aquilo é para ele; sete versões
   significam que nenhuma foi testada. Isto trava a decisão: a manchete das três
   páginas passa a falar da mesma coisa, e o texto vive em lib/proposta-de-valor. */
/* ============ 1h. AS DATAS DO SITE PÚBLICO ============================= */
/**
 * O SITE PUBLICAVA TRÊS DATAS REVOGADAS, e nada aqui olhava para ele.
 *
 * Achado em 04/12/2026, na rodada A3. `testes/janela.test.mjs` já proibia as
 * datas velhas — mas só no que sai de `lib/janela.ts`. As páginas públicas são
 * HTML portado, uma string gigante por arquivo, com as datas escritas à mão.
 * Elas ficaram dizendo:
 *
 *   "a primeira decisão fecha em 30/09"          → fechou em 30/10 (Res. 194/2026)
 *   "31/10/2026 · prazo para fixar a alíquota"   → é 15/12/2026
 *   "30/11/2026 · último dia para cancelar"      → é 20/12/2026
 *
 * Vinte e nove ocorrências em quatro páginas, no ar, enquanto o app já estava
 * certo. É o pior formato possível de defeito: o conserto foi feito, passou nos
 * testes, e metade do produto continuou errada porque aquela metade não é
 * TypeScript.
 *
 * A trava DERIVA as datas de `lib/janela.ts`, não repete nenhuma. Repetir aqui
 * criaria a terceira cópia — e a terceira cópia é como as duas primeiras
 * divergiram.
 *
 * O que ela proíbe é a data REVOGADA, com a norma que a revogou ao lado. O que
 * ela exige é que a página que fala de prazo fale do prazo VIVO: hoje a janela
 * da abertura, 31/12/2026, que é o único em que ainda se pode decidir.
 */
secao("Datas do site público (o HTML que os testes não alcançavam)");
{
  const jn = await import(path.join(TMP, "janela.js"));
  const diaMes = (iso) => {
    const [, m, d] = iso.split("-");
    return `${d}/${m}`;
  };

  /**
   * A TRAVA PROÍBE A AFIRMAÇÃO, NÃO A DATA — e isso é conserto da própria
   * trava, feito minutos depois de escrevê-la.
   *
   * A primeira versão vetava as strings "30/09", "31/10/2026" e "30/11/2026"
   * em qualquer lugar. Ela pegou o defeito real, e aí me barrou em duas frases
   * CERTAS:
   *
   *   "30/10/2026 — era 30/09, prorrogado pela Resolução CGSN 194/2026"
   *   "quem obteve CNPJ a partir de 31/10/2026"
   *
   * A primeira é a história, que a página deve contar em vez de esconder: o
   * contador que leu 30/09 em algum lugar precisa descobrir aqui que mudou. A
   * segunda é o INÍCIO da janela da abertura, que é 31/10 de verdade — a data
   * revogada era o prazo da alíquota, não essa.
   *
   * Uma trava que proíbe a string obrigaria a página a calar sobre a mudança,
   * e teria me feito apagar informação correta para ficar verde. Então ela
   * passou a olhar o CONTEXTO: a data só é defeito quando aparece como prazo
   * VIVO. Perto dela, dentro da mesma frase, tem de haver ou a marca de
   * revogação, ou um assunto diferente do que foi revogado.
   */
  const PROIBIDAS = [
    {
      nome: "30/09 como fechamento da janela",
      data: /30\/09|30 de setembro/g,
      /* é defeito quando fala de fechar/prazo e NÃO diz que mudou */
      viva: (ctx) => /fecha|prazo|janela|último dia|até/i.test(ctx),
      perdao: (ctx) => /prorrog|revogad|era 30\/09|194\/2026|j[áa] (passou|fechou)/i.test(ctx),
      agora: () => diaMes(jn.JANELA.fecha),
    },
    {
      nome: "31/10/2026 como prazo da alíquota",
      data: /31\/10\/2026|31\/10(?!\s*→)/g,
      viva: (ctx) => /al[íi]quota|refer[êe]ncia|Senado/i.test(ctx),
      perdao: (ctx) => /prorrog|revogad|194\/2026|abertura|obteve CNPJ/i.test(ctx),
      agora: () => diaMes(jn.MARCOS.aliquota_ate),
    },
    {
      nome: "30/11/2026 como prazo de cancelamento",
      data: /30\/11\/2026/g,
      viva: (ctx) => /cancel/i.test(ctx),
      perdao: (ctx) => /prorrog|revogad|194\/2026/i.test(ctx),
      agora: () => diaMes(jn.MARCOS.cancelavel_ate),
    },
  ];

  const PUBLICAS = ["app/page.tsx", "app/faq/page.tsx", "app/como-funciona/page.tsx", "app/guia/page.tsx"];
  const textoDe = (rel) => {
    const src = fs.readFileSync(path.join(RAIZ, rel), "utf8");
    const m = src.match(/const HTML = "([\s\S]*?)";\n/);
    return m ? JSON.parse('"' + m[1] + '"') : "";
  };

  const sujas = [];
  for (const rel of PUBLICAS) {
    const html = textoDe(rel);
    ok(`${rel} tem a string de HTML onde procurar`, html.length > 500, html.length);
    for (const r of PROIBIDAS) {
      r.data.lastIndex = 0;
      let m;
      while ((m = r.data.exec(html))) {
        /**
         * A FRASE, NÃO UMA JANELA DE CARACTERES — conserto da trava, 04/12/2026,
         * encontrado por sabotagem.
         *
         * A primeira versão olhava 180 caracteres de cada lado. Eu sabotei a
         * home escrevendo "A janela de opção fecha em 30/09/2026" num <h2> e a
         * trava PASSOU: o parágrafo seguinte menciona a Resolução 194/2026
         * legitimamente, caiu dentro dos 180, e o perdão disparou para uma
         * afirmação que não tinha nada a ver com ele.
         *
         * Perdão que atravessa frase é perdão geral: bastaria citar a norma uma
         * vez na página para liberar qualquer data errada nas redondezas. Agora
         * o contexto é o nó de texto (entre `>` e `<`), e dentro dele a oração
         * que contém a data. A marca de revogação tem de estar na MESMA frase
         * que a data — que é, aliás, o único lugar onde ela ajuda quem lê.
         */
        const abre = html.lastIndexOf(">", m.index);
        const fecha = html.indexOf("<", m.index);
        const no = html.slice(abre + 1, fecha < 0 ? html.length : fecha);
        const rel0 = m.index - (abre + 1);
        /* a oração: até o ponto anterior e o ponto seguinte, dentro do nó */
        const ini = Math.max(no.lastIndexOf(". ", rel0) + 2, 0);
        const fimP = no.indexOf(". ", rel0);
        const frase = no.slice(ini, fimP < 0 ? no.length : fimP + 1);

        if (!r.viva(frase)) continue;
        if (r.perdao(frase)) continue;
        sujas.push(`${rel} @${m.index}: ${r.nome} (hoje: ${r.agora()}) — "${frase.replace(/\s+/g, " ").slice(0, 160)}"`);
      }
    }
  }
  ok("nenhuma página pública afirma data revogada pela Resolução CGSN 194/2026",
     sujas.length === 0, sujas);

  /**
   * ═══════════════════════════════════════════════════════════════════════
   * E OS MÓDULOS TAMBÉM — extensão de 04/12/2026, e ela achou o pior caso.
   *
   * A versão de hoje desta trava varria só as páginas públicas, porque foi lá
   * que o defeito apareceu. `lib/` ficou de fora, e dentro de `lib/` estavam:
   *
   *   lib/termo.ts    "CANCELADA ... até 30 de novembro de 2026" e
   *                   "a alíquota só é fixada até 31/10/2026"
   *                   — num documento que o cliente ASSINA
   *   lib/laudo.ts    "a janela de 1º a 30 de setembro de 2026"
   *   lib/emails-cliente.ts, lib/brevo.ts   três e-mails com o prazo velho
   *   lib/curso.ts    cinco lugares
   *
   * Dezoito ocorrências em nove arquivos, em texto que chega ao usuário. Pior
   * que no site: o site se corrige num deploy, o termo assinado não.
   *
   * E DUAS TRAVAS ANTIGAS CRAVAVAM AS DATAS REVOGADAS — `/31\/10\/2026/` no
   * termo e `/30 de setembro/` no e-mail. Elas estavam certas quando foram
   * escritas; o que faltava era alguém reapontá-las quando a norma mudou. É a
   * terceira vez nesta semana que uma trava guarda a decisão de ontem.
   *
   * A varredura ignora comentário (`semComentarios`), porque o histórico DEVE
   * continuar citando as datas antigas: é assim que se sabe o que mudou.
   * ═══════════════════════════════════════════════════════════════════════
   */
  {
    /**
     * ───────────────────────────────────────────────────────────────────────
     * A VARREDURA PASSOU A COBRIR `components/` E `app/` — 04/12/2026, horas
     * depois de eu a escrever, e foi assim que o pior caso apareceu.
     *
     * A versão da manhã lia três coisas: o `const HTML` de quatro páginas
     * públicas e os arquivos do TOPO de `lib/`. Ficaram fora:
     *
     *   components/FolhaTermo.tsx:107   "prazo legal: 1 a 30 de setembro de
     *                                    2026" — CRAVADO no cabeçalho do
     *                                    documento que o cliente ASSINA
     *   components/LaudoFolha.tsx       a janela e o cancelamento, no laudo
     *   components/PropostaFolha.tsx    o prazo da proposta
     *   components/FolhaAbertura.tsx    o prazo da alíquota, no estudo
     *   CascaPublica, FormAnalise, Cockpit, ParametrosExercicio
     *   app/api/termo{,/lote}/route.ts  o ASSUNTO do e-mail ao cliente
     *   app/doc/relatorio, app/curso, app/exemplo, app/page.tsx (metadata),
     *   app/painel/indique, app/painel/negocio/emails
     *   lib/mailer/templates.ts         SUBDIRETÓRIO — `readdirSync` sem
     *                                    recursão não entra, e lá estavam
     *                                    dois e-mails com o prazo velho
     *
     * E O PADRÃO TINHA BURACO: `/30 de novembro de 2026/` exigia o ano, e
     * `lib/curso.ts` dizia "o cancelamento até 30 de novembro", sem ele.
     *
     * Eu havia consertado `lib/termo.ts` — o TEXTO das cláusulas — e deixado
     * a FOLHA que imprime o termo. Metade do documento certa, metade afirmando
     * prazo revogado, porque a varredura parou onde o defeito tinha aparecido
     * primeiro em vez de onde ele podia estar.
     *
     * O PERDÃO É ESCOPADO À ORAÇÃO, não à linha. Uma linha deste projeto pode
     * ser um HTML inteiro (`app/page.tsx` tem uma de 40 mil caracteres): perdão
     * por linha ali é perdão geral, e é exatamente o defeito que a sabotagem da
     * manhã pegou na versão de 180 caracteres.
     * ───────────────────────────────────────────────────────────────────────
     */
    const REVOGADAS = [
      {
        re: /31\/10\/2026/g,
        era: "prazo da alíquota",
        agora: diaMes(jn.MARCOS.aliquota_ate),
        /* 31/10 é também o INÍCIO da janela da abertura, e aí é data viva */
        perdao: /prorrog|revogad|194\/2026|abertura|obteve CNPJ|a partir de/i,
      },
      {
        re: /30\/11\/2026|30 de novembro/g,
        era: "prazo do cancelamento",
        agora: diaMes(jn.MARCOS.cancelavel_ate),
        perdao: /prorrog|revogad|194\/2026/i,
      },
      {
        re: /30\/09\/2026|30\/09(?!\/)|30 de setembro/g,
        era: "fechamento da janela geral",
        agora: diaMes(jn.JANELA.fecha),
        perdao: /prorrog|revogad|194\/2026|era 30\/09|j[áa] (passou|fechou)|fechou em/i,
      },
    ];

    /**
     * A ORAÇÃO EM VOLTA DA DATA. Corta em `<`, `>`, aspas, acento grave e fim
     * de linha — as fronteiras de nó de JSX e de literal de string — e em ". ".
     * Cortar demais torna a trava mais severa, nunca mais frouxa: é o lado
     * seguro para errar.
     */
    const fraseEm = (txt, idx) => {
      const corta = (c) => c === undefined || "<>\"`\n".includes(c);
      let i = idx;
      while (i > 0 && !corta(txt[i - 1]) && !(txt[i - 1] === " " && txt[i - 2] === ".")) i--;
      let j = idx;
      while (j < txt.length && !corta(txt[j]) && !(txt[j] === "." && (txt[j + 1] ?? " ") === " ")) j++;
      return txt.slice(i, j);
    };

    const arquivosDe = (dir) => {
      const fora = [];
      for (const e of fs.readdirSync(path.join(RAIZ, dir), { withFileTypes: true })) {
        const rel = `${dir}/${e.name}`;
        if (e.isDirectory()) fora.push(...arquivosDe(rel));
        else if (/\.tsx?$/.test(e.name)) fora.push(rel);
      }
      return fora;
    };

    const ALVOS = [...arquivosDe("lib"), ...arquivosDe("components"), ...arquivosDe("app")]
      /* lib/janela.ts é A FONTE das datas e cita as revogadas de propósito, no
         comentário que explica a prorrogação — e comentário já é ignorado, mas
         o arquivo fica fora por declaração, não por acidente */
      .filter((r) => r !== "lib/janela.ts");

    const sujos = [];
    for (const rel of ALVOS) {
      const src = semComentarios(fs.readFileSync(path.join(RAIZ, rel), "utf8"));
      src.split("\n").forEach((linha, i) => {
        /* o agente de venda guarda "30 de setembro" como GATILHO de busca: é o
           que a pessoa digita, e a resposta é que corrige. Linha de `algum:` é
           lista de termos de busca, não afirmação. */
        if (/^\s*algum:\s*\[/.test(linha)) return;
        for (const r of REVOGADAS) {
          r.re.lastIndex = 0;
          let m;
          while ((m = r.re.exec(linha))) {
            const frase = fraseEm(linha, m.index);
            if (r.perdao.test(frase)) continue;
            sujos.push(
              `${rel}:${i + 1} — ${r.era}, hoje ${r.agora}: "${frase.replace(/\s+/g, " ").trim().slice(0, 100)}"`
            );
          }
        }
      });
    }
    ok("nenhum módulo de lib/, components/ ou app/ afirma data revogada em texto que chega ao usuário",
       sujos.length === 0, sujos.slice(0, 10));

    /* e a varredura tem de estar olhando algo — sem isto, apagar um diretório
       do caminho deixaria a trava verde e cega */
    ok(`a varredura cobriu ${ALVOS.length} arquivos de lib/, components/ e app/`,
       ALVOS.length > 200 && ALVOS.some((r) => r.startsWith("components/"))
         && ALVOS.some((r) => r.startsWith("app/api/")) && ALVOS.some((r) => r.includes("/mailer/")),
       ALVOS.length)
  }

  /* e a página que fala de prazo tem de falar do que está VIVO. Hoje é a
     abertura: quem obteve CNPJ a partir de 31/10 decide até 31/12. Sem esta
     metade, passar a varredura seria fácil — bastava apagar toda data. */
  const home = textoDe("app/page.tsx");
  ok("a home diz até quando a janela da abertura corre",
     home.includes(diaMes(jn.MARCOS.abertura_ate)) || home.includes("31/12/2026"),
     diaMes(jn.MARCOS.abertura_ate));
  ok("...e diz que na abertura o efeito pode valer desde o início da atividade",
     /in[íi]cio da atividade/i.test(home));
}

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * A FOLHA DO TERMO DA ABERTURA — T4, 04/12/2026.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * A suíte pura (testes/termo-abertura.test.mjs) prova o CONTEÚDO. Estas travas
 * provam o que só se vê no componente, e são três coisas que já deram defeito
 * neste projeto:
 *
 *  1. QUE A FOLHA SE RECUSE A IMPRIMIR com impedimento, e que a recusa venha
 *     ANTES do markup. Um `if` que devolve o aviso depois de montar o documento
 *     é um `if` que não protege nada.
 *
 *  2. QUE A DECISÃO SAIA EM BRANCO. É o defeito que o termo de carteira levou
 *     meses para corrigir: o cliente assinava embaixo de uma decisão que nunca
 *     declarou. Três caixas vazias, nenhuma marcada.
 *
 *  3. QUE A ROTA SEJA ALCANÇÁVEL. Rota que a interface não linka é código que
 *     apodrece — e aqui o custo é a proposição 3 da pesquisa não acontecer em
 *     campo porque ninguém achou o botão.
 */
/**
 * A CONTA EM SEIS PASSOS NA ABERTURA — T2, 04/12/2026.
 *
 * A trava guarda a decisão de NÃO escrever uma segunda memória de cálculo. A
 * abertura usa `memoriaDeCalculo` do laudo de carteira; se alguém a reescrever
 * aqui, as duas divergem na primeira correção de motor — num produto cuja
 * seção 5 promete reprodutibilidade.
 *
 * E guarda a nota do RBT12: a função rotula o divisor como "RBT12" porque é a
 * da carteira, e na abertura aquele número é a receita anual PROJETADA. Rótulo
 * certo no lugar errado é a mesma classe de defeito do -Infinity da M3 — uma
 * afirmação correta onde ela engana.
 */
/**
 * ═══════════════════════════════════════════════════════════════════════════
 * O COMPARADOR E O MOTOR RESPONDEM PERGUNTAS DIFERENTES — e a trava é a
 * FRONTEIRA DERIVADA, não a contagem da grade.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * `lib/abertura.ts` decide não substituir `recomendado` (família de regime) por
 * `decisao` (híbrido dentro do Simples) — e eu quase tratei uma como versão
 * melhor da outra. A justificativa estava escrita como "medido em cinco casos".
 * Cinco casos não sustentam decisão de arquitetura; a medição de 7.560 está
 * agora no comentário, com a divergência de 7,05%.
 *
 * O QUE SE TRAVA AQUI NÃO É AQUELA CONTAGEM. Número de grade muda quando a
 * grade muda, e uma trava assim ou vira ruído ou vira cimento. O que se trava é
 * a FRONTEIRA do S5, que é derivável:
 *
 *     S5  ⟺  cl ≤ 0  ⟺  a × (1 − cred) ≤ dDAS  ⟺  cred ≥ 1 − dDAS ÷ a
 *
 * Na primeira medição o S5 não apareceu nenhuma vez, e a conclusão fácil era
 * "o S5 não acontece na abertura". Era limite da grade: `cred` ia até 0,4 e a
 * fronteira está em 0,709 para o dDAS típico. Varrendo até 0,9 ele aparece a
 * partir de 0,7, onde a fórmula manda. A trava garante que motor e fórmula não
 * descolem — e que uma grade pobre não produza outra vez a conclusão errada.
 */
secao("Comparador × motor na abertura: a fronteira do S5 é derivada");
{
  const ab = await import(path.join(TMP, "abertura.js"));
  const cp = await import(path.join(TMP, "comparativo.js"));
  const mt = await import(path.join(TMP, "motor.js"));
  const a = mt.PARAMETROS_2027.aliquota;

  let casos = 0, fora = [], viuS5 = 0, viuOutras = 0;
  for (const setor of ["servicos", "comercio", "industria", "construcao"])
    for (const receita_mensal of [15000, 60000, 250000])
      for (const venda_pj of [0.5, 1])
        for (const clientes_credito of [0.5, 1])
          for (const compras_credito of [0, 0.2, 0.4, 0.6, 0.65, 0.7, 0.75, 0.8, 0.9]) {
            const est = ab.estudarAbertura(
              { ...ab.ENTRADA_PADRAO, setor, receita_mensal, venda_pj, clientes_credito, compras_credito },
              cp.PREMISSAS_PADRAO
            );
            const d = est.decisao;
            if (!d) continue;
            casos++;
            /* a fronteira, com a margem de um décimo de ponto percentual para
               não acusar o caso que cai exatamente nela */
            const limite = 1 - d.das / a;
            const deveriaPoder = compras_credito >= limite - 0.001;
            if (d.saida === "S5") {
              viuS5++;
              if (!deveriaPoder) fora.push({ setor, compras_credito, das: d.das, limite, saida: d.saida });
            } else {
              viuOutras++;
              /**
               * O ESCAPE ERA GENEROSO DEMAIS — conserto encontrado por
               * sabotagem, 04/12/2026.
               *
               * A primeira versão aceitava qualquer saída acima da fronteira
               * desde que `cl ≤ 0`. Sabotei a árvore trocando `cl <= EPS` por
               * `cl <= EPS - 0.01`: os casos com −0,01 < cl ≤ 0 passaram a sair
               * como S4, e a minha trava CALOU — porque `cl ≤ 0` continuava
               * valendo. Três suítes antigas acusaram; a minha, que existe
               * justamente para guardar esta fronteira, não.
               *
               * A regra exata é a ORDEM DA ÁRVORE: o único teste antes do S5 é
               * `rq < rqMin → S1`. Logo
               *
               *     rq ≥ rqMin  e  cl ≤ 0   ⟹   S5, sem exceção.
               *
               * Sem a condição do rq a trava acusaria o S1 legítimo de receita
               * qualificada abaixo do piso.
               */
              if (d.resultado.rq >= (mt.PARAMETROS_2027.rqMin ?? 0.3) && d.resultado.cl <= 0) {
                fora.push({ motivo: "cl ≤ 0 com rq acima do piso e saída ≠ S5",
                            setor, compras_credito, cl: d.resultado.cl, rq: d.resultado.rq, saida: d.saida });
              } else if (compras_credito >= limite + 0.001 && d.resultado.cl > 0) {
                fora.push({ motivo: "acima da fronteira e cl > 0",
                            setor, compras_credito, cl: d.resultado.cl, limite, saida: d.saida });
              }
            }
          }

  ok(`a fronteira do S5 (cred ≥ 1 − dDAS ÷ a) fecha em ${casos} casos`, fora.length === 0, fora.slice(0, 4));
  ok("a varredura alcança o S5 — grade que não o alcança produz a conclusão errada", viuS5 > 0, viuS5);
  ok("...e também os outros casos, senão a trava seria vazia", viuOutras > 0, viuOutras);

  /* e as duas respostas continuam sendo DUAS: o comparador não decide o híbrido */
  const est = ab.estudarAbertura(
    { ...ab.ENTRADA_PADRAO, setor: "comercio", receita_mensal: 60000, venda_pj: 1, clientes_credito: 1, compras_credito: 0.8 },
    cp.PREMISSAS_PADRAO
  );
  ok("num caso de optar, o comparador ainda indica o Simples unificado",
     /Simples/i.test(est.recomendado?.nome ?? ""), est.recomendado?.nome);
  ok("...e o motor manda optar — é a divergência que o produto existe para ver",
     est.decisao?.saida === "S4" || est.decisao?.saida === "S5", est.decisao?.saida);
}

/**
 * A TABELA DO ANEXO NO LAUDO: exercício congelado e divergência declarada.
 *
 * `tabelaDoAnexo` lia `ANEXOS_SIMPLES` cru — a constante VIVA — a dois
 * parágrafos do comentário que explica por que isso é defeito. O conserto de
 * 08/08 foi aplicado à SUBSTITUIÇÃO da memória de cálculo e não à TABELA
 * impressa abaixo dela: num laudo anterior à correção da 6ª faixa, as duas
 * seções mostravam células diferentes para a mesma linha.
 */
/**
 * ═══════════════════════════════════════════════════════════════════════════
 * DOCUMENTO NÃO LÊ CONSTANTE VIVA — a generalização do defeito do dia.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * Achei a mesma forma TRÊS VEZES em 04/12/2026:
 *
 *   · a memória de cálculo da abertura, recalculada ao renderizar — defeito
 *     que eu mesmo introduzi uma hora antes, no commit do T2;
 *   · `tabelaDoAnexo`, lendo `ANEXOS_SIMPLES` cru a dois parágrafos do
 *     comentário que explica por que isso é defeito;
 *   · o prazo legal cravado no cabeçalho do termo assinado.
 *
 * E ela já tinha aparecido antes: a lista de ciência viva impressa em 21 termos
 * já emitidos (05/08) e a substituição da memória de cálculo buscando a tabela
 * de hoje (08/08). Cinco instâncias da mesma forma, em cinco lugares, achadas
 * uma por uma. Trava por instância não pega a sexta.
 *
 * A VARREDURA: toda função exportada dos módulos de DOCUMENTO que recebe um
 * objeto congelado (uma análise gravada, um estudo emitido, o snapshot de um
 * termo) não pode referenciar tabela, parâmetro ou entrada do motor. Quem
 * precisa do número ou o recebe congelado, ou é exceção DECLARADA aqui.
 *
 * A LISTA DE EXCEÇÕES É CONFERIDA NOS DOIS SENTIDOS. Exceção que sobra depois
 * de o motivo dela acabar deixa de ser exceção e passa a ser permissão — então
 * uma entrada que não corresponde mais a nada no código FAZ A TRAVA FALHAR, do
 * mesmo jeito que uma referência não declarada. É a diferença entre lista
 * auditada e lista esquecida.
 */
secao("Documento não lê constante viva (a forma do defeito, não a instância)");
{
  const CONGELADOS = ["AnaliseGravada", "BaseDaMemoria", "EstudoAbertura", "ParteDecisaoDoTermo"];
  const VIVAS = ["ANEXOS_SIMPLES", "PARAMETROS_2027", "TETOS", "SUBLIMITE", "dDASefetivo", "decidir("];
  /* A LISTA CRESCEU depois de eu conferir o que ela deixava fora: `lib/abertura.ts`
     e `lib/etapa1.ts` também recebem objeto congelado (e estão limpos), e
     `lib/recalculo.ts` é o módulo cuja FUNÇÃO é recalcular — o que o põe aqui
     como exceção declarada, não como ausência. Varredura que não varre o
     módulo mais perigoso é varredura que dá sossego. */
  const MODULOS = ["lib/laudo.ts", "lib/termo.ts", "lib/termo-abertura.ts",
                   "lib/abertura.ts", "lib/etapa1.ts", "lib/recalculo.ts",
                   /* as duas casas novas de 07/12/2026, da separação do
                      instrumento: a memória de cálculo e as cláusulas de
                      ciência saíram dos módulos de carteira */
                   "lib/memoria.ts", "lib/ciencia.ts"];

  /* cada exceção com o motivo pelo qual ela é legítima HOJE */
  const PERMITIDAS = [
    /**
     * `lib/recalculo.ts` É A EXCEÇÃO DE PROJETO, e é só ela.
     *
     * Este módulo existe para rodar o motor de HOJE sobre a análise de ontem e
     * detectar que ela se contradiz — o caso Transportadora Rota Certa, de
     * 05/08/2026: cl negativo gravado como S4, com o título dizendo
     * "condicionado a repasse" e o fundamento dizendo "não depende de
     * renegociar com ninguém", no mesmo cartão.
     *
     * A diferença entre ele e o defeito que esta seção varre é QUANDO: aqui o
     * recálculo acontece na EMISSÃO, e o resultado é congelado de novo. O
     * defeito é recalcular na RENDERIZAÇÃO, quando o documento já existe.
     */
    {
      modulo: "lib/recalculo.ts", funcao: "parametrosCongelados", constante: "PARAMETROS_2027",
      porque: "monta os parâmetros de hoje para comparar com os congelados — é o que detecta a defasagem",
    },
    {
      modulo: "lib/recalculo.ts", funcao: "recalcular", constante: "decidir(",
      porque: "roda o motor de hoje sobre a análise de ontem, na emissão, e congela o resultado de novo",
    },
    {
      /* mudou de lib/laudo.ts para lib/memoria.ts em 07/12/2026, e a conferência
         nos dois sentidos acusou a entrada obsoleta na mesma rodada — que é o
         que ela existe para fazer */
      modulo: "lib/memoria.ts", funcao: "memoriaDeCalculo", constante: "ANEXOS_SIMPLES",
      porque:
        "reserva declarada para as análises anteriores a 08/08/2026, que não têm as células " +
        "nominal/deduzir gravadas no DDAS. Sem ela a substituição sairia vazia, e vazio é pior " +
        "que a tabela de hoje num documento que avisa qual usou.",
    },
  ];

  const achadas = [];
  for (const rel of MODULOS) {
    const src = semComentarios(fs.readFileSync(path.join(RAIZ, rel), "utf8"));
    const re = /export function (\w+)\(([^)]*)\)/g;
    let m;
    while ((m = re.exec(src))) {
      const [, nome, args] = m;
      if (!CONGELADOS.some((c) => args.includes(c))) continue;
      const fim = src.indexOf("\nexport ", m.index + m[0].length);
      const corpo = src.slice(m.index + m[0].length, fim < 0 ? src.length : fim);
      for (const viva of VIVAS) if (corpo.includes(viva)) achadas.push({ modulo: rel, funcao: nome, constante: viva });
    }
  }

  const chave = (x) => `${x.modulo}·${x.funcao}·${x.constante}`;
  const permitidas = new Set(PERMITIDAS.map(chave));
  const naoDeclaradas = achadas.filter((x) => !permitidas.has(chave(x)));
  ok("nenhuma função de documento lê constante viva sem exceção declarada",
     naoDeclaradas.length === 0, naoDeclaradas);

  /* e o outro sentido: exceção que não corresponde a nada é permissão esquecida */
  const vistas = new Set(achadas.map(chave));
  const obsoletas = PERMITIDAS.filter((x) => !vistas.has(chave(x)));
  ok("nenhuma exceção sobrou na lista depois de o motivo dela acabar",
     obsoletas.length === 0, obsoletas.map((x) => `${x.funcao} → ${x.constante}`));

  /* e a varredura tem de estar olhando funções de verdade */
  let cobertas = 0;
  for (const rel of MODULOS) {
    const src = semComentarios(fs.readFileSync(path.join(RAIZ, rel), "utf8"));
    const re = /export function (\w+)\(([^)]*)\)/g;
    let m;
    while ((m = re.exec(src))) if (CONGELADOS.some((c) => m[2].includes(c))) cobertas++;
  }
  ok(`a varredura cobriu ${cobertas} funções que recebem objeto congelado`, cobertas >= 20, cobertas);
  ok("...e inclui lib/recalculo.ts, o módulo que mais podia escapar",
     MODULOS.includes("lib/recalculo.ts"));
}

secao("A tabela do anexo no laudo não é a de hoje por acidente");
{
  const ld = await import(path.join(TMP, "laudo.js"));
  const mt = await import(path.join(TMP, "motor.js"));

  const base = (ddas) => ({ saida: "S1", rq: 0.5, ch: 0.09, cl: 0.06, re: 0.12, fc: 0.08,
                            respostas: {}, parametros: { ddas } });
  const vivo = mt.dDASefetivo(3, 900000);
  const t1 = ld.tabelaDoAnexo(base(vivo));
  ok("a tabela do anexo sai", t1 != null && t1.linhas.length > 0, t1?.linhas?.length);
  ok("...e sem divergência quando as células congeladas são as de hoje",
     t1?.divergencia === null, t1?.divergencia);

  /* célula congelada diferente da de hoje = laudo anterior à correção */
  const t2 = ld.tabelaDoAnexo(base({ ...vivo, nominal: vivo.nominal + 0.01 }));
  ok("célula congelada divergente é DECLARADA, não calada", t2?.divergencia != null);
  ok("...e o aviso diz que a conta acima usa a congelada",
     /c[ée]lulas congeladas na emiss[ãa]o/.test(t2?.divergencia ?? ""), t2?.divergencia);
  ok("...e que a tabela impressa é a de hoje",
     /vigente hoje/.test(t2?.divergencia ?? ""));

  /* e a função não volta a ler a constante viva por padrão */
  const fonte = semComentarios(fs.readFileSync(path.join(RAIZ, "lib/laudo.ts"), "utf8"));
  const i = fonte.indexOf("export function tabelaDoAnexo");
  /* o corpo vai até a PRÓXIMA declaração exportada: cortar no primeiro "\n}"
     caía dentro da chave de fechamento do tipo de retorno, e a trava media
     a assinatura em vez da implementação — passando a acusar o que não devia */
  const corpo = fonte.slice(i, fonte.indexOf("\nexport ", i + 10));
  ok("tabelaDoAnexo lê o exercício congelado, não ANEXOS_SIMPLES",
     /anexoNoExercicio\(d\.anexo, d\.exercicio\)/.test(corpo) && !/ANEXOS_SIMPLES/.test(corpo),
     corpo.replace(/\s+/g, " ").slice(0, 160));

  const folha = semComentarios(fs.readFileSync(path.join(RAIZ, "components/LaudoFolha.tsx"), "utf8"));
  ok("e a folha imprime a divergência quando existe", /anexoTab\.divergencia &&/.test(folha));
}

/**
 * ═══════════════════════════════════════════════════════════════════════════
 * W2 — AS QUATRO TABELAS E A CLASSE DE ACESSO (WordPress + MySQL).
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * O porte para WordPress existe por uma razão de pesquisa, não de engenharia: a
 * seção 5 do projeto promete manutenção até 2033 e entrega a não-especialistas.
 * Quem mantém Next + Supabase em 2031 contrata especialista; PHP + MySQL em
 * hospedagem compartilhada, qualquer freelancer do país mantém.
 *
 * O PREÇO DISSO É A RLS. No Postgres o isolamento entre escritórios morava no
 * BANCO: consulta sem filtro de tenant não devolvia linha. O MySQL não tem
 * isso, e o isolamento passa a ser propriedade do CÓDIGO — que se perde na
 * terceira alteração, feita por quem não escreveu o código, se ninguém
 * verificar.
 *
 * A W2 está pronta quando "o teste do SQL fora da classe existe e passa". Ele
 * é a seção 1 da suíte PHP. As outras seis existem porque aquela sozinha não
 * basta: proibir SQL fora da classe não diz nada sobre o SQL de dentro.
 *
 * O QUE ESTA SUÍTE NÃO PROVA, e é dito em vez de simulado: não há MySQL neste
 * ambiente nem candidato no apt, então não existe aqui o teste que põe duas
 * linhas de dois escritórios num banco e mostra que um não lê a do outro. O que
 * ela prova é ONDE O ESCOPO MORA — que o id do escritório entra no SQL final
 * como literal vindo de `get_current_user_id()`, que trocar o usuário troca o
 * literal, e que nenhuma consulta sai sem ele. Banco simulado em SQLite daria
 * passe falso: ENUM, INET6_ATON, SHA2 e UPDATE multi-tabela não existem lá, e
 * eu estaria testando a tradução.
 */
/**
 * ═══════════════════════════════════════════════════════════════════════════
 * A FRONTEIRA DO INSTRUMENTO — regimenaabertura.com.br.
 * ═══════════════════════════════════════════════════════════════════════════
 *
 * DECISÃO DE ESCOPO, 07/12/2026: o instrumento da pesquisa é só a ABERTURA, em
 * domínio próprio, separado do SaaS de carteira que fica em enquadria.com.br.
 *
 * O MOTIVO NÃO É ARRUMAÇÃO DE CÓDIGO. Está na seção 5 do projeto, citada no
 * próprio roadmap: "sem ligação com atividade comercial do autor". Se o
 * instrumento é o mesmo código, a mesma marca e o mesmo deploy de um SaaS pago
 * do pesquisador, a seção de conflito de interesse fica mais difícil de
 * escrever — e é isso que o comitê de ética lê.
 *
 * MEDIDO ANTES: 12 módulos de 77, e dois deles eram de carteira — `laudo.ts`
 * (1.322 linhas) entrava inteiro para o estudo usar `memoriaDeCalculo`, e
 * `termo.ts` (592) para o termo da abertura usar `CIENCIA_DOS_EFEITOS`. Eram
 * 1.914 linhas carregadas por ~250 de conteúdo real. As duas peças mudaram de
 * casa — `lib/memoria.ts` e `lib/ciencia.ts` — e foram MOVIDAS, não copiadas: a
 * regra das duas verdades continua valendo, e a lista de ciência é justamente a
 * que já apareceu em três cópias divergentes num documento assinado.
 *
 * ───────────────────────────────────────────────────────────────────────────
 * AS SEMENTES SÃO DE DOMÍNIO, NÃO DE ROTA, e isso é a definição útil.
 *
 * A rota `app/api/abertura/route.ts` importa `supabase-server`; a tela importa
 * o cliente de navegador. Nada disso porta para o WordPress — lá o PHP guarda e
 * o motor roda no navegador. O que o fechamento mede é O QUE TEM DE SOBREVIVER
 * AO PORTE: o motor e os módulos de domínio que o estudo, a classificação e o
 * termo usam. Infraestrutura do Next não entra porque não vai.
 *
 * A CONFERÊNCIA É NOS DOIS SENTIDOS. Módulo que aparecer sem estar declarado
 * falha — é a fronteira sendo furada. E módulo declarado que não aparecer mais
 * também falha, porque lista que guarda o que já não existe deixa de ser
 * fronteira e passa a ser documento histórico.
 */
secao("A fronteira do instrumento (regimenaabertura.com.br)");
{
  const SEMENTES = [
    "lib/abertura.ts", "lib/etapa1.ts", "lib/termo-abertura.ts", "lib/caso.ts", "lib/motor-hash.ts",
    "components/FolhaAbertura.tsx", "components/FolhaTermoAbertura.tsx", "components/EstudoDeAbertura.tsx",
  ];
  /* o fechamento declarado: alterar esta lista é decidir, e é a intenção */
  const DECLARADO = [
    "lib/abertura.ts", "lib/caso.ts", "lib/ciencia.ts", "lib/comparativo.ts", "lib/escritorio.ts",
    "lib/etapa1.ts", "lib/impressao.ts", "lib/janela.ts", "lib/memoria.ts", "lib/motor-hash.ts",
    "lib/motor.ts", "lib/termo-abertura.ts",
  ];
  /* os módulos que são do PRODUTO COMERCIAL. Nenhum pode entrar, nunca — e
     nomeá-los aqui é mais forte que "nada fora da lista", porque diz o que a
     regra está protegendo. */
  const CARTEIRA = ["lib/laudo.ts", "lib/termo.ts", "lib/cockpit.ts", "lib/csv.ts", "lib/esign.ts",
                    "lib/venda.ts", "lib/proposta.ts", "lib/reguas.ts", "lib/negocio.ts",
                    "lib/curso.ts", "lib/anuario.ts", "lib/site.ts", "lib/recalculo.ts"];

  const importesDe = (p) => {
    const src = fs.readFileSync(path.join(RAIZ, p), "utf8");
    return [...src.matchAll(/from\s+"(?:@\/)?(lib\/[\w/-]+|\.\/[\w/-]+)"/g)].map((m) => m[1]);
  };
  const resolver = (base, mod) => {
    const alvo = mod.startsWith("lib/")
      ? mod
      : path.posix.normalize(path.posix.join(path.posix.dirname(base), mod));
    for (const ext of [".ts", ".tsx"]) {
      if (fs.existsSync(path.join(RAIZ, alvo + ext))) return alvo + ext;
    }
    return null;
  };

  const vistos = new Set();
  const fila = [...SEMENTES];
  while (fila.length) {
    const p = fila.pop();
    if (vistos.has(p) || !fs.existsSync(path.join(RAIZ, p))) continue;
    vistos.add(p);
    for (const m of importesDe(p)) {
      const q = resolver(p, m);
      if (q) fila.push(q);
    }
  }
  const fechamento = [...vistos].filter((x) => x.startsWith("lib/")).sort();

  const intrusos = fechamento.filter((x) => !DECLARADO.includes(x));
  ok("o instrumento não importa nada fora do fechamento declarado", intrusos.length === 0, intrusos);

  const ausentes = DECLARADO.filter((x) => !fechamento.includes(x));
  ok("nenhum módulo declarado saiu do fechamento sem a lista ser atualizada",
     ausentes.length === 0, ausentes);

  const comerciais = fechamento.filter((x) => CARTEIRA.includes(x));
  ok("nenhum módulo do produto comercial entra no instrumento — seção 5, sem ligação com atividade comercial",
     comerciais.length === 0, comerciais);

  /* e a varredura tem de estar medindo algo: fechamento vazio passaria tudo */
  const linhas = fechamento.reduce(
    (n, x) => n + fs.readFileSync(path.join(RAIZ, x), "utf8").split("\n").length, 0);
  ok(`o fechamento tem ${fechamento.length} módulos e ${linhas} linhas`,
     fechamento.length >= 10 && linhas > 3000, { modulos: fechamento.length, linhas });

  /* as duas peças que mudaram de casa continuam com UMA casa */
  const memoria = semComentarios(fs.readFileSync(path.join(RAIZ, "lib/memoria.ts"), "utf8"));
  ok("memoria.ts declara a forma que lê, em vez de importar o tipo da carteira",
     /export interface BaseDaMemoria/.test(memoria) && !/from "\.\/laudo"/.test(memoria));
  const ciencia = semComentarios(fs.readFileSync(path.join(RAIZ, "lib/ciencia.ts"), "utf8"));
  ok("ciencia.ts não importa de termo.ts — a dependência foi invertida, não duplicada",
     !/from "\.\/termo"/.test(ciencia) && /CIENCIA_DOS_EFEITOS/.test(ciencia));
  const termo = semComentarios(fs.readFileSync(path.join(RAIZ, "lib/termo.ts"), "utf8"));
  ok("e termo.ts reexporta em vez de ter a própria cópia",
     /export \{[^}]*CIENCIA_DOS_EFEITOS[^}]*\} from "\.\/ciencia"/.test(termo)
       && !/export const CIENCIA_DOS_EFEITOS/.test(termo));
}

secao("W2 · as quatro tabelas e a classe de acesso (PHP/MySQL)");
{
  const DIR = path.join(RAIZ, "wordpress/enquadria-abertura");
  const temPhp = (() => {
    try { return spawnSync("php", ["-v"], { encoding: "utf8" }).status === 0; } catch { return false; }
  })();

  if (!fs.existsSync(DIR)) {
    ok("o plugin da W2 existe", false, DIR);
  } else if (!temPhp) {
    ambiente("suíte da W2 (classe de acesso)", "php não encontrado no PATH");
  } else {
    /* 1 — o lint de verdade, em todos os arquivos. `php -l` é parser real:
       pega o que varredura de texto não pega. */
    const phps = [];
    const varrer = (dir) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) varrer(p);
        else if (e.name.endsWith(".php")) phps.push(p);
      }
    };
    varrer(DIR);
    const quebrados = phps.filter(
      (p) => spawnSync("php", ["-l", p], { encoding: "utf8" }).status !== 0
    );
    ok(`os ${phps.length} arquivos PHP do plugin compilam`, quebrados.length === 0,
       quebrados.map((p) => path.relative(RAIZ, p)));
    ok("e há arquivo PHP para compilar", phps.length >= 4, phps.length);

    /* 2 — a suíte PHP, contada como as outras: pelo número de asserções que
       ela imprimiu, não pelo código de saída só */
    const r = spawnSync("php", [path.join(DIR, "testes/teste-acesso.php")],
      { encoding: "utf8", cwd: DIR });
    const saida = (r.stdout || "") + (r.stderr || "");
    const total = (saida.match(/^ok:/gm) || []).length;
    ok(`suíte da W2 (${total} asserções)`, r.status === 0,
       r.status === 0 ? undefined : saida.split("\n").filter((l) => l.startsWith("FALHOU")).slice(0, 6));
    /* e ela tem de ter rodado de verdade: suíte que morre no require imprime
       zero asserções e sairia como "0 asserções" sem ninguém notar */
    ok("...e ela imprimiu asserções, em vez de morrer no require", total >= 100, total);

    /* 3 — o "pronto quando" da W2, conferido daqui também: a trava do SQL fora
       da classe tem de EXISTIR no arquivo de teste. Sem esta linha, alguém que
       apagasse aquela seção deixaria a suíte verde e a W2 sem a peça dela. */
    const suite = fs.readFileSync(path.join(DIR, "testes/teste-acesso.php"), "utf8");
    /* A ASSERÇÃO ANTERIOR AQUI ERA REGEX QUE EU NÃO CONSEGUIA GARANTIR QUE
       MEDIA ALGO: três alternativas de escape, e bastava uma casar por acidente
       para ela ficar verde para sempre. Trocada pela mensagem da própria
       asserção, que é texto literal e sabotável. */
    ok("a suíte da W2 contém a trava do SQL fora da classe",
       suite.includes("nenhum \\$wpdb-> fora da classe de acesso"));
    ok("...e a trava confere quantos arquivos varreu, para não passar cega",
       /passe cego/.test(suite));
  }
}

secao("A conta em seis passos, na abertura (T2)");
{
  const ab = await import(path.join(TMP, "abertura.js"));
  const cp = await import(path.join(TMP, "comparativo.js"));
  const caso = { ...ab.ENTRADA_PADRAO, receita_mensal: 60000, venda_pj: 0.9, clientes_credito: 0.6, setor: "servicos" };
  const passos = ab.memoriaDaAbertura(caso, cp.PREMISSAS_PADRAO);

  ok("a memória da abertura sai com os passos do laudo", passos.length >= 6, passos.length);
  ok("...cada passo com fórmula, substituição e resultado",
     passos.every((p) => p.passo && p.formula && p.substituicao && p.resultado),
     passos.find((p) => !(p.passo && p.formula && p.substituicao && p.resultado)));
  ok("...e nenhum resultado quebrado",
     !passos.some((p) => /Infinity|NaN|undefined/.test(`${p.substituicao}${p.resultado}`)),
     passos.map((p) => p.resultado));

  /* a alíquota da substituição é a VIVA, não a de ontem: 11,3% desde a M1 */
  const mt = await import(path.join(TMP, "motor.js"));
  const ch = passos.find((p) => /Carga h[íi]brida/.test(p.passo));
  ok("a substituição usa a alíquota viva do motor",
     ch != null && ch.substituicao.includes(mt.PARAMETROS_2027.aliquota.toFixed(4).replace(".", ",")),
     ch?.substituicao);

  /* premissa em branco: memória vazia, não memória com rq = 0 */
  ok("sem a resposta do 'quantos aproveitam crédito', não sai memória nenhuma",
     ab.memoriaDaAbertura({ ...caso, clientes_credito: 0 }, cp.PREMISSAS_PADRAO).length === 0);

  /* e não existe segunda implementação */
  const fonte = semComentarios(fs.readFileSync(path.join(RAIZ, "lib/abertura.ts"), "utf8"));
  /* A REGRA É "IMPORTA EM VEZ DE REESCREVER", e não "importa de ./laudo".
     Esta trava cravava o arquivo de origem; quando a memória mudou de casa para
     lib/memoria.ts — porque o instrumento não pode depender de módulo de
     carteira — ela acusou o conserto. O que importa é que a função venha de
     fora e que a abertura não defina passo nenhum. */
  ok("a abertura IMPORTA memoriaDeCalculo em vez de reescrever os passos",
     /import \{[^}]*memoriaDeCalculo[^}]*\} from "\.\/[a-z-]+"/.test(fonte));
  ok("...e não define passo nenhum por conta própria",
     !/passo: "1\.|passo: "2\.|passo: "3\./.test(fonte));

  /* a nota do RBT12 está na folha, junto da tabela */
  const folha = semComentarios(fs.readFileSync(path.join(RAIZ, "components/FolhaAbertura.tsx"), "utf8"));
  ok("a folha imprime a conta passo a passo", /memoria\.map\(/.test(folha));
  const iNota = folha.indexOf("receita anual projetada");
  const iTab = folha.indexOf("memoria.map(");
  ok("...e avisa que o RBT12 ali é receita anual projetada, ANTES da tabela",
     iNota > 0 && iNota < iTab, { iNota, iTab });
  ok("...dizendo que não há doze meses para apurar", /doze meses/.test(folha));

  /**
   * E NA TELA TAMBÉM, com a nota repetida.
   *
   * A tela é onde o contador simula NA FRENTE de quem está abrindo, e "esse
   * número saiu de onde?" é a pergunta que ele ouve ao vivo. Omitir a nota do
   * RBT12 aqui porque "no papel está escrito" é confiar que quem lê a tela vai
   * ler o papel.
   */
  const tela = semComentarios(fs.readFileSync(path.join(RAIZ, "components/EstudoDeAbertura.tsx"), "utf8"));
  ok("a tela do estudo mostra a conta passo a passo",
     /estudo\.memoria/.test(tela) && /memoria\.map\(/.test(tela));

  /**
   * A MEMÓRIA VEM CONGELADA DO ESTUDO — conserto de um defeito que eu
   * introduzi na primeira versão do T2, horas antes.
   *
   * A folha calculava `memoriaDaAbertura(estudo.entrada)` ao renderizar. Hoje
   * dá o mesmo número; no primeiro dia em que o motor mudar, um estudo emitido
   * em dezembro imprime a CONCLUSÃO congelada ao lado de uma SUBSTITUIÇÃO
   * recalculada — e a conta para de fechar com o resultado, na seção que existe
   * para ser refeita no papel.
   *
   * É a forma exata do defeito que `lib/termo.ts` descreve e que a prop
   * `clausulas` corrigiu em 05/08. Eu o reintroduzi num lugar novo no mesmo dia
   * em que consertei duas variantes dele — por isso a trava, e não só o
   * conserto.
   */
  ok("a folha prefere a memória CONGELADA no estudo",
     /estudo\.memoria \?\? memoriaDaAbertura/.test(folha), );
  ok("...e o estudo a congela na emissão",
     /memoria: memoriaDaAbertura\(e, premissasBase\)/.test(
       semComentarios(fs.readFileSync(path.join(RAIZ, "lib/abertura.ts"), "utf8"))));
  const iNotaT = tela.indexOf("receita anual projetada");
  const iTabT = tela.indexOf("memoria.map(");
  ok("...com a nota do RBT12 antes dos passos, como no documento",
     iNotaT > 0 && iNotaT < iTabT, { iNotaT, iTabT });
  ok("...e a tela não recalcula a conta por fora do módulo",
     !/\bdecidir\(/.test(tela));

  /**
   * "NENHUM" TEM DE EXISTIR NA TELA — e esta trava faltava.
   *
   * Sabotei o campo tirando o botão e NADA acusou: a regra nova vive em
   * `qualRespondido`, e as suítes puras a provam, mas quem produz a resposta é
   * o controle. Sem o botão, "nenhum aproveita" volta a ser inexprimível e o
   * conserto inteiro fica inerte — o contador continua deixando em branco.
   *
   * E todo botão tem de MARCAR a resposta: um que grave o valor sem
   * `qual_respondido` grava 0 indistinguível do legado.
   */
  ok("o controle do qual oferece 'Nenhum' — senão a resposta continua inexprimível",
     /\{ v: 0, r: "Nenhum" \}/.test(tela));
  ok("...e o clique marca a resposta, não só o valor",
     /clientes_credito: o\.v, qual_respondido: true/.test(tela));
  ok("...e o rótulo 'sem resposta' passou a depender de qualRespondido, não de > 0",
     /qualRespondido\(e\) \?/.test(tela) && !/e\.clientes_credito > 0 \?/.test(tela));
  ok("a ajuda do campo diz que 'Nenhum' é resposta e 'sem resposta' é outra coisa",
     /<b>Nenhum<\/b> é a resposta/.test(tela) && /falta de dado/.test(tela));
}

secao("A folha do termo da abertura (T4)");
{
  const folha = semComentarios(fs.readFileSync(path.join(RAIZ, "components/FolhaTermoAbertura.tsx"), "utf8"));
  const rota = semComentarios(fs.readFileSync(path.join(RAIZ, "app/doc/abertura/[id]/termo/page.tsx"), "utf8"));
  const estudo = semComentarios(fs.readFileSync(path.join(RAIZ, "components/FolhaAbertura.tsx"), "utf8"));

  /* 1 — o conteúdo vem do módulo, não é rededuzido na folha */
  ok("a folha monta o termo por termoDaAbertura(), sem rededuzir",
     /termoDaAbertura\(/.test(folha) && /from "@\/lib\/termo-abertura"/.test(folha));
  ok("...e não chama o motor nem decide por conta própria",
     !/\bdecidir\(/.test(folha) && !/ehOptar\(/.test(folha));

  /* 2 — a recusa vem ANTES do documento */
  const iRecusa = folha.indexOf("if (termo.impedimento)");
  const iClausulas = folha.indexOf("termo.clausulas.map");
  const iCaixas = folha.indexOf('className="box"');
  ok("a folha tem a recusa por impedimento", iRecusa > 0, iRecusa);
  ok("...e ela vem ANTES das cláusulas e das caixas de decisão",
     iRecusa < iClausulas && iRecusa < iCaixas, { iRecusa, iClausulas, iCaixas });
  ok("...e o ramo da recusa não imprime cláusula nem assinatura",
     !/clausulas|rubrica|assinaturaTecnica/.test(folha.slice(iRecusa, iClausulas)),
     folha.slice(iRecusa, iClausulas).replace(/\s+/g, " ").slice(0, 160));

  /* 3 — a decisão sai em branco */
  ok("as três decisões aparecem como caixas a marcar",
     /\["seguir", "divergir", "adiar"\] as const/.test(folha) && iCaixas > 0);
  ok("...e nenhuma vem marcada: o papel não decide pelo signatário",
     !/checked|defaultChecked|aria-checked="true"/.test(folha));
  ok("...e há linha para o motivo escrito à mão",
     /className="linha"/.test(folha) && /suas palavras/.test(folha));
  ok("a folha diz que a razão é de quem decide, não do contador",
     /n[ãa]o a interpreta[çc][ãa]o do contador/.test(folha));

  /* 4 — os gatilhos em reais e as cláusulas chegam ao papel */
  ok("os gatilhos em reais são impressos", /termo\.gatilhos\.map/.test(folha));
  ok("as cláusulas de ciência são impressas", iClausulas > 0);
  ok("o custo de não decidir nesta janela está no papel",
     /custoDeAdiarNaAbertura\(\)/.test(folha));

  /* 5 — a rota existe, exige código e não tem porta pública */
  ok("a rota do termo exige o código do caso: sem ele é 404, não termo vazio",
     /if \(!codigo\) notFound\(\)/.test(rota));
  ok("...e lê a mesma linha do estudo, sem tabela própria",
     /from\("aberturas"\)/.test(rota) && !/from\("termos/.test(rota));
  const publicas = fs.existsSync(path.join(RAIZ, "app/abertura/[token]/termo"));
  ok("não há porta pública para o termo — documento de assinar sem hash não promete prova",
     publicas === false);

  /* 6 — e a interface linka, só na porta do contador */
  ok("o estudo linka o termo", /termo_url/.test(estudo) && /Termo de ci[êe]ncia para assinar/.test(estudo));

  /**
   * E A TELA DE EMISSÃO TAMBÉM, que é o momento em que o termo importa.
   *
   * Ele existia e só era alcançável pela página do estudo emitido, a um clique
   * de distância. O instante de imprimir o termo é logo depois de emitir, com
   * quem está abrindo na frente — é o único em que a assinatura acontece sem
   * remarcar nada.
   *
   * O BOTÃO SÓ PODE APARECER COM CÓDIGO: a rota devolve 404 sem ele (estudos
   * anteriores a 04/12/2026), e botão que cai em 404 é pior que botão nenhum.
   */
  const telaEm = semComentarios(fs.readFileSync(path.join(RAIZ, "components/EstudoDeAbertura.tsx"), "utf8"));
  ok("a caixa de emissão oferece o termo logo depois de emitir",
     /\/doc\/abertura\/\$\{emitido\.id\}\/termo/.test(telaEm));
  ok("...e só quando há código, porque sem ele a rota é 404",
     /emitido\.codigo &&/.test(telaEm));
  ok("...e o código vem da resposta da emissão, não é inventado",
     /codigo: j\.codigo \?\? null/.test(telaEm));

  /**
   * E A LISTA DO PAINEL, que é como se alcança o termo DEPOIS da sessão.
   *
   * Sem isto, quem emitisse hoje e voltasse amanhã não tinha como imprimir o
   * termo: ele existia só no caminho lista → estudo → termo, e a linha da lista
   * nem mostrava que havia termo.
   *
   * E O RÓTULO DA LINHA ESTAVA QUEBRADO: imprimia `{a.nome_negocio}` cru, e o
   * nome ficou OPCIONAL na M7 (seção 4.3). Estudo registrado sem nome saía como
   * "nº 0007 · " e nada depois do ponto. `rotuloDoCaso` existe desde aquele dia
   * exatamente para isto, e esta superfície não tinha sido atualizada —
   * terceira em que a M7 mudou o modelo e a tela ficou atrás.
   */
  const painel = semComentarios(fs.readFileSync(path.join(RAIZ, "app/painel/abertura/page.tsx"), "utf8"));
  ok("a lista do painel identifica o caso por rotuloDoCaso, não por nome cru",
     /rotuloDoCaso\(/.test(painel) && !/· \{a\.nome_negocio as string\}/.test(painel));
  ok("...e seleciona o código, senão não teria com que identificar",
     /nome_negocio, codigo,/.test(painel));
  ok("...e dá o termo em cada linha que tem código",
     /\/doc\/abertura\/\$\{a\.id\}\/termo/.test(painel) && /a\.codigo \?/.test(painel));

  /**
   * ───────────────────────────────────────────────────────────────────────
   * NENHUMA SUPERFÍCIE IMPRIME `nome_negocio` CRU — a forma, não a instância.
   *
   * Achei três: a folha do estudo (no dia da M7), a lista do painel (hoje) e o
   * E-MAIL AO PROSPECTO, que é a pior das três — o assunto saía como
   * " — estudo de abertura nº 0007", travessão solto, e o corpo citava um
   * negócio em branco. E-mail não se corrige com deploy.
   *
   * O nome ficou opcional na M7 porque a seção 4.3 do protocolo manda registrar
   * sem nome nem CNPJ. Ou seja: o caso que quebra essas telas é exatamente o
   * caso que a pesquisa PEDE. Varredura, então, e não conserto por instância.
   * ───────────────────────────────────────────────────────────────────────
   */
  const ONDE = ["app/painel/abertura/page.tsx", "app/api/abertura/enviar/route.ts",
                "components/FolhaAbertura.tsx", "components/FolhaTermoAbertura.tsx"];
  const cruas = [];
  for (const rel of ONDE) {
    const src = semComentarios(fs.readFileSync(path.join(RAIZ, rel), "utf8"));
    src.split("\n").forEach((l, i) => {
      /* `as string` sobre o campo é a marca do defeito: afirma que existe algo
         que a M7 tornou opcional. `as string | null` é a leitura honesta. */
      if (/nome_negocio as string(?!\s*\|)/.test(l)) cruas.push(`${rel}:${i + 1} — ${l.trim().slice(0, 80)}`);
    });
  }
  ok("nenhuma superfície afirma que nome_negocio existe (ele é opcional desde a M7)",
     cruas.length === 0, cruas);
  ok("o e-mail ao prospecto identifica o caso quando não há nome",
     /nomeOuCaso\(/.test(semComentarios(fs.readFileSync(path.join(RAIZ, "app/api/abertura/enviar/route.ts"), "utf8"))));
  ok("...e o link não aparece na via pública",
     /!publico && dados\.termo_url/.test(estudo));
}

secao("A frase do produto é uma só");
{
  const pv = await import(path.join(TMP, "proposta-de-valor.js"));
  const home = fs.readFileSync(path.join(RAIZ, "app/page.tsx"), "utf8");
  const como = fs.readFileSync(path.join(RAIZ, "app/como-funciona/page.tsx"), "utf8");

  /**
   * O SUBSTANTIVO DA PROMESSA MUDOU — reescrito em 04/12/2026 (A3).
   *
   * Esta trava cravava a palavra "carteira" nas manchetes e a frase "carteira
   * inteira documentada" no TITULO. Foi a trava certa em 08/08/2026, quando o
   * defeito era o produto ter SETE proposições de valor e nenhuma testada.
   *
   * O que mudou não foi gosto. A Resolução CGSN 194/2026 prorrogou o prazo
   * geral para 30/10/2026, e ele passou. "Saia da janela com a carteira
   * inteira documentada" passou a descrever um trabalho que não cabe no
   * calendário — e o único prazo vivo é o da ABERTURA, que é também o objeto
   * da pesquisa. A frase seguiu o serviço, como o comentário de
   * lib/proposta-de-valor.ts já mandava fazer.
   *
   * A TRAVA NÃO FOI AFROUXADA, foi reapontada. Ela continua garantindo as duas
   * coisas que importam, e que são o motivo de ela existir:
   *
   *   1. UMA frase, num lugar só. As manchetes das páginas públicas têm de
   *      derivar do módulo canônico, não nascer escritas na página — foi assim
   *      que as sete versões apareceram.
   *   2. Nada promete resultado. Num instrumento de pesquisa isso pesa MAIS,
   *      não menos: prometer economia enviesaria a resposta que se quer medir.
   *
   * E ganhou uma terceira, que a versão de pesquisa exige: a página tem de
   * dizer que é pesquisa. Esconder isso para a frase ficar mais limpa seria
   * recrutar participante sem avisar.
   */
  const h1De = (txt) => (txt.match(/<h1>(.*?)<\/h1>/) || [])[1] ?? "";

  /* o substantivo agora é a ABERTURA, e tem de estar nas duas manchetes */
  for (const [nome, txt] of [["home", home], ["como-funciona", como]]) {
    const h1 = h1De(txt);
    ok(`a manchete de ${nome} fala da escolha na abertura`,
       /abertura|escolha de regime/i.test(h1), h1.slice(0, 90));
  }

  /* a manchete da home tem de ser a canônica, não uma variação local: é o que
     impede a oitava versão de nascer direto na página. A comparação ignora as
     tags de destaque que o HTML põe no meio da frase. */
  const semTag = (s) => s.replace(/<[^>]*>/g, "").replace(/\s+/g, " ").replace(/\.$/, "").trim();
  ok("a manchete da home É a frase canônica, sem variação local",
     semTag(h1De(home)) === semTag(pv.TITULO),
     { pagina: semTag(h1De(home)), canonica: semTag(pv.TITULO) });

  ok("a frase canônica fala da escolha na abertura",
     /abertura/i.test(pv.TITULO), pv.TITULO);
  ok("o lead diz que a escolha pode valer desde o início da atividade — o que muda na abertura",
     /in[íi]cio da atividade/i.test(pv.LEAD));
  ok("o lead diz que é gratuito e que é instrumento de pesquisa",
     /gratuit/i.test(pv.LEAD) && /pesquisa/i.test(pv.LEAD), pv.LEAD.slice(-150));
  ok("a distinção nomeia a categoria concorrente sem citar marca",
     /Simulador/.test(pv.DISTINCAO) && !/\b(SAP|Domínio|Alterdata|Contmatic)\b/i.test(pv.DISTINCAO));

  /* a home tem de declarar a pesquisa — recrutar sem avisar não é opção */
  ok("a home diz, no alto, que é gratuita e instrumento de pesquisa",
     /pesquisa de mestrado/i.test(home) && /[Gg]ratuit/.test(home));
  /**
   * NADA PODE SER BLOQUEADO POR PLANO — invertido em 04/12/2026 (A2).
   *
   * Até aqui esta trava EXIGIA que o paywall existisse. Ela cravava
   * `/export function situacaoPlano/` em lib/plano.ts e conferia se a lista do
   * PRO em /precos anunciava só o que o servidor de fato cobrava — uma regra
   * boa para um produto que vende, e exatamente a regra errada para um
   * instrumento de pesquisa.
   *
   * A inversão é o conserto da rodada, não a remoção dela. Apagar a trava
   * deixaria o repositório sem nada que impedisse um gate de voltar — e um
   * gate que volte depois do congelamento de julho de 2027 muda quem entra na
   * amostra, calado. Quem revisar este repositório precisa poder VERIFICAR que
   * nada é cobrado, não acreditar.
   *
   * Então a asserção virou: nenhuma rota da API pode bloquear por plano, e o
   * sinal é o próprio vocabulário que o produto usava — `bloqueado_por_plano`,
   * `situacaoPlano`, o 402. O 402 é "Payment Required": num instrumento
   * gratuito ele não tem significado possível.
   *
   * POR QUE ISSO É DE MÉTODO, e está escrito aqui para não parecer zelo:
   * o protocolo classifica "a escolha existe?" em TODOS os casos da carteira,
   * e é esse registro que dá o denominador (seção 4.2 do projeto). Com teto de
   * emissão, o denominador passa a ser a cota, não a carteira. E os
   * escritórios que esbarrariam no teto primeiro são os menores — o viés tem
   * nome e direção.
   */
  {
    const rotas = [];
    const varrerRotas = (dir) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const f = path.join(dir, e.name);
        if (e.isDirectory()) varrerRotas(f);
        else if (e.name === "route.ts") rotas.push(f);
      }
    };
    varrerRotas(path.join(RAIZ, "app/api"));

    const comGate = [];
    for (const f of rotas) {
      const src = fs.readFileSync(f, "utf8");
      /* linha a linha, para o achado dizer ONDE — e para comentário que
         explica a remoção não contar como gate. O marcador é o código, não a
         palavra: `status: 402` e as chamadas, não a prosa sobre elas. */
      /* `semComentarios` preserva a numeração de linha de propósito — ver o
         cabeçalho dele. Sem isso esta trava aponta a linha errada, o que já
         aconteceu: acusou na 40 uma sabotagem que estava na 58. */
      semComentarios(src).split("\n").forEach((l, i) => {
        if (/\bsituacaoPlano\s*\(|bloqueado_por_plano|status:\s*402/.test(l))
          comGate.push(`${path.relative(RAIZ, f)}:${i + 1}`);
      });
    }
    ok(`nenhuma das ${rotas.length} rotas da API bloqueia por plano`,
       comGate.length === 0, comGate);

    /* e o mesmo nas telas: botão "Ver os planos" numa tela de erro é gate com
       outra roupa, porque ensina o contador que existe coisa paga. */
    const telas = [];
    const varrerTelas = (dir) => {
      if (!fs.existsSync(dir)) return;
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const f = path.join(dir, e.name);
        if (e.isDirectory()) { varrerTelas(f); continue; }
        if (!/\.tsx$/.test(e.name)) continue;
        const src = fs.readFileSync(f, "utf8");
        src.split("\n").forEach((l, i) => {
          if (/^\s*(\/\/|\*|\/\*|\{\/\*)/.test(l)) return;
          if (/bloqueado_por_plano|plano PRO|Ver os planos|Ver o PRO/.test(l))
            telas.push(`${path.relative(RAIZ, f)}:${i + 1}`);
        });
      }
    };
    varrerTelas(path.join(RAIZ, "components"));
    ok("nenhuma tela do painel oferece plano ou diz que algo é do PRO",
       telas.length === 0, telas);

    /**
     * E O SITE PÚBLICO TAMBÉM — lacuna da própria trava, fechada em 04/12/2026.
     *
     * A versão de ontem (A2) varria `components/` e as rotas da API. Passou
     * verde, e `/como-funciona` continuou com DOIS selos "PRO" nos passos "Rode
     * a decisão por empresa" e "Emita laudo e termo" — exatamente as duas
     * etapas que o protocolo precisa que estejam abertas.
     *
     * O motivo da lacuna é o mesmo da trava das datas, logo acima: as páginas
     * públicas não são componentes React, são uma string de HTML por arquivo.
     * Varredura escrita para TSX não as vê. Duas travas caíram no mesmo buraco
     * no mesmo dia, o que sugere que o buraco é o formato, não o descuido.
     */
    const PUB = ["app/page.tsx", "app/faq/page.tsx", "app/como-funciona/page.tsx",
                 "app/guia/page.tsx", "app/curso/page.tsx", "app/reforma/page.tsx"];
    const vendendo = [];
    for (const rel of PUB) {
      const arq = path.join(RAIZ, rel);
      if (!fs.existsSync(arq)) continue;
      const m = fs.readFileSync(arq, "utf8").match(/const HTML = "([\s\S]*?)";\n/);
      if (!m) continue;
      const html = JSON.parse('"' + m[1] + '"');
      /* `>PRO<` e não /PRO/: "PRO" solto casaria com palavra em caixa alta no
         meio de frase. O que interessa é o SELO e o preço. */
      for (const [re, oque] of [[/>PRO</g, 'selo "PRO"'],
                                [/plano pago|plano PRO|Ver os planos/gi, "oferta de plano"],
                                [/R\$\s?47|R\$\s?470/g, "preço do plano"],
                                [/laudos? de degusta/gi, "cota de degustação"]]) {
        const n = (html.match(re) || []).length;
        if (n) vendendo.push(`${rel}: ${n}× ${oque}`);
      }
    }
    ok("nenhuma página pública vende plano, cobra preço ou marca etapa como PRO",
       vendendo.length === 0, vendendo);
  }

  /* nada da proposta de valor pode prometer resultado */
  const tudo = [pv.TITULO, pv.LEAD, pv.CURTA, pv.DISTINCAO, ...pv.PROVAS.map((p) => p.texto)].join(" ");
  ok("nenhuma peça da proposta promete economia, ganho ou garantia",
     !/econom|garant|lucro|retorno garantido|blindagem/i.test(tudo), tudo.slice(0, 120));
}

function fim() {
  secao("Resultado");
  const total = passou + falhas;
  const resumo = falhas === 0
    ? `TUDO PASSOU — ${passou} verificações automáticas` +
      (pendentes ? ` · ${pendentes} pendência(s) de ambiente` : "")
    : `${falhas} FALHA(S) em ${total} verificações` +
      (pendentes ? ` · ${pendentes} pendência(s) de ambiente` : "");
  console.log("\n" + resumo);
  if (pendentes) {
    /* A lista sai SEMPRE, e inteira. Pendência de ambiente que não se vê é
       cobertura perdida fingindo de verde — e a lista curta é o que mantém a
       distinção honesta: se ela crescer, a suíte está medindo menos do que diz. */
    const bloco = "\nPENDENTE DE AMBIENTE — não é defeito de código, é recurso que falta nesta\n" +
      "máquina. Enquanto estiver aqui, esta parte NÃO está sendo verificada:\n" +
      pendenciasAmbiente.map((l) => `  · ${l}`).join("\n");
    console.log(bloco);
    linhas.push(bloco);
  }
  console.log(
    "\nO que este executor NÃO cobre, e continua na sua lista:\n" +
    "  · importar de verdade, RLS, emitir laudo/termo, assinar, gravar coleta,\n" +
    "    cota de plano — tudo isso precisa do Supabase no ar;\n" +
    "  · o cache do .htaccess, que depende do Apache do HostGator;\n" +
    "  · salvar o certificado no perfil do LinkedIn;\n" +
    "  · o que só o olho julga: se está claro, se cabe, se está bonito."
  );
  linhas.push("", resumo);
  fs.writeFileSync(path.join(RAIZ, "testes", "ultimo-relatorio.txt"), linhas.join("\n") + "\n");
  console.log(`\nrelatório em testes/ultimo-relatorio.txt`);
  fs.rmSync(TMP, { recursive: true, force: true });
  terminouDireito = true;
  process.exit(falhas === 0 ? 0 : 1);
}

fim();
