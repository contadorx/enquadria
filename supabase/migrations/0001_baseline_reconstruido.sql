-- ===========================================================================
-- 0001 — BASELINE RECONSTRUÍDO: as tabelas que nunca foram versionadas
-- ===========================================================================
--
-- LEIA ISTO ANTES DE RODAR. Este arquivo não é uma migration original: é uma
-- RECONSTRUÇÃO, escrita em 03/12/2026, depois de o projeto Supabase que
-- continha o schema ter sido perdido.
--
-- O QUE ACONTECEU
--
-- As migrations deste repositório começam na 0020. As tabelas centrais do
-- produto — tenants, profiles, empresas, analises, laudos, termos,
-- comparativos, assinaturas — nasceram nas migrations 0001 a 0019, que foram
-- executadas direto no SQL Editor do Supabase e NUNCA foram commitadas. O
-- próprio `testes/auditar-schema.mjs` já dizia isso no cabeçalho, em agosto:
--
--     "Não tenho o schema: as tabelas iniciais não estão versionadas neste
--      repo (as migrations começam em 0020)."
--
-- Era um aviso, e ninguém o atendeu. Em dezembro de 2026 o projeto Supabase
-- deixou de existir, e com ele a única cópia do schema. Procurei nos 133
-- commits do histórico, em todo arquivo `.sql` que já existiu em qualquer
-- commit, e no conteúdo de todos os blobs do repositório: nenhum `create
-- table` das oito tabelas, em lugar nenhum.
--
-- DE ONDE VEIO CADA COLUNA — e por que isso está anotado linha a linha
--
-- Reconstruir schema é adivinhar com método. Quem for ler este arquivo daqui a
-- um ano precisa saber o que é fato e o que é a minha melhor hipótese, porque
-- as duas coisas se consertam de formas diferentes. As marcas são:
--
--   [FIXTURE]   `testes/sql/0045_fixture.sql` monta estas tabelas para testar
--               o cascade de `excluir_conta`. É evidência direta: chave,
--               default e a referência com `on delete cascade`.
--   [MIGRATION] `add column` com tipo declarado nas migrations 0020–0069.
--               Evidência direta, 50 colunas.
--   [CÓDIGO]    a coluna é lida ou escrita pelo app. O NOME é fato; o tipo é
--               inferido de como o TypeScript a usa.
--   [INFERIDO]  o tipo é julgamento meu. Confira antes de depender dele.
--
-- O QUE ESTE ARQUIVO NÃO RECUPERA, e é importante dizer:
--
--   · os índices que existiam além das chaves. Os que estão aqui são os que o
--     código claramente precisa (busca por token, por tenant, por CNPJ);
--   · as políticas de RLS originais daquelas oito tabelas. As de baixo seguem
--     o padrão que as migrations 0020+ usam — `tenant_id` do perfil de
--     `auth.uid()` — porque é o padrão do produto inteiro, mas são MINHAS, não
--     as originais;
--   · constraints de domínio (checks) que não aparecem no código;
--   · triggers além do `provisionar_workspace`, que está na 0019 e também se
--     perdeu — a definição dele foi recuperada do banco em agosto e está
--     reproduzida no fim deste arquivo.
--
-- COMO VALIDAR. Depois de rodar este arquivo e as 0020–0069 num projeto novo,
-- rode `node testes/rodar-tudo.mjs`. O `auditar-schema.mjs` compara o que o
-- código pede com o que as migrations declaram: coluna que o app usa e este
-- baseline esqueceu aparece lá. É a melhor rede que existe sem o original.
--
-- O QUE NÃO É TABELA: o bucket de Storage `logos`, usado por
-- `app/painel/config` e `components/NovidadeEmail`.
--
-- ATÉ 04/12/2026 ESTE PARÁGRAFO MANDAVA CRIÁ-LO À MÃO, no painel. Não serve:
-- clique em painel não entra em versão nenhuma, e o projeto promete que um
-- terceiro reproduz o ambiente a partir do repositório. Além disso "crie como
-- público" resolvia a leitura e calava sobre a escrita — sem política de
-- insert o Storage recusa tudo, e a tela culpa o arquivo.
--
-- Agora é a migration 0070, com as políticas por formato de caminho
-- (`<tenant_id>/…` é do escritório, `novidades/…` é da plataforma). Nada a
-- fazer no painel.
--
-- Idempotente: seguro rodar duas vezes.
-- ===========================================================================

create extension if not exists pgcrypto;   -- gen_random_uuid()

-- ---------------------------------------------------------------------------
-- TENANTS — o escritório contábil. A raiz de tudo.
--
-- É a tabela com mais evidência documental: 21 colunas com tipo declarado nas
-- migrations 0020–0069, porque foi a que mais cresceu depois.
-- ---------------------------------------------------------------------------
create table if not exists public.tenants (
  id                     uuid primary key default gen_random_uuid(),  -- [FIXTURE]
  nome                   text,                                        -- [FIXTURE]
  criado_em              timestamptz not null default now(),          -- [FIXTURE][MIGRATION]

  crc                    text,            -- [CÓDIGO] COLUNAS_ESCRITORIO, vai na assinatura técnica
  cpf_cnpj               text,            -- [MIGRATION]
  logo_url               text,            -- [MIGRATION]
  logo_com_nome          boolean not null default false,  -- [MIGRATION]

  -- ciclo de vida da conta
  status                 text not null default 'ativa',   -- [FIXTURE][MIGRATION]
  is_teste               boolean not null default false,  -- [FIXTURE][MIGRATION]
  trial_ate              date,            -- [MIGRATION]
  cancelado_em           timestamptz,     -- [MIGRATION]
  cancelado_motivo       text,            -- [MIGRATION]
  obs_admin              text,            -- [MIGRATION]
  emails_optout          boolean not null default false,  -- [MIGRATION]

  -- cobrança. Mantidas no baseline por fidelidade ao schema que existia; a
  -- versão de pesquisa não as usa (ver a migration que desliga a cobrança).
  asaas_customer_id      text,            -- [MIGRATION]
  asaas_subscription_id  text,            -- [FIXTURE][MIGRATION]
  ciclo_cobranca         text,            -- [MIGRATION]
  valor_mensal           numeric(12,2),   -- [MIGRATION]
  proximo_vencimento     date,            -- [MIGRATION]
  ultimo_pagamento       date,            -- [MIGRATION]
  ultimo_pagamento_valor numeric(12,2),   -- [MIGRATION]
  acesso_cortesia        boolean not null default false,  -- [MIGRATION]
  cortesia_ate           date,            -- [MIGRATION]
  cortesia_motivo        text             -- [MIGRATION]
);

comment on table public.tenants is
  'O escritório contábil. RECONSTRUÍDA em 03/12/2026 — ver o cabeçalho da 0001.';

-- ---------------------------------------------------------------------------
-- PROFILES — a pessoa. Espelha auth.users e carrega o vínculo com o tenant.
--
-- `id` referencia `auth.users(id)`: o gatilho `provisionar_workspace` insere
-- aqui com `new.id` do usuário recém-criado.
--
-- DUAS COLUNAS DE PAPEL, e eu não sei resolver isto sem o original: o código
-- lê `papel` em alguns pontos e `role` em outros, e o corpo do gatilho
-- (recuperado do banco em agosto) insere em `role`. Declaro as duas, porque
-- declarar só uma quebra metade do app. Ao confirmar qual é a viva, apague a
-- outra numa migration nova — não editando este arquivo.
-- ---------------------------------------------------------------------------
create table if not exists public.profiles (
  id            uuid primary key references auth.users(id) on delete cascade,  -- [FIXTURE]
  tenant_id     uuid references public.tenants(id) on delete cascade,          -- [FIXTURE]
  email         text,                             -- [FIXTURE]
  nome          text,                             -- [FIXTURE][MIGRATION]
  is_superadmin boolean not null default false,   -- [FIXTURE][MIGRATION]
  role          text default 'owner',             -- [CÓDIGO] gatilho insere aqui
  papel         text,                             -- [CÓDIGO] ver a nota acima
  criado_em     timestamptz not null default now()  -- [INFERIDO]
);

create index if not exists profiles_tenant_idx on public.profiles (tenant_id);

-- ---------------------------------------------------------------------------
-- EMPRESAS — a carteira. O cliente do escritório.
--
-- `cnaes_secundarios` é text[]: `lib/triagem.ts` declara `string[] | null` e a
-- triagem itera sobre ele. Em MySQL isto viraria JSON ou tabela de junção —
-- registrado aqui porque é um dos pontos que um porte precisa tratar.
--
-- `cnpj` é TEXT e não número: a 0027 trata CNPJ alfanumérico, que entra em
-- 2026. Guardar como número perderia zeros à esquerda e, agora, letras.
-- ---------------------------------------------------------------------------
create table if not exists public.empresas (
  id                 uuid primary key default gen_random_uuid(),            -- [FIXTURE]
  tenant_id          uuid references public.tenants(id) on delete cascade,  -- [FIXTURE]

  cnpj               text not null,  -- [CÓDIGO] alfanumérico a partir de 2026
  razao_social       text,           -- [CÓDIGO]
  cnae_principal     text,           -- [CÓDIGO]
  cnaes_secundarios  text[],         -- [CÓDIGO] string[] em lib/triagem.ts
  porte              text,           -- [CÓDIGO]
  situacao           text,           -- [CÓDIGO]
  regime             text,           -- [CÓDIGO]
  anexo              smallint,       -- [CÓDIGO] 1 a 5
  rbt12              numeric(14,2),  -- [INFERIDO] receita em reais
  faturamento_faixa  text,           -- [CÓDIGO] faixa declarada no CSV

  -- o resultado da triagem, gravado na importação
  faixa              text,           -- [CÓDIGO] MEI | FORA | A | B | C | D
  motivo_triagem     text,           -- [CÓDIGO]
  prioridade_maxima  boolean not null default false,  -- [CÓDIGO] boolean em lib/triagem.ts

  contato_nome       text,           -- [CÓDIGO]
  contato_email      text,           -- [CÓDIGO]
  contato_telefone   text,           -- [CÓDIGO]

  fonte_dados        text,           -- [CÓDIGO] 'csv' | 'receita' | ...
  importacao_id      uuid,           -- [CÓDIGO] lote que trouxe a linha
  criado_em          timestamptz not null default now(),  -- [CÓDIGO]
  importado_em       timestamptz,    -- [CÓDIGO]
  arquivada_em       timestamptz,    -- [MIGRATION]
  arquivada_motivo   text            -- [MIGRATION]
);

create index if not exists empresas_tenant_idx on public.empresas (tenant_id);

-- ÚNICO, e não um índice comum. Duas provas, e as duas vêm de fora da minha
-- cabeça: `app/api/importar` faz `upsert(..., { onConflict: "tenant_id,cnpj" })`,
-- e o ON CONFLICT do Postgres SÓ infere sobre índice único — sem ele a
-- importação quebra com 42P10, que o supabase-js não lança, só devolve. E o
-- `testes/auditar-upsert.mjs` registra, em 04/08/2026, que esta tabela foi
-- "conferida à mão contra o banco: único simples".
--
-- Tem sentido de produto também: o mesmo CNPJ não entra duas vezes na carteira
-- do mesmo escritório, e é isso que faz reimportar ATUALIZAR em vez de duplicar.
create unique index if not exists empresas_cnpj_idx on public.empresas (tenant_id, cnpj);

-- ---------------------------------------------------------------------------
-- JANELAS — declarada aqui, e não mais abaixo, porque `analises.janela_id`
-- a referencia: ordem de FK não é estilo, é o que faz o arquivo rodar.
-- ---------------------------------------------------------------------------
-- janelas: o CATÁLOGO GLOBAL de janelas de opção. Sem `tenant_id` — a rota
-- diz "o catálogo é global", e é: a janela de setembro/2026 é a mesma para
-- todos os escritórios. É a tabela que `analises.janela_id` referencia, e foi
-- descobri-la que corrigiu aquele tipo: `janela_id` é uuid, não text.
create table if not exists public.janelas (
  id        uuid primary key default gen_random_uuid(),  -- [CÓDIGO]
  codigo    text not null unique,  -- [CÓDIGO] .eq("codigo", ...) — chave de negócio
  nome      text,                  -- [CÓDIGO]
  abre      date,                  -- [CÓDIGO]
  fecha     date,                  -- [CÓDIGO]
  exercicio int,                   -- [CÓDIGO] 2027; `int` confere com as migrations
  ativa     boolean not null default false,  -- [CÓDIGO]
  criado_em timestamptz not null default now()  -- [INFERIDO]
);

-- ---------------------------------------------------------------------------
-- ANALISES — a decisão calculada. Uma por empresa por janela.
--
-- OS SEIS NÚMEROS SÃO `double precision`, não numeric, e a razão está no
-- motor: são frações (0,0446 de repasse), participam de divisão e comparação,
-- e `numeric` em divisão introduz arredondamento que faria a fronteira de
-- `re_liquido >= fc * 0,8` cair do lado errado em casos de borda.
--
-- `re`, `re_liquido` e `folga` são NULLABLE de propósito: com rq = 0 o motor
-- devolve infinito, que é o valor certo, e `finitoOuNulo` o converte em nulo
-- na borda. Coluna not null aqui transformaria "empresa sem receita
-- qualificada" em erro de gravação.
-- ---------------------------------------------------------------------------
create table if not exists public.analises (
  id            uuid primary key default gen_random_uuid(),            -- [FIXTURE]
  tenant_id     uuid references public.tenants(id) on delete cascade,  -- [FIXTURE]
  empresa_id    uuid references public.empresas(id) on delete cascade, -- [CÓDIGO]

  status        text,      -- [CÓDIGO] rascunho | calculada | decidida | ...
  respostas     jsonb,     -- [CÓDIGO] o que o contador respondeu
  parametros    jsonb,     -- [CÓDIGO] as premissas CONGELADAS do cálculo

  rq            double precision,  -- [CÓDIGO] receita qualificada
  ch            double precision,  -- [CÓDIGO] carga híbrida
  cl            double precision,  -- [CÓDIGO] custo líquido
  re            double precision,  -- [CÓDIGO] repasse de equilíbrio — pode ser nulo
  re_liquido    double precision,  -- [CÓDIGO] pode ser nulo
  fc            double precision,  -- [CÓDIGO] ganho de crédito do comprador
  folga         double precision,  -- [CÓDIGO] pode ser nulo

  saida         text,      -- [CÓDIGO] S1 | S2 | S3 | S4 | S5
  prioridade    boolean not null default false,  -- [CÓDIGO] boolean no motor

  janela_id     uuid references public.janelas(id) on delete set null,  -- [CÓDIGO]
  calculado_em  timestamptz,  -- [CÓDIGO]
  criado_em     timestamptz not null default now(),  -- [CÓDIGO]
  atualizado_por uuid references auth.users(id) on delete set null  -- [MIGRATION]
);

create index if not exists analises_tenant_idx  on public.analises (tenant_id);
create index if not exists analises_empresa_idx on public.analises (empresa_id);

-- ÚNICO por (empresa_id, janela_id): uma análise por empresa por janela.
-- `app/api/analise` e `app/api/analise/lote` fazem upsert com
-- `onConflict: "empresa_id,janela_id"` — recalcular a mesma empresa na mesma
-- janela SOBRESCREVE, não cria rodada nova. É o que permite o contador mexer
-- numa premissa e rodar de novo sem encher a tabela de versões.
create unique index if not exists analises_empresa_janela_idx
  on public.analises (empresa_id, janela_id);

-- ---------------------------------------------------------------------------
-- LAUDOS — o documento. `snapshot` é o que o torna prova.
--
-- O `snapshot` jsonb carrega os números, as premissas e a identidade do
-- escritório CONGELADOS na emissão. É o que permite reimprimir um laudo de
-- setembro em março e sair igual, mesmo que o motor e os parâmetros tenham
-- mudado. Sem ele o documento seria um relatório, não um laudo.
--
-- `token` é CREDENCIAL VIVA: abre o documento sem login para quem tiver o
-- endereço. Por isso nunca sai em exportação, e por isso a 0068 acrescentou
-- `token_expira_em` e `revogado_em`.
-- ---------------------------------------------------------------------------
create table if not exists public.laudos (
  id              uuid primary key default gen_random_uuid(),             -- [FIXTURE]
  tenant_id       uuid references public.tenants(id) on delete cascade,   -- [FIXTURE][MIGRATION]
  analise_id      uuid references public.analises(id) on delete cascade,  -- [CÓDIGO]

  numero          text,          -- [CÓDIGO] o número que se confere em /verificar
  snapshot        jsonb,         -- [CÓDIGO] ver a nota acima
  token           text,          -- [CÓDIGO] credencial viva
  emitido_em      timestamptz not null default now(),  -- [CÓDIGO]

  token_expira_em timestamptz,   -- [MIGRATION] 0068
  revogado_em     timestamptz,   -- [MIGRATION] 0068
  revogado_por    uuid references auth.users(id) on delete set null  -- [MIGRATION] 0068
);

create index if not exists laudos_tenant_idx  on public.laudos (tenant_id);
create index if not exists laudos_analise_idx on public.laudos (analise_id);
create unique index if not exists laudos_token_idx  on public.laudos (token);
create unique index if not exists laudos_numero_idx on public.laudos (numero);

-- ---------------------------------------------------------------------------
-- TERMOS — a ciência que o cliente ASSINA. A tabela mais sensível do produto.
--
-- Três grupos de coluna, e os três têm regra própria:
--
--   · a DECISÃO (decisao, tipo_decisao, motivo_divergencia) — o que o cliente
--     escolheu, e por que, quando divergiu da recomendação;
--   · a ASSINATURA (otp_*, hash_documento, evidencia, carimbo, metodo) — a
--     prova. `otp_hash` é SEGREDO: nunca sai em exportação nem em log;
--   · o SNAPSHOT — o documento congelado, igual ao do laudo.
--
-- `tenant_id` tem história: a 0020 contava termos por escritório fazendo join
-- com `analises` justamente porque a coluna não existia, e foi um `select`
-- pedindo `termos.tenant_id` que motivou o `auditar-schema.mjs`. Ela aparece
-- no fixture, então existia quando o fixture foi escrito — mas desconfie dela
-- em consulta antiga.
-- ---------------------------------------------------------------------------
create table if not exists public.termos (
  id                 uuid primary key default gen_random_uuid(),             -- [FIXTURE]
  tenant_id          uuid references public.tenants(id) on delete cascade,   -- [FIXTURE]
  analise_id         uuid references public.analises(id) on delete cascade,  -- [CÓDIGO]

  decisao            text,        -- [CÓDIGO] optar | permanecer
  tipo_decisao       text,        -- [MIGRATION] 0052
  motivo_divergencia text,        -- [MIGRATION] 0052
  recomendacao       text,        -- [MIGRATION] 0052
  recomendacao_saida text,        -- [MIGRATION] 0052

  assinante_nome     text,        -- [CÓDIGO]
  assinante_email    text,        -- [CÓDIGO]
  assinante_cpf      text,        -- [CÓDIGO]
  assinado_em        timestamptz, -- [CÓDIGO]
  assinatura_status  text,        -- [CÓDIGO] pendente | assinado
  assinatura_ref     text,        -- [CÓDIGO] referência externa (ZapSign)
  metodo             text,        -- [CÓDIGO] simples | avancada

  -- o segredo do código de uso único. NUNCA sai do banco.
  otp_hash           text,        -- [CÓDIGO]
  otp_expira         timestamptz, -- [CÓDIGO]
  otp_tentativas     smallint not null default 0,  -- [CÓDIGO]

  hash_documento     text,        -- [CÓDIGO] o hash que /verificar confere
  evidencia          jsonb,       -- [CÓDIGO]
  carimbo            jsonb,       -- [CÓDIGO] carimbo do tempo (nível 3)
  snapshot           jsonb,       -- [CÓDIGO]

  token              text,        -- [CÓDIGO] credencial viva
  token_expira_em    timestamptz, -- [MIGRATION] 0068
  revogado_em        timestamptz, -- [MIGRATION] 0068
  revogado_por       uuid references auth.users(id) on delete set null,  -- [MIGRATION] 0068
  criado_em          timestamptz not null default now()  -- [CÓDIGO]
);

create index if not exists termos_tenant_idx  on public.termos (tenant_id);
create index if not exists termos_analise_idx on public.termos (analise_id);
create unique index if not exists termos_token_idx on public.termos (token);

-- ---------------------------------------------------------------------------
-- COMPARATIVOS — o estudo impresso de comparação de regimes.
-- ---------------------------------------------------------------------------
create table if not exists public.comparativos (
  id              uuid primary key default gen_random_uuid(),             -- [FIXTURE]
  tenant_id       uuid references public.tenants(id) on delete cascade,   -- [FIXTURE]
  empresa_id      uuid references public.empresas(id) on delete cascade,  -- [CÓDIGO]

  numero          text,          -- [CÓDIGO]
  entrada         jsonb,         -- [CÓDIGO]
  premissas       jsonb,         -- [CÓDIGO]
  resultado       jsonb,         -- [CÓDIGO]
  escritorio      jsonb,         -- [MIGRATION] identidade congelada
  token           text,          -- [CÓDIGO]
  emitido_em      timestamptz not null default now(),  -- [CÓDIGO]

  token_expira_em timestamptz,   -- [MIGRATION] 0068
  revogado_em     timestamptz,   -- [MIGRATION] 0068
  revogado_por    uuid references auth.users(id) on delete set null  -- [MIGRATION] 0068
);

create index if not exists comparativos_tenant_idx on public.comparativos (tenant_id);
create unique index if not exists comparativos_token_idx on public.comparativos (token);

-- ---------------------------------------------------------------------------
-- ASSINATURAS — o plano pago do escritório.
--
-- Fica no baseline por fidelidade: era assim que o schema existia. A versão de
-- pesquisa não cobra, e quem desliga a cobrança é uma migration posterior —
-- não a ausência da tabela. Reconstruir o passado e mudar o presente são dois
-- commits diferentes, e misturá-los apaga a história.
-- ---------------------------------------------------------------------------
create table if not exists public.assinaturas (
  id                  uuid primary key default gen_random_uuid(),            -- [FIXTURE]
  tenant_id           uuid references public.tenants(id) on delete cascade,  -- [FIXTURE]

  plano_id            text,           -- [CÓDIGO]
  status              text,           -- [CÓDIGO]
  valido_ate          date,           -- [CÓDIGO]
  limite_analises     int,            -- [CÓDIGO] nulo = ilimitado (lib/plano.ts)
  valor_centavos      int not null default 0,  -- [MIGRATION]
  vencimento          date,           -- [MIGRATION]
  origem              text,           -- [MIGRATION]
  pago_em             timestamptz,    -- [MIGRATION]
  cancelada_em        timestamptz,    -- [MIGRATION]
  asaas_id            text,           -- [CÓDIGO]
  asaas_assinatura_id text,           -- [MIGRATION]
  checkout_url        text,           -- [CÓDIGO]
  criado_em           timestamptz not null default now()  -- [INFERIDO]
);

create index if not exists assinaturas_tenant_idx on public.assinaturas (tenant_id);

-- ---------------------------------------------------------------------------
-- AS TRÊS QUE SÓ O FIXTURE REVELOU
--
-- Não apareceram na minha varredura do TypeScript — são escritas por RPC ou
-- por rota que usa `service_role`, e eu as teria esquecido. Estão aqui com o
-- mínimo que o fixture prova, e é pouco: se o app reclamar de coluna
-- faltando nelas, é aqui que falta.
-- ---------------------------------------------------------------------------
create table if not exists public.importacoes (
  id         uuid primary key default gen_random_uuid(),            -- [FIXTURE]
  tenant_id  uuid references public.tenants(id) on delete cascade,  -- [FIXTURE]
  criado_em  timestamptz not null default now()                     -- [INFERIDO]
);

create table if not exists public.convites (
  id         uuid primary key default gen_random_uuid(),            -- [FIXTURE]
  tenant_id  uuid references public.tenants(id) on delete cascade,  -- [FIXTURE]
  email      text,        -- [CÓDIGO] provisionar_workspace casa por lower(email)
  papel      text,        -- [CÓDIGO] provisionar_workspace lê convite.papel
  expira_em  timestamptz, -- [CÓDIGO]
  aceito_em  timestamptz, -- [CÓDIGO]
  aceito_por uuid references auth.users(id) on delete set null,  -- [CÓDIGO]
  criado_em  timestamptz not null default now()  -- [CÓDIGO] order by criado_em desc
);

-- `item_id` e o único saíram do auditor de upsert, não de varredura: a rota
-- `app/api/radar/leitura` faz upsert com `onConflict: "tenant_id,item_id"` —
-- uma leitura por escritório por matéria. A FK para `radar_itens` é declarada
-- no fim do arquivo, e não aqui, para este bloco não depender da ordem em que
-- as tabelas aparecem: já errei isso uma vez neste mesmo arquivo, com `janelas`.
create table if not exists public.radar_leituras (
  id         uuid primary key default gen_random_uuid(),            -- [FIXTURE]
  tenant_id  uuid references public.tenants(id) on delete cascade,  -- [FIXTURE]
  item_id    uuid,                                                  -- [TESTE] auditar-upsert
  lido_em    timestamptz not null default now(),                     -- [INFERIDO]
  criado_em  timestamptz not null default now()                      -- [INFERIDO]
);

create unique index if not exists radar_leituras_unico
  on public.radar_leituras (tenant_id, item_id);

-- ---------------------------------------------------------------------------
-- AS DUAS QUE O TESTE DESCOBRIU
--
-- Estas não vieram de varredura nenhuma: vieram de RODAR as 50 migrations
-- 0020–0069 em cima do baseline, num Postgres 16 limpo, e ver onde quebravam.
-- Onze arquivos falharam, e todos por falta de tabela — mas só DUAS faltavam
-- de verdade. As outras nove falhas eram cascata: a 0020 cria
-- `plataforma_reguas` e `plataforma_envios`, mas abortava antes de chegar lá,
-- e então nove migrations posteriores reclamavam de tabelas que a própria
-- 0020 criaria. Diagnóstico por sintoma teria me feito inventar cinco tabelas
-- em vez de duas.
--
-- `radar_itens` merece uma nota: um comentário na 0056 afirma que ela "é
-- criada pela migration 0053". Não é — a 0053 não tem um `create table`. O
-- comentário estava errado, e só o teste mostrou.
-- ---------------------------------------------------------------------------

-- planos: `id` é TEXT, não uuid. A 0020 faz `where id = 'gratis'`,
-- `'assinatura'` e `'pro_anual'` — são chaves de negócio, escritas à mão.
create table if not exists public.planos (
  id              text primary key,  -- [MIGRATION] 'gratis' | 'assinatura' | 'pro_anual'
  nome            text not null,     -- [CÓDIGO]
  preco_centavos  int not null default 0,  -- [CÓDIGO]
  ordem           int not null default 0,  -- [CÓDIGO] order by ordem
  limite_analises int,                -- [CÓDIGO] null = ilimitado
  -- as duas abaixo o TESTE descobriu: a 0020 faz
  -- `where coalesce(ativo, false) = false` e lê `recorrente` para decidir o
  -- ciclo. São colunas da era pré-0020 que só a execução revelou.
  ativo           boolean not null default true,   -- [TESTE] 0020 linha 164
  recorrente      boolean not null default false   -- [TESTE] 0020 linha 168
  -- as outras 9 colunas entram pela 0020: ciclo, dias_acesso, chamada,
  -- publico, destaque, limite_empresas, limite_usuarios, recursos, atualizado_em
);

-- radar_itens: a matéria do radar de normas. As colunas são exatamente as do
-- select que o app faz; `no_cockpit` entra pela 0054 e `slug` pela 0064.
create table if not exists public.radar_itens (
  id           uuid primary key default gen_random_uuid(),  -- [CÓDIGO]
  titulo       text not null,  -- [CÓDIGO]
  resumo       text,           -- [CÓDIGO]
  o_que_fazer  text,           -- [CÓDIGO]
  fonte        text,           -- [CÓDIGO]
  severidade   text,           -- [CÓDIGO] a 0055 acrescenta o check
  vigencia_em  date,           -- [CÓDIGO]
  publicado_em timestamptz,    -- [CÓDIGO] null = rascunho
  -- `not null default true` e não apenas `boolean`: a 0056 cria um índice
  -- PARCIAL `where ativo`, e índice parcial sobre coluna nullable deixaria de
  -- fora exatamente as linhas com nulo — silenciosamente.
  ativo        boolean not null default true,  -- [TESTE] 0056 linha 48
  criado_em    timestamptz not null default now()  -- [INFERIDO]
);

-- ===========================================================================
-- RLS — E ESTAS POLÍTICAS SÃO MINHAS, NÃO AS ORIGINAIS
--
-- As originais se perderam com as 0001–0019. Reproduzo o padrão que as
-- migrations 0020–0069 usam em 46 políticas, porque é o padrão do produto:
--
--     tenant_id = (select p.tenant_id from public.profiles p where p.id = auth.uid())
--
-- O superadmin entra pela forma inline com `exists`, e não por `e_superadmin()`,
-- por uma razão de ordem: aquela função nasce na 0020, que roda DEPOIS desta.
-- Referenciá-la aqui faria o baseline falhar num banco limpo.
--
-- O QUE ESTAS POLÍTICAS NÃO FAZEM, de propósito: nenhuma dá acesso a `anon`.
-- As páginas públicas por token (/laudo, /termo, /assinar, /coleta) leem com
-- `service_role`, que não passa por RLS, e conferem o token na própria rota.
-- Abrir leitura anônima aqui para "facilitar" aquelas páginas transformaria
-- cada tabela numa API pública.
-- ===========================================================================

alter table public.tenants       enable row level security;
alter table public.profiles      enable row level security;
alter table public.empresas      enable row level security;
alter table public.analises      enable row level security;
alter table public.laudos        enable row level security;
alter table public.termos        enable row level security;
alter table public.comparativos  enable row level security;
alter table public.assinaturas   enable row level security;
alter table public.importacoes   enable row level security;
alter table public.convites      enable row level security;
alter table public.radar_leituras enable row level security;
alter table public.janelas       enable row level security;

-- o tenant da pessoa logada, numa expressão só
create or replace function public.tenant_do_usuario()
returns uuid
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select p.tenant_id from public.profiles p where p.id = auth.uid()
$$;

comment on function public.tenant_do_usuario() is
  'O tenant_id do usuário logado. Usada DENTRO das políticas de RLS, que rodam '
  'com o papel de quem consulta — por isso mantém execute para authenticated.';

-- ela é chamada dentro das políticas: revogar derruba a leitura de tudo
revoke execute on function public.tenant_do_usuario() from public, anon;
grant  execute on function public.tenant_do_usuario() to authenticated, service_role;

do $$
declare
  t text;
  superadmin text := 'exists (select 1 from public.profiles p where p.id = auth.uid() and coalesce(p.is_superadmin, false))';
begin
  foreach t in array array['empresas','analises','laudos','termos','comparativos',
                           'assinaturas','importacoes','convites','radar_leituras']
  loop
    execute format('drop policy if exists %1$s_do_escritorio on public.%1$s', t);
    execute format(
      'create policy %1$s_do_escritorio on public.%1$s for all to authenticated '
      'using (tenant_id = public.tenant_do_usuario() or %2$s) '
      'with check (tenant_id = public.tenant_do_usuario() or %2$s)',
      t, superadmin);
  end loop;
end $$;

-- janelas é CATÁLOGO GLOBAL: todo autenticado lê, só superadmin escreve.
-- Não entra no laço acima porque não tem `tenant_id` para filtrar.
drop policy if exists janelas_leitura on public.janelas;
create policy janelas_leitura on public.janelas for select to authenticated using (true);

drop policy if exists janelas_escrita on public.janelas;
create policy janelas_escrita on public.janelas for all to authenticated
  using (exists (select 1 from public.profiles p where p.id = auth.uid() and coalesce(p.is_superadmin, false)))
  with check (exists (select 1 from public.profiles p where p.id = auth.uid() and coalesce(p.is_superadmin, false)));

-- o próprio escritório, e o superadmin
drop policy if exists tenants_proprio on public.tenants;
create policy tenants_proprio on public.tenants for all to authenticated
  using (id = public.tenant_do_usuario()
         or exists (select 1 from public.profiles p where p.id = auth.uid() and coalesce(p.is_superadmin, false)))
  with check (id = public.tenant_do_usuario()
         or exists (select 1 from public.profiles p where p.id = auth.uid() and coalesce(p.is_superadmin, false)));

-- o próprio perfil, e os colegas do mesmo escritório (a tela de equipe)
drop policy if exists profiles_proprio on public.profiles;
create policy profiles_proprio on public.profiles for select to authenticated
  using (id = auth.uid()
         or tenant_id = public.tenant_do_usuario()
         or exists (select 1 from public.profiles p where p.id = auth.uid() and coalesce(p.is_superadmin, false)));

drop policy if exists profiles_edita_o_proprio on public.profiles;
create policy profiles_edita_o_proprio on public.profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- ===========================================================================
-- O GATILHO DO CADASTRO — recuperado do banco em agosto de 2026
--
-- Nasceu nas 0001–0019 e também se perdeu. Esta é a definição lida do
-- `pg_get_functiondef` do projeto antigo, antes de ele desaparecer, com o
-- `search_path` já na forma completa (`pg_temp` nomeado por último; sem
-- nomear, o Postgres o procura PRIMEIRO, e é o único schema onde qualquer
-- papel cria objeto).
--
-- Ele faz duas coisas: aceita o convite pendente, se houver, ou cria um
-- escritório novo. O `revoke` existe porque o grant padrão do Supabase deixa
-- `PUBLIC` com execute, e o dia em que alguém trocar `returns trigger` por
-- `returns jsonb` a função nasce pública criando tenants sem perguntar.
-- ===========================================================================
create or replace function public.provisionar_workspace()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
#variable_conflict use_column
declare
  novo_tenant uuid;
  nome_escritorio text;
  v_convite public.convites%rowtype;
begin
  -- 1) existe convite pendente e válido para este e-mail?
  select c.* into v_convite
  from public.convites c
  where lower(c.email) = lower(new.email)
    and c.aceito_em is null
    and c.expira_em > now()
  order by c.criado_em desc
  limit 1;

  if found then
    insert into public.profiles (id, tenant_id, email, nome, role)
    values (new.id, v_convite.tenant_id, new.email,
            nullif(new.raw_user_meta_data ->> 'nome', ''),
            coalesce(v_convite.papel, 'membro'));

    update public.convites c
       set aceito_em = now(), aceito_por = new.id
     where c.id = v_convite.id;

    return new;
  end if;

  -- 2) sem convite: cria um escritório novo
  nome_escritorio := coalesce(
    nullif(new.raw_user_meta_data ->> 'escritorio', ''),
    split_part(new.email, '@', 1)
  );

  insert into public.tenants (nome) values (nome_escritorio)
  returning id into novo_tenant;

  insert into public.profiles (id, tenant_id, email, nome, role)
  values (new.id, novo_tenant, new.email,
          nullif(new.raw_user_meta_data ->> 'nome', ''), 'owner');

  return new;
end;
$$;

revoke execute on function public.provisionar_workspace() from public, anon, authenticated;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.provisionar_workspace();

-- ---------------------------------------------------------------------------
-- AS CHAVES QUE PRECISAM DAS DUAS PONTAS PRONTAS
--
-- Declaradas aqui, no fim, e não junto da tabela: dentro de um arquivo só, a
-- ordem das declarações é o que decide se ele roda. Guardadas por `if not
-- exists` na própria consulta ao catálogo, porque `add constraint` não aceita
-- `if not exists` e o arquivo precisa rodar duas vezes sem erro.
-- ---------------------------------------------------------------------------
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'radar_leituras_item_fk') then
    alter table public.radar_leituras
      add constraint radar_leituras_item_fk
      foreign key (item_id) references public.radar_itens(id) on delete cascade;
  end if;
end $$;

comment on function public.provisionar_workspace() is
  'Gatilho de auth.users: aceita o convite pendente ou cria escritório novo. '
  'RECONSTRUÍDA na 0001 a partir da definição lida do banco antigo. O revoke é '
  'proposital: se um dia virar RPC, precisa de guard interno ANTES de qualquer grant.';
