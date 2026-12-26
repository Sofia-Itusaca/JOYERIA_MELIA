-- =============================================================================
-- F1.1 · INSTANTÁNEA DE RESPALDO (SOLO LECTURA)
-- =============================================================================
-- Qué es: UNA consulta SELECT que devuelve UNA celda (`snapshot`) con un documento
--   JSON del estado actual. No modifica nada: no hay INSERT, UPDATE, DELETE, DDL,
--   GRANT ni llamadas a funciones que escriban.
-- Dónde: Supabase Dashboard → SQL Editor (rol postgres). Ver F1.1-PLAN-APLICACION.md
--   para exportar el resultado y comprobarlo con supabase/herramientas/snapshot.mjs.
-- Cuándo: antes de cada etapa y después de cada etapa (S0, S1, S2…).
--
-- Contenido:
--   products.columns     esquema de columnas
--   products.rows        TODAS las filas con TODAS sus columnas (to_jsonb)
--   products.row_hashes  md5 por fila sobre las 16 columnas originales (permite
--                        comprobar que las filas siguen intactas aunque luego se
--                        añadan columnas nuevas, p. ej. sizes/lengths)
--   products.rls, policies, table_acl, column_acl, effective_privileges,
--   constraints, indexes, triggers
--   storage.policies (objects y buckets), storage.rls, buckets (todos),
--   storage.objects del bucket products (nombre, metadata), recuento por bucket
--   functions            definición completa de las funciones de administración
--                        y de SKU (public y private) + ACL
--   sequences            secuencias de public y private
--   admins_count         SOLO el número de filas de private.admins (sin ids)
--   checksums            md5 de cada sección (para comparar rápido)
--
-- Privacidad: no incluye contraseñas, tokens ni claves. De storage.objects se
--   excluyen owner, owner_id y user_metadata. De private.admins solo el recuento.
--   No se lee ninguna tabla de usuarios (auth.users, public.users, profiles).
-- =============================================================================

with
core_cols(c) as (
  values (array['id','name','price','image','category','material','sixe','length','stock',
                'created_at','product_code','active','targetGender','description','size','materials']::text[])
),
p_columns as (
  select coalesce(jsonb_agg(jsonb_build_object(
           'name', column_name, 'type', data_type, 'udt', udt_name,
           'nullable', is_nullable, 'default', column_default, 'ordinal', ordinal_position)
         order by ordinal_position), '[]'::jsonb) as v
  from information_schema.columns
  where table_schema = 'public' and table_name = 'products'
),
p_rows as (
  select coalesce(jsonb_agg(to_jsonb(p) order by p.created_at, p.id), '[]'::jsonb) as v
  from public.products p
),
p_hashes as (
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'product_code', p.product_code, 'md5_core', h.md5_core)
                            order by p.created_at, p.id), '[]'::jsonb) as v
  from public.products p
  cross join lateral (
    select md5(coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb)::text) as md5_core
    from jsonb_each(to_jsonb(p)) e, core_cols
    where e.key = any (core_cols.c)
  ) h
),
p_rls as (
  select jsonb_build_object('rls_enabled', c.relrowsecurity, 'rls_forced', c.relforcerowsecurity,
                            'owner', pg_get_userbyid(c.relowner)) as v
  from pg_class c where c.oid = 'public.products'::regclass
),
p_policies as (
  select coalesce(jsonb_agg(jsonb_build_object(
           'policy', policyname, 'permissive', permissive, 'roles', roles, 'cmd', cmd,
           'using', qual, 'with_check', with_check) order by policyname), '[]'::jsonb) as v
  from pg_policies where schemaname = 'public' and tablename = 'products'
),
p_table_acl as (
  select coalesce(jsonb_agg(x order by x->>'grantee', x->>'privilege'), '[]'::jsonb) as v
  from (
    select jsonb_build_object(
             'grantee', case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end,
             'grantor', pg_get_userbyid(a.grantor), 'privilege', a.privilege_type, 'grantable', a.is_grantable) as x
    from pg_class c, aclexplode(c.relacl) a
    where c.oid = 'public.products'::regclass
  ) s
),
p_column_acl as (
  select coalesce(jsonb_agg(x order by x->>'column', x->>'grantee', x->>'privilege'), '[]'::jsonb) as v
  from (
    select jsonb_build_object(
             'column', att.attname,
             'grantee', case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end,
             'privilege', a.privilege_type, 'grantable', a.is_grantable) as x
    from pg_attribute att, aclexplode(att.attacl) a
    where att.attrelid = 'public.products'::regclass and att.attnum > 0 and not att.attisdropped
      and att.attacl is not null
  ) s
),
p_effective as (
  select coalesce(jsonb_agg(jsonb_build_object(
           'role', r, 'privilege', pr,
           'table_level', has_table_privilege(r, 'public.products', pr),
           'any_column', case when pr in ('SELECT','INSERT','UPDATE','REFERENCES')
                              then has_any_column_privilege(r, 'public.products', pr) end)
         order by r, pr), '[]'::jsonb) as v
  from unnest(array['anon','authenticated']) r,
       unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) pr
),
p_constraints as (
  select coalesce(jsonb_agg(jsonb_build_object(
           'name', conname, 'type', contype, 'definition', pg_get_constraintdef(oid), 'validated', convalidated)
         order by conname), '[]'::jsonb) as v
  from pg_constraint where conrelid = 'public.products'::regclass
),
p_indexes as (
  select coalesce(jsonb_agg(jsonb_build_object('name', indexname, 'definition', indexdef) order by indexname), '[]'::jsonb) as v
  from pg_indexes where schemaname = 'public' and tablename = 'products'
),
p_triggers as (
  select coalesce(jsonb_agg(jsonb_build_object(
           'name', t.tgname, 'enabled', t.tgenabled, 'definition', pg_get_triggerdef(t.oid))
         order by t.tgname), '[]'::jsonb) as v
  from pg_trigger t where t.tgrelid = 'public.products'::regclass and not t.tgisinternal
),
s_policies as (
  select coalesce(jsonb_agg(jsonb_build_object(
           'table', tablename, 'policy', policyname, 'permissive', permissive, 'roles', roles, 'cmd', cmd,
           'using', qual, 'with_check', with_check) order by tablename, policyname), '[]'::jsonb) as v
  from pg_policies where schemaname = 'storage' and tablename in ('objects', 'buckets')
),
s_rls as (
  select coalesce(jsonb_object_agg(c.relname, jsonb_build_object('rls_enabled', c.relrowsecurity,
                                                                'rls_forced', c.relforcerowsecurity)), '{}'::jsonb) as v
  from pg_class c join pg_namespace n on n.oid = c.relnamespace
  where n.nspname = 'storage' and c.relname in ('objects', 'buckets')
),
s_buckets as (
  select coalesce(jsonb_agg(to_jsonb(b) - 'owner' - 'owner_id' order by b.id), '[]'::jsonb) as v
  from storage.buckets b
),
s_objects as (
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', o.id, 'name', o.name, 'metadata', o.metadata,
           'created_at', o.created_at, 'updated_at', o.updated_at) order by o.name), '[]'::jsonb) as v
  from storage.objects o where o.bucket_id = 'products'
),
s_counts as (
  select coalesce(jsonb_object_agg(bucket_id, n), '{}'::jsonb) as v
  from (select bucket_id, count(*) as n from storage.objects group by bucket_id) s
),
fns as (
  select coalesce(jsonb_agg(jsonb_build_object(
           'schema', n.nspname, 'name', p.proname, 'args', pg_get_function_identity_arguments(p.oid),
           'security_definer', p.prosecdef, 'config', p.proconfig, 'owner', pg_get_userbyid(p.proowner),
           'acl', p.proacl::text, 'definition', pg_get_functiondef(p.oid))
         order by n.nspname, p.proname, pg_get_function_identity_arguments(p.oid)), '[]'::jsonb) as v
  from pg_proc p join pg_namespace n on n.oid = p.pronamespace
  where p.prokind in ('f', 'p')
    and (n.nspname = 'private'
         or (n.nspname = 'public' and (p.proname in ('generate_product_code', 'current_user_is_admin')
                                       or p.proname ilike '%admin%' or p.proname ilike '%product%')))
),
seqs as (
  select coalesce(jsonb_agg(jsonb_build_object(
           'schema', schemaname, 'name', sequencename, 'last_value', last_value,
           'start', start_value, 'increment', increment_by) order by schemaname, sequencename), '[]'::jsonb) as v
  from pg_sequences where schemaname in ('public', 'private')
),
sections as (
  select
    jsonb_build_object(
      'count', (select count(*) from public.products),
      'columns', (select v from p_columns),
      'rows', (select v from p_rows),
      'row_hashes', (select v from p_hashes)) as products,
    jsonb_build_object(
      'rls', (select v from p_rls),
      'policies', (select v from p_policies),
      'table_acl', (select v from p_table_acl),
      'column_acl', (select v from p_column_acl),
      'effective_privileges', (select v from p_effective),
      'constraints', (select v from p_constraints),
      'indexes', (select v from p_indexes),
      'triggers', (select v from p_triggers)) as products_security,
    jsonb_build_object(
      'rls', (select v from s_rls),
      'policies', (select v from s_policies),
      'buckets', (select v from s_buckets),
      'products_objects', (select v from s_objects),
      'objects_per_bucket', (select v from s_counts)) as storage,
    (select v from fns) as functions,
    (select v from seqs) as sequences,
    (select count(*) from private.admins) as admins_count
)
select jsonb_build_object(
  'meta', jsonb_build_object(
    'snapshot_format', 'joyas-melia/F1.1/v1',
    'generated_at', now(),
    'database', current_database(),
    'server_version', current_setting('server_version'),
    'executed_by', current_user,
    -- Si el rol no salta la RLS ni es propietario, products/storage.objects podrían
    -- leerse incompletos SIN error: snapshot.mjs lo avisa.
    'executed_by_bypassrls', (select r.rolbypassrls or r.rolsuper from pg_roles r where r.rolname = current_user),
    'products_owner_is_executor', (select pg_get_userbyid(c.relowner) = current_user
                                   from pg_class c where c.oid = 'public.products'::regclass)),
  'products', s.products,
  'products_security', s.products_security,
  'storage', s.storage,
  'functions', s.functions,
  'sequences', s.sequences,
  'admins_count', s.admins_count,
  'checksums', jsonb_build_object(
    'products_rows', md5((s.products -> 'rows')::text),
    'products_row_hashes', md5((s.products -> 'row_hashes')::text),
    'products_columns', md5((s.products -> 'columns')::text),
    'products_security', md5(s.products_security::text),
    'storage_policies', md5((s.storage -> 'policies')::text),
    'storage_buckets', md5((s.storage -> 'buckets')::text),
    'storage_objects', md5((s.storage -> 'products_objects')::text),
    'functions', md5(s.functions::text),
    'sequences', md5(s.sequences::text))
)::text as snapshot
from sections s;
