#!/usr/bin/env node
/**
 * RODA A CADEIA DE MIGRATIONS NUM POSTGRES DE VERDADE.
 *
 * ---------------------------------------------------------------------------
 * POR QUE ESTE ARQUIVO EXISTE
 *
 * A reconstrução do baseline (migration 0001) foi validada rodando as 51
 * migrations em sequência num PostgreSQL 16 local, até dar 51/51 sem erro e
 * idempotente em três passadas. Só que eu fiz isso À MÃO, no terminal, e não
 * versionei nada. O resultado é o mesmo defeito que a 0070 conserta no bucket:
 * a prova existiu uma vez, na minha máquina, e não pode ser refeita por mais
 * ninguém — inclusive por mim, três semanas depois.
 *
 * O projeto promete, na seção 5, que um terceiro reproduz o ambiente a partir
 * do repositório. "Rodei e passou" não é reprodutível. Isto é.
 *
 * ---------------------------------------------------------------------------
 * O QUE ELE FINGE SER, E ONDE ISSO MENTE
 *
 * Supabase entrega três coisas que o Postgres cru não tem: o schema `auth`
 * (com `auth.uid()`), o schema `storage` (buckets, objects, `foldername()`) e
 * os papéis `anon`, `authenticated` e `service_role`. As migrations usam os
 * três. Sem eles, a cadeia morre na primeira política de RLS.
 *
 * Então aqui eles são ESTUBADOS — o bastante para o DDL rodar. O que isso NÃO
 * prova, e é importante dizer para ninguém confundir verde com garantia:
 *
 *   · não prova que uma política de RLS DECIDE certo. `auth.uid()` aqui
 *     devolve NULL sempre; o teste é de sintaxe e de dependência, não de
 *     comportamento. Quem testa decisão é a suíte, contra o banco real;
 *   · não prova o comportamento do Storage. `storage.foldername()` aqui é uma
 *     reimplementação de uma linha, suficiente para a política compilar;
 *   · não prova nada sobre extensões que só existem no Supabase.
 *
 * O que ele prova é exatamente o que me faltou: que a cadeia INTEIRA aplica,
 * na ordem, num banco vazio, e que aplicar de novo não quebra.
 *
 * ---------------------------------------------------------------------------
 * AS DUAS ARMADILHAS QUE ME CUSTARAM TEMPO NA PRIMEIRA VEZ
 *
 * 1. `initdb` RECUSA RODAR COMO ROOT, e o diretório de dados precisa pertencer
 *    ao usuário `postgres`. Por isso tudo roda com `su postgres -c` e a pasta
 *    vive em /var/lib/postgresql, não no scratchpad — lá o postgres não tem
 *    acesso e o erro ("could not access directory") não diz isso.
 *
 * 2. PAPÉIS SÃO GLOBAIS DO CLUSTER, não do banco. Na primeira tentativa eu
 *    criei `anon` sem guarda, o segundo banco de teste abortou com "role
 *    already exists", o schema `auth` nunca foi criado e os erros seguintes
 *    diziam "schema auth does not exist" — apontando para o lugar errado. O
 *    `do $$ ... if not exists (select 1 from pg_roles ...)` existe por isso.
 *
 *   node ferramentas/rodar-migrations.mjs            roda e relata
 *   node ferramentas/rodar-migrations.mjs --manter   não derruba o banco no fim
 */
import { execFileSync, execSync } from "child_process";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const RAIZ = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const MIGR = path.join(RAIZ, "supabase", "migrations");
const BIN = "/usr/lib/postgresql/16/bin";
const DADOS = "/var/lib/postgresql/teste-migrations";
const PORTA = 55432;
const MANTER = process.argv.includes("--manter");

const comoPostgres = (cmd, opts = {}) =>
  execFileSync("su", ["postgres", "-c", cmd], { encoding: "utf8", ...opts });

const log = (...a) => console.log(...a);
let falhou = false;

/* ─────────────────────────────────────────────── o cluster, do zero sempre */
function subirCluster() {
  try { comoPostgres(`${BIN}/pg_ctl -D ${DADOS} -m immediate stop`, { stdio: "pipe" }); } catch { /* não estava no ar */ }
  execSync(`rm -rf ${DADOS}`);
  execSync(`mkdir -p ${DADOS} && chown postgres:postgres ${DADOS}`);
  comoPostgres(`${BIN}/initdb -D ${DADOS} -A trust --locale=C --encoding=UTF8`, { stdio: "pipe" });
  comoPostgres(
    `${BIN}/pg_ctl -D ${DADOS} -o "-p ${PORTA} -c listen_addresses=localhost" -l ${DADOS}/log start -w`,
    { stdio: "pipe" }
  );
}

const sql = (texto, db = "postgres") => {
  const arq = `/tmp/mig-${Date.now()}-${Math.random().toString(36).slice(2)}.sql`;
  fs.writeFileSync(arq, texto);
  execSync(`chmod 644 ${arq}`);
  try {
    return comoPostgres(`${BIN}/psql -p ${PORTA} -d ${db} -v ON_ERROR_STOP=1 -f ${arq}`, { stdio: "pipe" });
  } finally {
    fs.rmSync(arq, { force: true });
  }
};

/**
 * O QUE O SUPABASE DÁ DE GRAÇA, estubado. Cada peça está aqui porque alguma
 * migration a referencia — nada foi posto "por precaução".
 */
const PRELUDIO = `
create extension if not exists pgcrypto;

-- PAPÉIS SÃO DO CLUSTER: a guarda evita o erro que me mandou caçar no lugar
-- errado na primeira vez (ver o cabeçalho).
do $$
begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; end if;
  if not exists (select 1 from pg_roles where rolname = 'authenticated') then create role authenticated; end if;
  if not exists (select 1 from pg_roles where rolname = 'service_role') then create role service_role; end if;
end $$;

create schema if not exists auth;
create table if not exists auth.users (
  id uuid primary key default gen_random_uuid(),
  email text,
  created_at timestamptz not null default now()
);
-- devolve NULL sempre: aqui o teste é de SINTAXE e DEPENDÊNCIA, não de decisão
create or replace function auth.uid() returns uuid language sql stable as $fn$
  select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
$fn$;
create or replace function auth.role() returns text language sql stable as $fn$
  select nullif(current_setting('request.jwt.claim.role', true), '')
$fn$;

create schema if not exists storage;
create table if not exists storage.buckets (
  id text primary key,
  name text not null,
  public boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists storage.objects (
  id uuid primary key default gen_random_uuid(),
  bucket_id text references storage.buckets(id),
  name text,
  owner uuid,
  created_at timestamptz not null default now()
);
alter table storage.objects enable row level security;
-- a de verdade devolve as pastas do caminho; esta faz o mesmo em uma linha
create or replace function storage.foldername(name text) returns text[]
language sql immutable as $fn$
  select (string_to_array(name, '/'))[1:greatest(array_length(string_to_array(name, '/'), 1) - 1, 0)]
$fn$;
`;

/* ───────────────────────────────────────────────────────────── a passagem */
function aplicar(db, passada) {
  const arquivos = fs.readdirSync(MIGR).filter((f) => f.endsWith(".sql")).sort();
  let ok = 0;
  const erros = [];
  for (const f of arquivos) {
    try {
      sql(fs.readFileSync(path.join(MIGR, f), "utf8"), db);
      ok++;
    } catch (e) {
      const saida = String(e.stdout ?? "") + String(e.stderr ?? "");
      const linha = (saida.match(/^psql:.*ERROR:.*$/m) || saida.split("\n").filter(Boolean).slice(-1))[0] ?? "erro sem mensagem";
      erros.push({ f, erro: linha.trim().slice(0, 190) });
    }
  }
  log(`\npassada ${passada}: ${ok}/${arquivos.length} aplicaram`);
  for (const e of erros) log(`  FALHA ${e.f}\n        ${e.erro}`);
  if (erros.length) falhou = true;
  return { total: arquivos.length, ok, erros };
}

log("subindo PostgreSQL 16 local…");
subirCluster();
sql("create database enq;");
sql(PRELUDIO, "enq");
log("prelúdio aplicado (auth, storage, papéis)");

/* A SEGUNDA PASSADA É O TESTE DE IDEMPOTÊNCIA, e ele importa mais que a
   primeira: migration que só roda em banco vazio quebra todo deploy futuro. */
const p1 = aplicar("enq", 1);
const p2 = aplicar("enq", 2);

/* e o bucket da 0070 tem de estar lá, com as políticas */
try {
  const b = sql("select id, public from storage.buckets where id = 'logos';", "enq");
  const pol = sql("select count(*) from pg_policies where schemaname='storage' and policyname like 'logos_%';", "enq");
  const n = Number((pol.match(/\n\s*(\d+)/) || [])[1] ?? 0);
  const existe = /logos/.test(b);
  /**
   * O `publico` ENTRA NO VEREDITO, e não entrava — achado por sabotagem em
   * 04/12/2026, minutos depois de escrever isto.
   *
   * Eu usava este mesmo teste só para montar a mensagem. Troquei o bucket para
   * privado e a ferramenta imprimiu "NÃO público" e concluiu "CADEIA LIMPA" na
   * linha seguinte. Diagnóstico certo na tela, veredito errado na saída — que é
   * pior que não checar, porque quem roda confia no verde e não lê o meio.
   *
   * O bucket privado quebraria a capa de todo laudo aberto por link, sem erro
   * em lugar nenhum: `getPublicUrl` devolve uma URL que responde 400.
   */
  const publico = /\|\s*t\s*$/m.test(b);
  log(`\nbucket logos: ${existe ? "criado" : "AUSENTE"} · ${publico ? "público" : "NÃO público"} · ${n} política(s)`);
  if (!existe || !publico || n < 7) falhou = true;
} catch (e) {
  log("\nFALHA ao conferir o bucket:", String(e.stdout ?? e).slice(0, 200));
  falhou = true;
}

if (!MANTER) {
  try { comoPostgres(`${BIN}/pg_ctl -D ${DADOS} -m immediate stop`, { stdio: "pipe" }); } catch { /* já caiu */ }
  execSync(`rm -rf ${DADOS}`);
}

log(falhou
  ? "\nA CADEIA NÃO ESTÁ LIMPA — ver as falhas acima."
  : `\nCADEIA LIMPA: ${p1.ok} migrations aplicam num banco vazio e ${p2.ok} reaplicam sem erro.`);
process.exit(falhou ? 1 : 0);
