-- ============================================================================
-- 0070 · O BUCKET `logos`, EM SQL — 04/12/2026
--
-- POR QUE ISTO EXISTE, E POR QUE NÃO É SÓ CONVENIÊNCIA
--
-- O cabeçalho da 0001 dizia, em texto:
--
--     "O QUE NÃO É TABELA E O PROJETO NOVO PRECISA: o bucket de Storage
--      `logos`. Crie o bucket como PÚBLICO."
--
-- Era instrução para um humano clicar no painel. Três problemas, em ordem de
-- gravidade:
--
-- 1. NÃO É REPRODUZÍVEL. O projeto de pesquisa promete, na seção 5, que um
--    terceiro recompila a versão e refaz o cálculo. Um clique num painel não
--    entra em nenhuma versão: quem clonar o repositório e rodar as migrations
--    tem um banco completo e um app que falha ao subir logo, sem dizer por quê.
--
-- 2. AS POLÍTICAS FICAVAM IMPLÍCITAS. "Crie como público" resolve a LEITURA e
--    cala sobre a ESCRITA. Sem política de insert, o Storage recusa tudo e o
--    sintoma é a mensagem genérica da tela ("Não consegui subir o logo.
--    Verifique se é PNG ou JPG") — que manda a pessoa investigar o arquivo
--    quando o problema é permissão.
--
-- 3. DUAS FORMAS DE CAMINHO, E UMA DELAS É DA PLATAFORMA. O app grava em dois
--    formatos, e eles têm donos diferentes:
--
--      <tenant_id>/logo.png     o logo do escritório       → app/painel/config
--      novidades/<epoch>.png    imagem de comunicado       → components/NovidadeEmail
--
--    Uma política única "authenticated pode escrever" deixaria qualquer
--    escritório sobrescrever o logo de outro — e, pior, publicar imagem em
--    `novidades/`, que entra em e-mail que sai com a marca da plataforma.
--
-- A REGRA AQUI: a primeira pasta do caminho é o dono. Ou ela é o `tenant_id`
-- de quem está gravando, ou é `novidades` e quem grava é a plataforma.
--
-- Idempotente. Roda em projeto novo e em projeto que já tenha o bucket criado
-- à mão — o `on conflict` cuida do primeiro caso e o `drop policy if exists`
-- do segundo.
-- ============================================================================

-- ─────────────────────────────────────────────────── 1) o bucket, público
--
-- PÚBLICO é decisão, não descuido: o logo é impresso no laudo que o cliente do
-- escritório abre por link, sem sessão. `getPublicUrl` não assina nada, então
-- um bucket privado faria a capa do documento chegar quebrada para o
-- destinatário — que é exatamente quem precisa vê-la.
--
-- O que o público NÃO dá é escrita: isso são as políticas abaixo.
insert into storage.buckets (id, name, public)
values ('logos', 'logos', true)
on conflict (id) do update set public = true;

-- ───────────────────────────────── 2) leitura: qualquer um, inclusive anônimo
drop policy if exists logos_leitura_publica on storage.objects;
create policy logos_leitura_publica on storage.objects
  for select
  using (bucket_id = 'logos');

-- ─────────────────────────────── 3) escrita no espaço do próprio escritório
--
-- `storage.foldername(name)` devolve as pastas do caminho; o [1] é a primeira.
-- Comparar com `tenant_do_usuario()` é o que amarra o arquivo ao escritório de
-- quem está logado — a mesma função que as políticas das tabelas usam, para a
-- regra de tenancy existir num lugar só.
--
-- Os três comandos separados são de propósito. `for all` incluiria select e
-- reabriria a leitura por outro caminho, com condição mais estreita; duas
-- políticas de select no mesmo bucket viram OR, e o resultado é uma regra que
-- ninguém consegue ler na hora de auditar.
drop policy if exists logos_insert_do_tenant on storage.objects;
create policy logos_insert_do_tenant on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'logos'
    and (storage.foldername(name))[1] = public.tenant_do_usuario()::text
  );

drop policy if exists logos_update_do_tenant on storage.objects;
create policy logos_update_do_tenant on storage.objects
  for update to authenticated
  using (
    bucket_id = 'logos'
    and (storage.foldername(name))[1] = public.tenant_do_usuario()::text
  )
  with check (
    bucket_id = 'logos'
    and (storage.foldername(name))[1] = public.tenant_do_usuario()::text
  );

drop policy if exists logos_delete_do_tenant on storage.objects;
create policy logos_delete_do_tenant on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'logos'
    and (storage.foldername(name))[1] = public.tenant_do_usuario()::text
  );

-- ───────────────────────────────────── 4) a pasta `novidades/` é da plataforma
--
-- `e_plataforma()` e não `e_superadmin()`: a primeira também reconhece o
-- service_role, e é ela que a 0042 estabeleceu como a guarda da plataforma. Usar
-- a antiga aqui criaria a segunda definição de "quem é o dono" — que é como as
-- duas divergem.
drop policy if exists logos_novidades_plataforma on storage.objects;
create policy logos_novidades_plataforma on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'logos'
    and (storage.foldername(name))[1] = 'novidades'
    and public.e_plataforma()
  );

drop policy if exists logos_novidades_update on storage.objects;
create policy logos_novidades_update on storage.objects
  for update to authenticated
  using (bucket_id = 'logos' and (storage.foldername(name))[1] = 'novidades' and public.e_plataforma())
  with check (bucket_id = 'logos' and (storage.foldername(name))[1] = 'novidades' and public.e_plataforma());

drop policy if exists logos_novidades_delete on storage.objects;
create policy logos_novidades_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'logos' and (storage.foldername(name))[1] = 'novidades' and public.e_plataforma());

comment on policy logos_leitura_publica on storage.objects is
  'O logo entra na capa do laudo que o cliente abre por link, sem sessão. '
  'Leitura aberta é requisito do produto, não folga de segurança.';
