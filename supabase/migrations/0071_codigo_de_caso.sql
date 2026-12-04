-- ============================================================================
-- 0071 · CÓDIGO DE CASO, E O NOME DO NEGÓCIO DEIXA DE SER OBRIGATÓRIO
--                                                              04/12/2026 · M7
--
-- O QUE A SEÇÃO 4.3 DO PROJETO EXIGE:
--
--     "Registro da abertura: ... sem nome nem CNPJ"
--
-- E a 4.5: "nenhum valor em reais ou dado que identifique a empresa sai do
-- escritório". O instrumento não guarda carteira de clientes — guarda CASOS
-- de-identificados. Com `nome_negocio not null`, cada registro era dado pessoal
-- de terceiro por construção, e isso muda a natureza do consentimento que a
-- pesquisa precisa obter.
--
-- ---------------------------------------------------------------------------
-- POR QUE O CÓDIGO NÃO SUBSTITUI O `numero`, e os dois ficam
--
-- `aberturas.numero` é sequencial POR ESCRITÓRIO e serve ao contador: "estudo
-- nº 0007". O `codigo` serve à pesquisa e é global.
--
-- Juntar os dois daria ao pesquisador um número que diz quantos casos aquele
-- escritório já fez — informação que ele não precisa e que permite inferência
-- sobre o escritório. São chaves de dois sistemas diferentes, e o custo de
-- manter as duas é uma coluna.
--
-- ---------------------------------------------------------------------------
-- O ÍNDICE É ÚNICO E GLOBAL, não por tenant
--
-- Em quase toda tabela deste schema o único é `(tenant_id, algo)`, porque a
-- unicidade que importa é dentro do escritório. Aqui é o contrário: o código é
-- a chave do CSV da pesquisa, que junta todos os escritórios. Dois casos com o
-- mesmo código em escritórios diferentes virariam UM caso na análise — e o erro
-- apareceria como dado estranho, não como colisão.
--
-- 32⁸ ≈ 1,1 × 10¹² para centenas de casos: a colisão é desprezível, e o índice
-- está aqui para o caso em que ela acontece de qualquer forma.
--
-- Idempotente.
-- ============================================================================

-- ─────────────────────────────────────────────── 1) a coluna, ainda opcional
--
-- NULLABLE DE PROPÓSITO nesta migration. Aberturas emitidas antes de hoje não
-- têm código, e inventar um para elas seria pior que deixá-las sem: um código
-- gerado agora afirmaria que aquele caso foi registrado sob a regra nova, e ele
-- não foi. Quem exportar o CSV filtra por `codigo is not null`, que é a
-- verdade: aqueles casos existem e estão fora da série.
alter table public.aberturas add column if not exists codigo text;

comment on column public.aberturas.codigo is
  'Chave do caso para a pesquisa (seção 4.3): única, global, sem nome nem CNPJ. '
  'NULL nas aberturas emitidas antes de 04/12/2026 — elas existem e ficam fora '
  'da série, que é mais honesto que receber um código retroativo.';

-- ─────────────────────────────────────── 2) único onde há código
--
-- Índice PARCIAL: `where codigo is not null`. Sem o `where`, os registros
-- antigos (todos com NULL) seriam tratados como distintos pelo Postgres — o que
-- funcionaria — mas o índice carregaria entradas inúteis e, mais importante, a
-- intenção ficaria ilegível.
create unique index if not exists aberturas_codigo_unico
  on public.aberturas (codigo)
  where codigo is not null;

-- ───────────────────────────── 3) o nome do negócio deixa de ser obrigatório
--
-- A exigência fica na INTERFACE, não no banco, e a diferença importa: a tela
-- pode pedir o nome e aceitar o vazio com um aviso ("sem nome, o documento sai
-- identificado pelo código"), enquanto o banco recusando o vazio tornaria o
-- caminho sem nome impossível de implementar sem migration.
do $$
begin
  if exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'aberturas'
       and column_name = 'nome_negocio' and is_nullable = 'NO'
  ) then
    alter table public.aberturas alter column nome_negocio drop not null;
    raise notice '[0071] aberturas.nome_negocio agora aceita NULL (seção 4.3)';
  end if;
end $$;

comment on column public.aberturas.nome_negocio is
  'OPCIONAL desde 04/12/2026 (seção 4.3: registrar sem nome nem CNPJ). Quando '
  'vazio, o documento é identificado pelo `codigo`. A exigência de preencher, '
  'se houver, é da interface — nunca do banco.';

-- ═══════════════════════════════════════════════════════════════════════════
-- 4) A RPC PASSA A RECEBER O CÓDIGO — e para de inventar nome
--
-- O ACHADO AO LER A VERSÃO ANTIGA: ela fazia
--
--     coalesce(nullif(btrim(p_nome), ''), 'Novo negócio')
--
-- O nome NUNCA foi obrigatório no banco: era substituído em silêncio. Um estudo
-- emitido sem nome saía com "Novo negócio" na capa — o que é PIOR que sair com
-- o código, porque parece um nome. O fundador recebe um documento que afirma
-- chamar-se "Novo negócio", e o contador não tem como saber se ele digitou isso
-- ou se o sistema preencheu.
--
-- Agora o vazio vira NULL e o documento se identifica pelo código.
--
-- O DROP ANTES DO CREATE é obrigatório aqui, e não é zelo: acrescentar um
-- parâmetro a `create or replace function` cria uma SOBRECARGA, não uma
-- substituição. As duas assinaturas coexistiriam, e o PostgREST escolheria uma
-- delas pela forma do corpo da requisição — intermitentemente, dependendo de
-- quais campos o cliente mandou. É a classe de defeito que aparece em produção
-- e não em teste.
-- ═══════════════════════════════════════════════════════════════════════════
drop function if exists public.emitir_abertura(text, text, text, jsonb, jsonb, jsonb, jsonb);

create or replace function public.emitir_abertura(
  p_nome        text,
  p_responsavel text,
  p_email       text,
  p_entrada     jsonb,
  p_premissas   jsonb,
  p_resultado   jsonb,
  p_escritorio  jsonb default null,
  p_codigo      text  default null
)
returns table (id uuid, numero int, codigo text)
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_tenant uuid;
  v_numero int;
  v_id     uuid;
begin
  select p.tenant_id into v_tenant from public.profiles p where p.id = auth.uid();
  if v_tenant is null then
    raise exception 'sem escritório vinculado ao usuário';
  end if;

  -- serializa por escritório: o lock cai no fim da transação
  perform pg_advisory_xact_lock(hashtext('abertura:' || v_tenant::text));

  select coalesce(max(a.numero), 0) + 1 into v_numero
    from public.aberturas a where a.tenant_id = v_tenant;

  insert into public.aberturas
    (tenant_id, user_id, numero, nome_negocio, responsavel, email,
     entrada, premissas, resultado, escritorio, codigo)
  values
    (v_tenant, auth.uid(), v_numero,
     -- VAZIO VIRA NULL, não "Novo negócio". Ver o cabeçalho desta seção.
     nullif(btrim(coalesce(p_nome, '')), ''),
     nullif(btrim(coalesce(p_responsavel, '')), ''),
     nullif(btrim(coalesce(p_email, '')), ''),
     p_entrada, p_premissas, p_resultado, p_escritorio,
     nullif(btrim(coalesce(p_codigo, '')), ''))
  returning aberturas.id, aberturas.codigo into v_id, codigo;

  return query select v_id, v_numero, codigo;
end;
$$;

grant execute on function public.emitir_abertura(text, text, text, jsonb, jsonb, jsonb, jsonb, text)
  to authenticated;

comment on function public.emitir_abertura(text, text, text, jsonb, jsonb, jsonb, jsonb, text) is
  'Emite o estudo de abertura. O nome é opcional (seção 4.3) e o vazio vira NULL '
  'em vez de "Novo negócio"; o caso é identificado por `codigo`, que quem chama '
  'gera e cuja unicidade o índice aberturas_codigo_unico garante.';
