-- =============================================================================
-- PROPUESTA F1-B-MÍNIMA — BLOQUEO DEL BORRADO DIRECTO DE PRODUCTOS
-- NO EJECUTADA. NO EJECUTAR SIN AUTORIZACIÓN EXPRESA.
-- Sustituye a F1-products-B-eliminacion-logica-permisos (que exige la propuesta A
-- de columnas sizes/lengths y abortaría en producción).
-- =============================================================================
-- Qué hace (solo esto)
--   1. DROP POLICY products_delete_admin.
--   2. REVOKE DELETE, TRUNCATE ON public.products FROM authenticated, anon.
--
-- Qué NO hace
--   · No toca SELECT, INSERT ni UPDATE (ni de tabla ni por columna).
--   · No toca las otras 4 políticas (select_public_active, select_admin,
--     insert_admin, update_admin).
--   · No añade columnas, CHECK, índices ni triggers; no modifica filas.
--   · No toca otras tablas, Storage, pedidos, funciones ni secuencias.
--   · No afecta a service_role ni a postgres (roles de servidor).
--
-- Compatible con el esquema actual de producción (16 columnas, sin sizes/lengths):
--   no menciona ninguna columna.
--
-- Por qué basta con authenticated y anon: en la instantánea S1 todos los
--   permisos de products los concedió postgres (propietario), y PUBLIC no tiene
--   ninguno. La comprobación previa lo exige; si PUBLIC tuviera DELETE o TRUNCATE,
--   este REVOKE no bastaría y se aborta.
--
-- Después de aplicarla
--   · DELETE por PostgREST (anon o authenticated, admin incluido) → 42501.
--   · F1.2 (admin_delete_product, SECURITY DEFINER, propietario postgres) podrá
--     borrar, porque se ejecuta con los privilegios de postgres.
--   · La comprobación previa de F1.2 acepta este estado (sin products_delete_admin
--     y sin DELETE para authenticated).
--
-- La transacción se comprueba a sí misma: si al final SELECT/INSERT/UPDATE de
--   anon o authenticated difieren de los de antes, o si queda DELETE/TRUNCATE,
--   o si cambió otra política, aborta y no se aplica nada.
-- =============================================================================

begin;

-- 0. Comprobación previa
do $$
begin
  if to_regclass('public.products') is null then
    raise exception 'ABORTADO: no existe public.products';
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'products'
                 and policyname = 'products_delete_admin') then
    raise exception 'ABORTADO: no existe products_delete_admin (¿B ya aplicada o estado distinto del esperado?)';
  end if;
  if exists (select 1 from pg_class c, aclexplode(c.relacl) a
             where c.oid = 'public.products'::regclass and a.grantee = 0
               and a.privilege_type in ('DELETE', 'TRUNCATE')) then
    raise exception 'ABORTADO: PUBLIC tiene DELETE o TRUNCATE sobre products; revocar a anon/authenticated no bastaría';
  end if;
  if exists (select 1 from pg_class c, aclexplode(c.relacl) a
             where c.oid = 'public.products'::regclass
               and a.grantee in (select oid from pg_roles where rolname in ('anon', 'authenticated'))
               and a.privilege_type in ('DELETE', 'TRUNCATE')
               and a.grantor <> c.relowner) then
    raise exception 'ABORTADO: hay DELETE/TRUNCATE concedidos por un rol distinto del propietario; este REVOKE no los quitaría';
  end if;
end $$;

-- Estado previo para la autocomprobación (tabla temporal, se borra al confirmar)
create temp table _bmin_pre on commit drop as
select r.rol, p.priv,
       has_table_privilege(r.rol, 'public.products', p.priv) as tabla,
       has_any_column_privilege(r.rol, 'public.products', p.priv) as columna
from (values ('anon'), ('authenticated')) r(rol)
cross join (values ('SELECT'), ('INSERT'), ('UPDATE')) p(priv);

create temp table _bmin_pol on commit drop as
select policyname, cmd, roles::text as roles, qual, with_check
from pg_policies
where schemaname = 'public' and tablename = 'products' and policyname <> 'products_delete_admin';

-- 1. Sin borrado directo
drop policy products_delete_admin on public.products;
revoke delete, truncate on public.products from authenticated, anon;

-- 2. Autocomprobación
do $$
begin
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'products'
             and policyname = 'products_delete_admin') then
    raise exception 'ABORTADO: products_delete_admin sigue existiendo';
  end if;
  if has_table_privilege('authenticated', 'public.products', 'DELETE')
     or has_table_privilege('anon', 'public.products', 'DELETE')
     or has_table_privilege('authenticated', 'public.products', 'TRUNCATE')
     or has_table_privilege('anon', 'public.products', 'TRUNCATE') then
    raise exception 'ABORTADO: anon o authenticated conservan DELETE o TRUNCATE';
  end if;
  if exists (
    select 1 from _bmin_pre b
    where b.tabla   is distinct from has_table_privilege(b.rol, 'public.products', b.priv)
       or b.columna is distinct from has_any_column_privilege(b.rol, 'public.products', b.priv)) then
    raise exception 'ABORTADO: cambiaron SELECT/INSERT/UPDATE de anon o authenticated';
  end if;
  if exists (
    (select policyname, cmd, roles::text, qual, with_check from pg_policies
      where schemaname = 'public' and tablename = 'products'
     except select * from _bmin_pol)
    union all
    (select * from _bmin_pol
     except select policyname, cmd, roles::text, qual, with_check from pg_policies
      where schemaname = 'public' and tablename = 'products')) then
    raise exception 'ABORTADO: cambió alguna otra política de products';
  end if;
end $$;

commit;

-- ---------------------------------------------------------------------------
-- Verificación posterior (solo lectura): W1 y W8 de la auditoría, o V6/V7 de
-- F1.1-verificaciones.sql.
--   · Políticas de products: quedan 4 (sin products_delete_admin).
--   · authenticated: DELETE false, TRUNCATE false; SELECT, INSERT, UPDATE true.
--   · anon: solo SELECT true.
--   · `comparar <antes> <después>`: solo cambian [products: políticas] (−1) y
--     [products: ACL/privilegios efectivos] (DELETE de authenticated). Filas,
--     columnas, Storage, funciones y secuencias idénticas.
--
-- Reversión: archivo ejecutable aparte (probado en réplica local):
--   supabase/propuestas/F1-products-B-minima.REVERSION.PROPUESTA-NO-EJECUTADA.sql
-- Si F1.2 está aplicada, revertir ANTES F1.2 (su reversión), y después esta.
-- ---------------------------------------------------------------------------
