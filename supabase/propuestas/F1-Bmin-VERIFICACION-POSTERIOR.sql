-- =============================================================================
-- F1-B-MÍNIMA · VERIFICACIÓN POSTERIOR EN PRODUCCIÓN — SOLO LECTURA
-- Una única sentencia SELECT: no crea, modifica ni bloquea nada.
-- Ejecutar en Supabase → SQL Editor (rol postgres) JUSTO DESPUÉS de B-mínima.
-- Generada a partir de F1-Bmin-PREVALIDACION.sql: mismo código y mismas 34
-- comprobaciones; solo cambian las que B-mínima debe cambiar (12, 13, 14 y 34).
-- Las demás deben devolver EXACTAMENTE el mismo valor "actual" que en la
-- prevalidación, y las filas INFO (28–33) también: si alguna cambia, B tocó algo
-- fuera de su alcance.
-- =============================================================================
-- Devuelve una fila por comprobación:
--   resultado = OK       → coincide con lo esperado.
--   resultado = DETENER  → el estado no es el esperado: NO continuar con C; enviar el
--                          resultado para revisión (no revertir sin autorización).
--   resultado = INFO     → comparar con el mismo número de la prevalidación: debe
--                          coincidir exactamente. Solo las filas
--                          28–33 son INFO; se identifican por esperado = 'INFO'.
-- Valores nulos: una comprobación que no puede evaluarse (objeto inexistente, valor
--   NULL) da SIEMPRE DETENER, nunca OK ni INFO. Todas las comprobaciones devuelven
--   exactamente una fila (agregados o LEFT JOIN desde una fila fija); deben salir 34.
-- Datos personales: solo se devuelven recuentos y huellas md5; ni ids de usuario,
-- ni correos, ni contenido de pedidos.
-- Estado esperado: el de la prevalidación SIN products_delete_admin y SIN DELETE para
-- authenticated. Ningún otro cambio.
-- =============================================================================
with
expected_pol(policyname, cmd, roles, qual, wc) as (values
  ('products_insert_admin',         'INSERT', '{authenticated}',      '',                                'current_user_is_admin()'),
  ('products_select_admin',         'SELECT', '{authenticated}',      'current_user_is_admin()',         ''),
  ('products_select_public_active', 'SELECT', '{anon,authenticated}', '(active IS DISTINCT FROM false)', ''),
  ('products_update_admin',         'UPDATE', '{authenticated}',      'current_user_is_admin()',         'current_user_is_admin()')),
pol as (
  select policyname::text, cmd::text, roles::text, coalesce(qual, '') as qual, coalesce(with_check, '') as wc
  from pg_policies where schemaname = 'public' and tablename = 'products'),
pol_diff as (
  (select * from pol except select * from expected_pol)
  union all
  (select * from expected_pol except select * from pol)),
expected_priv(rol, priv, val) as (values
  ('anon', 'SELECT', true), ('anon', 'INSERT', false), ('anon', 'UPDATE', false), ('anon', 'DELETE', false), ('anon', 'TRUNCATE', false),
  ('authenticated', 'SELECT', true), ('authenticated', 'INSERT', true), ('authenticated', 'UPDATE', true), ('authenticated', 'DELETE', false), ('authenticated', 'TRUNCATE', false),
  ('service_role', 'SELECT', true), ('service_role', 'INSERT', true), ('service_role', 'UPDATE', true), ('service_role', 'DELETE', true), ('service_role', 'TRUNCATE', true)),
priv_diff as (
  select e.rol || ' ' || e.priv || '=' || has_table_privilege(e.rol, 'public.products', e.priv) as d
  from expected_priv e where has_table_privilege(e.rol, 'public.products', e.priv) is distinct from e.val),
acl as (
  select a.grantee, a.grantor, a.privilege_type, c.relowner
  from pg_class c, aclexplode(c.relacl) a where c.oid = 'public.products'::regclass),
skus as (
  select product_code, active, substring(product_code from '^PROD([0-9]+)$')::bigint as num
  from public.products),
originals as (select 'PROD' || lpad(g::text, 3, '0') as code from generate_series(1, 13) g),
checks(n, comprobacion, esperado, actual, ok) as (
  select 1, 'Ejecutor de la consulta (debe ser el propietario de products)', 'postgres', current_user::text, current_user = 'postgres'
  union all
  select 2, 'Propietario / RLS activada / RLS forzada', 'postgres / true / false',
         coalesce(pg_get_userbyid(c.relowner) || ' / ' || c.relrowsecurity || ' / ' || c.relforcerowsecurity, 'products no existe'),
         coalesce(pg_get_userbyid(c.relowner) = 'postgres' and c.relrowsecurity and not c.relforcerowsecurity, false)
  from (select 1) as fila left join pg_class c on c.oid = to_regclass('public.products')
  union all
  select 3, 'Columnas de products (16, sin sizes/lengths)',
         'active,category,created_at,description,id,image,length,material,materials,name,price,product_code,sixe,size,stock,targetGender',
         coalesce(string_agg(column_name::text, ',' order by column_name collate "C"), ''),
         coalesce(string_agg(column_name::text, ',' order by column_name collate "C"), '')
           = 'active,category,created_at,description,id,image,length,material,materials,name,price,product_code,sixe,size,stock,targetGender'
  from information_schema.columns where table_schema = 'public' and table_name = 'products'
  union all
  select 4, 'Productos totales', '14', count(*)::text, count(*) = 14 from public.products
  union all
  select 5, 'Productos activos (active distinto de false)', '13',
         count(*) filter (where active is distinct from false)::text,
         count(*) filter (where active is distinct from false) = 13 from public.products
  union all
  select 6, 'PROD001–PROD013 presentes y activos', '13',
         count(*)::text, count(*) = 13
  from skus s join originals o on o.code = s.product_code where s.active is distinct from false
  union all
  select 7, 'PROD014 existe y está desactivado', '1 fila, active=false',
         count(*) || ' fila(s), active=' || coalesce(string_agg(coalesce(active::text, 'null'), ','), '-'),
         count(*) = 1 and coalesce(bool_and(active is not distinct from false), false)
  from public.products where product_code = 'PROD014'
  union all
  select 8, 'SKU fuera de PROD001–PROD014', '0',
         count(*)::text, count(*) = 0
  from skus where product_code is null
     or product_code not in (select code from originals union all select 'PROD014')
  union all
  select 9, 'SKU duplicados', '0', count(*)::text, count(*) = 0
  from (select product_code from public.products where product_code is not null group by 1 having count(*) > 1) d
  union all
  select 10, 'SKU nulos o con formato distinto de PROD<n>', '0', count(*)::text, count(*) = 0
  from public.products where product_code is null or product_code !~ '^PROD[0-9]+$'
  union all
  select 11, 'Mayor sufijo de SKU', '14', coalesce(max(num), 0)::text, coalesce(max(num), 0) = 14 from skus
  union all
  select 12, 'Políticas de products (4 restantes, texto idéntico a S1)', '0 diferencias',
         (select count(*) from pol_diff) || ' diferencias: ' || coalesce((select string_agg(policyname, ',' order by policyname) from pol), ''),
         (select count(*) from pol_diff) = 0
  union all
  select 13, 'products_delete_admin eliminada', 'no existe',
         case when exists (select 1 from pol where policyname = 'products_delete_admin') then 'EXISTE' else 'no existe' end,
         not exists (select 1 from pol where policyname = 'products_delete_admin')
  union all
  select 14, 'Privilegios efectivos SELECT/INSERT/UPDATE/DELETE/TRUNCATE (anon, authenticated, service_role)',
         '0 diferencias (DELETE y TRUNCATE solo service_role; SELECT/INSERT/UPDATE como antes)',
         (select count(*) from priv_diff) || coalesce(': ' || (select string_agg(d, '; ') from priv_diff), ''),
         (select count(*) from priv_diff) = 0
  union all
  select 15, 'ACL de tabla: PUBLIC sin permisos; anon/authenticated concedidos por el propietario', '0 / 0',
         (select count(*) from acl where grantee = 0) || ' / ' ||
         (select count(*) from acl where grantee in (select oid from pg_roles where rolname in ('anon', 'authenticated')) and grantor <> relowner),
         (select count(*) from acl where grantee = 0) = 0
         and (select count(*) from acl where grantee in (select oid from pg_roles where rolname in ('anon', 'authenticated')) and grantor <> relowner) = 0
  union all
  select 16, 'ACL por columnas en products', '0', count(*)::text, count(*) = 0
  from pg_attribute where attrelid = 'public.products'::regclass and attnum > 0 and attacl is not null
  union all
  select 17, 'Restricciones de products', 'products_pkey,unique_product_code',
         coalesce(string_agg(conname::text, ',' order by conname), ''),
         coalesce(string_agg(conname::text, ',' order by conname), '') = 'products_pkey,unique_product_code'
  from pg_constraint where conrelid = 'public.products'::regclass
  union all
  select 18, 'Triggers de products', 'product_code_trigger',
         coalesce(string_agg(tgname::text, ',' order by tgname), ''), coalesce(string_agg(tgname::text, ',' order by tgname), '') = 'product_code_trigger'
  from pg_trigger where tgrelid = 'public.products'::regclass and not tgisinternal
  union all
  select 19, 'C NO aplicada: generate_product_code() como en S1 (propietario / DEFINER / config / md5 del cuerpo) · secuencia · trigger de inmutabilidad',
         'postgres / false / null / 9af15d9d6e2bcb8df2e5504c71477a6d · secuencia=false · inmutabilidad=false',
         coalesce(pg_get_userbyid(f.proowner) || ' / ' || f.prosecdef || ' / ' || coalesce(f.proconfig::text, 'null') || ' / ' || md5(f.prosrc),
                  'generate_product_code() NO EXISTE')
           || ' · secuencia=' || (to_regclass('private.product_code_seq') is not null)
           || ' · inmutabilidad=' || (to_regprocedure('private.prevent_product_code_change()') is not null),
         coalesce(pg_get_userbyid(f.proowner) = 'postgres'
                  and f.prosecdef = false
                  and f.proconfig is null
                  and md5(f.prosrc) = '9af15d9d6e2bcb8df2e5504c71477a6d', false)
         and to_regclass('private.product_code_seq') is null
         and to_regprocedure('private.prevent_product_code_change()') is null
  from (select 1) as fila left join pg_proc f on f.oid = to_regprocedure('public.generate_product_code()')
  union all
  select 20, 'F1.2 NO aplicada (sin public.admin_delete_product)', 'false',
         (to_regprocedure('public.admin_delete_product(uuid, text)') is not null)::text,
         to_regprocedure('public.admin_delete_product(uuid, text)') is null
  union all
  select 21, 'current_user_is_admin(): propietario / DEFINER / search_path', 'postgres / true / {search_path=""}',
         coalesce(pg_get_userbyid(f.proowner) || ' / ' || f.prosecdef || ' / ' || coalesce(f.proconfig::text, 'null'),
                  'current_user_is_admin() NO EXISTE'),
         coalesce(pg_get_userbyid(f.proowner) = 'postgres' and f.prosecdef
                  and f.proconfig is not distinct from array['search_path=""'], false)
  from (select 1) as fila left join pg_proc f on f.oid = to_regprocedure('public.current_user_is_admin()')
  union all
  select 22, 'private.is_admin() existe y es SECURITY DEFINER', 'true',
         coalesce((select prosecdef::text from pg_proc where oid = to_regprocedure('private.is_admin()')), 'no existe'),
         coalesce((select prosecdef from pg_proc where oid = to_regprocedure('private.is_admin()')), false)
  union all
  select 23, 'Administradores registrados (solo recuento)', '1', count(*)::text, count(*) = 1 from private.admins
  union all
  select 24, 'Bucket products público (buckets totales)', 'true (1)',
         coalesce((select public::text from storage.buckets where id = 'products'), 'no existe') || ' (' || (select count(*) from storage.buckets) || ')',
         coalesce((select public from storage.buckets where id = 'products'), false)
  union all
  select 25, 'Políticas de storage.objects (las 4 de products_bucket_admin_*)',
         'products_bucket_admin_delete,products_bucket_admin_insert,products_bucket_admin_select,products_bucket_admin_update',
         coalesce(string_agg(policyname::text, ',' order by policyname), ''),
         coalesce(string_agg(policyname::text, ',' order by policyname), '')
           = 'products_bucket_admin_delete,products_bucket_admin_insert,products_bucket_admin_select,products_bucket_admin_update'
  from pg_policies where schemaname = 'storage' and tablename = 'objects'
  union all
  select 26, 'Claves foráneas que referencian products (tabla.restricción:acción ON DELETE)',
         'pedidos_producto.order_items_product_id_fkey:a',
         coalesce(string_agg(conrelid::regclass::text || '.' || conname || ':' || confdeltype::text, ',' order by conname), ''),
         coalesce(string_agg(regexp_replace(conrelid::regclass::text, '^public\.', '') || '.' || conname || ':' || confdeltype::text, ',' order by conname), '')
           = 'pedidos_producto.order_items_product_id_fkey:a'
  from pg_constraint where contype = 'f' and confrelid = 'public.products'::regclass
  union all
  select 27, 'Vistas que dependen de products', '0',
         count(distinct rw.ev_class)::text, count(distinct rw.ev_class) = 0
  from pg_depend d join pg_rewrite rw on rw.oid = d.objid
  where d.classid = 'pg_rewrite'::regclass and d.refobjid = 'public.products'::regclass
    and rw.ev_class <> 'public.products'::regclass
  union all
  select 34, 'ACL de authenticated / anon sobre products (concedido por el propietario)', 'INSERT,SELECT,UPDATE / SELECT',
         coalesce((select string_agg(privilege_type, ',' order by privilege_type) from acl where grantee = (select oid from pg_roles where rolname = 'authenticated')), '') || ' / ' ||
         coalesce((select string_agg(privilege_type, ',' order by privilege_type) from acl where grantee = (select oid from pg_roles where rolname = 'anon')), ''),
         coalesce((select string_agg(privilege_type, ',' order by privilege_type) from acl where grantee = (select oid from pg_roles where rolname = 'authenticated')), '') = 'INSERT,SELECT,UPDATE'
         and coalesce((select string_agg(privilege_type, ',' order by privilege_type) from acl where grantee = (select oid from pg_roles where rolname = 'anon')), '') = 'SELECT'
  union all
  select 28, 'Pedidos (recuento)', 'INFO', count(*)::text, null from public.pedidos
  union all
  select 29, 'Líneas de pedido (recuento) / líneas que apuntan a PROD014', 'INFO',
         count(*) || ' / ' || count(*) filter (where product_id = (select id from public.products where product_code = 'PROD014')), null
  from public.pedidos_producto
  union all
  select 30, 'Objetos en el bucket products (S1: 10; PROD014 puede haber añadido alguno)', 'INFO',
         count(*)::text, null from storage.objects where bucket_id = 'products'
  union all
  select 31, 'Huella md5 de todas las filas de products (debe repetirse tras B)', 'INFO',
         md5(coalesce(string_agg(to_jsonb(p)::text, '|' order by p.id), '')), null from public.products p
  union all
  select 32, 'Huella md5 de pedidos + líneas (debe repetirse tras B)', 'INFO',
         md5((select coalesce(string_agg(to_jsonb(t)::text, '|' order by t.id), '') from public.pedidos t) || '#' ||
             (select coalesce(string_agg(to_jsonb(t)::text, '|' order by t.id), '') from public.pedidos_producto t)), null
  union all
  select 33, 'Huella md5 de storage.objects del bucket products (debe repetirse tras B)', 'INFO',
         md5(coalesce(string_agg(o.id::text || o.name || coalesce(o.updated_at::text, ''), '|' order by o.id), '')), null
  from storage.objects o where o.bucket_id = 'products'
)
select n, comprobacion, esperado, coalesce(actual, '(nulo)') as actual,
       case when esperado = 'INFO' then 'INFO'
            when ok is true        then 'OK'
            else 'DETENER'                       -- false o NULL: nunca se da por válido
       end as resultado
from checks
order by n;
