-- =============================================================================
-- F1.1 · CONSULTAS DE VERIFICACIÓN (SOLO LECTURA)
-- =============================================================================
-- Cada bloque V* es independiente: se puede ejecutar solo, en cualquier momento,
-- antes o después de cualquier etapa. Ninguno depende de cambios no aplicados:
-- las columnas opcionales (sizes, lengths) se leen con to_jsonb(p) -> 'sizes',
-- que devuelve NULL si la columna no existe, en vez de fallar.
-- Ninguna consulta modifica datos ni devuelve datos personales.
-- =============================================================================

-- V1 · Número de productos
select count(*) as total_productos from public.products;

-- V2 · Activos / inactivos / sin valor
select count(*) filter (where active is true)  as activos,
       count(*) filter (where active is false) as inactivos,
       count(*) filter (where active is null)  as active_nulo
from public.products;

-- V3 · SKU: duplicados, nulos, formato y serie
--   (si la propuesta C ya está aplicada, el siguiente SKU lo da private.product_code_seq, ver V13;
--    siguiente_ya_existe = true entonces significa "revertir C bloquearía las altas")
select product_code, count(*) as veces
from public.products group by product_code having count(*) > 1;              -- esperado: 0 filas
select count(*) filter (where product_code is null)                as sku_nulos,
       count(*) filter (where product_code !~ '^PROD[0-9]+$')      as sku_formato_distinto,
       max(substring(product_code from '^PROD([0-9]+)$')::bigint)  as sufijo_maximo,
       count(*)                                                    as filas,
       'PROD' || lpad((count(*) + 1)::text, 3, '0')                as siguiente_con_generador_actual,
       exists (select 1 from public.products q
               where q.product_code = 'PROD' || lpad(((select count(*) from public.products) + 1)::text, 3, '0'))
                                                                   as siguiente_ya_existe   -- esperado: false
from public.products;

-- V4 · Stock nulo o negativo, precio negativo o con más de 2 decimales
select count(*) filter (where stock is null) as stock_nulo,
       count(*) filter (where stock < 0)     as stock_negativo,
       count(*) filter (where price is null) as precio_nulo,
       count(*) filter (where price < 0)     as precio_negativo,
       count(*) filter (where scale(price) > 2) as precio_mas_de_2_decimales
from public.products;

-- V5 · Valores actuales de size, length y materials (todas las filas, también inactivas)
select p.product_code, p.active, p.category, p.size, p.length,
       to_jsonb(p) -> 'sizes'   as sizes_si_existe,
       to_jsonb(p) -> 'lengths' as lengths_si_existe,
       jsonb_typeof(p.materials) as materials_tipo,
       case when jsonb_typeof(p.materials) = 'array' then jsonb_array_length(p.materials) end as materials_n,
       p.material
from public.products p
order by p.product_code;

-- V5b · Largos que NO se pueden convertir a número positivo (debe dar 0 filas antes de A)
select p.product_code, p.length, v.x as valor
from public.products p
cross join lateral regexp_split_to_table(p.length, ',\s+') as v(x)
where p.length is not null and trim(v.x) <> ''
  and (replace(regexp_replace(trim(v.x), '\s*cm$', '', 'i'), ',', '.') !~ '^[0-9]+(\.[0-9]+)?$'
       or replace(regexp_replace(trim(v.x), '\s*cm$', '', 'i'), ',', '.') ~ '^0+(\.0+)?$');

-- V6 · Políticas RLS de products y estado de RLS
select policyname, permissive, roles, cmd, qual as using_expr, with_check
from pg_policies where schemaname = 'public' and tablename = 'products' order by policyname;
select relrowsecurity as rls_activado, relforcerowsecurity as rls_forzado
from pg_class where oid = 'public.products'::regclass;

-- V7 · Privilegios efectivos sobre products (tabla y columnas)
select r as rol, pr as privilegio,
       has_table_privilege(r, 'public.products', pr) as nivel_tabla,
       case when pr in ('SELECT','INSERT','UPDATE','REFERENCES')
            then has_any_column_privilege(r, 'public.products', pr) end as alguna_columna
from unnest(array['anon','authenticated']) r,
     unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE','REFERENCES','TRIGGER']) pr
order by 1, 2;
-- V7b · ACL literal de la tabla (incluye PUBLIC)
select case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end as grantee,
       a.privilege_type, a.is_grantable
from pg_class c, aclexplode(c.relacl) a
where c.oid = 'public.products'::regclass order by 1, 2;
-- V7c · Privilegios concedidos por columna (vacío mientras no se aplique B)
select att.attname as columna,
       case when a.grantee = 0 then 'PUBLIC' else pg_get_userbyid(a.grantee) end as grantee,
       a.privilege_type
from pg_attribute att, aclexplode(att.attacl) a
where att.attrelid = 'public.products'::regclass and att.attnum > 0 and att.attacl is not null
order by 2, 3, 1;

-- V8 · Políticas de Storage
select tablename, policyname, permissive, roles, cmd, qual as using_expr, with_check
from pg_policies where schemaname = 'storage' and tablename in ('objects','buckets') order by 1, 2;

-- V9 · Configuración de buckets (todos) y objetos
select id, name, public, file_size_limit, allowed_mime_types from storage.buckets order by id;
select bucket_id, count(*) as objetos from storage.objects group by bucket_id order by 1;
select name, metadata ->> 'mimetype' as mimetype, (metadata ->> 'size')::bigint as bytes, created_at
from storage.objects where bucket_id = 'products' order by name;

-- V10 · Funciones administrativas y de SKU
select fn,
       to_regprocedure(fn) is not null as existe,
       (select prosecdef from pg_proc where oid = to_regprocedure(fn)) as security_definer,
       (select proconfig from pg_proc where oid = to_regprocedure(fn)) as config,
       (select proacl from pg_proc where oid = to_regprocedure(fn))::text as acl
from unnest(array['public.current_user_is_admin()', 'private.is_admin()', 'public.generate_product_code()']) fn;
select has_function_privilege('authenticated', 'public.current_user_is_admin()', 'execute') as authenticated_puede,
       has_function_privilege('anon', 'public.current_user_is_admin()', 'execute')          as anon_puede;   -- true / false
select count(*) as filas_en_private_admins from private.admins;                                 -- esperado: 1

-- V11 · Triggers, restricciones e índices de products
select tgname, tgenabled, pg_get_triggerdef(oid) from pg_trigger
where tgrelid = 'public.products'::regclass and not tgisinternal order by 1;
select conname, contype, convalidated, pg_get_constraintdef(oid) from pg_constraint
where conrelid = 'public.products'::regclass order by 1;
select indexname, indexdef from pg_indexes where schemaname = 'public' and tablename = 'products' order by 1;

-- V12 · Huella de cada producto sobre las 16 columnas originales.
--       Debe coincidir, fila a fila, con products.row_hashes de la instantánea S0.
--       (Misma expresión que F1.1-respaldo-snapshot.sql.)
select p.product_code, p.id,
       md5(coalesce(jsonb_object_agg(e.key, e.value), '{}'::jsonb)::text) as md5_core
from public.products p
cross join lateral jsonb_each(to_jsonb(p)) e
where e.key = any (array['id','name','price','image','category','material','sixe','length','stock',
                         'created_at','product_code','active','targetGender','description','size','materials'])
group by p.id, p.product_code, p.created_at
order by p.created_at, p.id;

-- V13 · Secuencias en public y private
select schemaname, sequencename, last_value from pg_sequences
where schemaname in ('public','private') order by 1, 2;
