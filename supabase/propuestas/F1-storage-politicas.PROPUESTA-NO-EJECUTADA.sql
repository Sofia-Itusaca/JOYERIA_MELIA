-- =============================================================================
-- PROPUESTA F1 — POLÍTICAS DE STORAGE DEL BUCKET `products`   (revisión F1.1)
-- NO EJECUTADA. NO EJECUTAR SIN AUTORIZACIÓN EXPRESA.
-- Sustituye a F0-storage-politicas-admin (mismos nombres de política: no ejecutar ambas).
-- Fuera de supabase/migrations/ a propósito: `supabase db push` no la aplica.
-- Etapa 3 de F1.1-PLAN-APLICACION.md. Requiere la instantánea S0 tomada antes.
-- =============================================================================
--
-- Objetivo
--   · Lectura pública de las imágenes del catálogo: SIN CAMBIOS. El bucket es
--     público y las URL /storage/v1/object/public/products/... no pasan por RLS.
--     No se crea ninguna política para `anon`: una política SELECT para anon
--     permitiría además LISTAR el bucket, que la tienda no necesita.
--   · Subir, reemplazar, mover y borrar: SOLO administradores, comprobado en el
--     servidor con public.current_user_is_admin() (private.admins, E2.1).
--   · Ningún otro bucket se ve afectado: TODAS las expresiones exigen
--     bucket_id = 'products'. Las políticas son PERMISSIVE: solo pueden ampliar
--     permisos dentro de ese bucket; nunca restringen ni amplían otros buckets.
--
-- Qué necesita cada operación de Storage
--   upload (upsert:false) → INSERT · upsert → SELECT+INSERT+UPDATE
--   remove → SELECT+DELETE · move/copy → SELECT+UPDATE / SELECT+INSERT · list → SELECT
--   El frontend F1 usa upload sin upsert y remove.
--
-- Nombres: el frontend F1 genera `<uuid v4 en minúsculas>.jpg|png|webp` en la raíz.
--   INSERT y el estado final de UPDATE exigen ese patrón: el servidor rechaza
--   rutas, subcarpetas, espacios o extensiones no permitidas aunque se salte la
--   interfaz. Los objetos antiguos (`<timestamp>-<nombre>.jpg`) siguen legibles y
--   el administrador puede borrarlos (DELETE no exige el patrón).
--
-- Revisión F1.1 (cambios respecto a la versión F1):
--   · Bloque de comprobación previa que ABORTA si el estado no es el esperado.
--   · UPDATE también exige el patrón de nombre en el estado final (evita que un
--     "move" del administrador deje nombres fuera de la convención).
-- =============================================================================

begin;

-- ---------------------------------------------------------------------------
-- 1. COMPROBACIÓN PREVIA (aborta toda la transacción si algo no cuadra)
-- ---------------------------------------------------------------------------
do $$
declare
  fn regprocedure := to_regprocedure('public.current_user_is_admin()');
begin
  if not exists (select 1 from storage.buckets where id = 'products') then
    raise exception 'ABORTADO: no existe el bucket products';
  end if;
  if not (select public from storage.buckets where id = 'products') then
    raise exception 'ABORTADO: el bucket products no es público (se esperaba public = true)';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
             and policyname like 'products_bucket_admin_%') then
    raise exception 'ABORTADO: ya existen políticas products_bucket_admin_* (¿ya se aplicó?)';
  end if;
  if fn is null then
    raise exception 'ABORTADO: no existe public.current_user_is_admin()';
  end if;
  if not (select prosecdef from pg_proc where oid = fn) then
    raise exception 'ABORTADO: public.current_user_is_admin() no es SECURITY DEFINER';
  end if;
  if not has_function_privilege('authenticated', fn, 'execute') then
    raise exception 'ABORTADO: authenticated no puede ejecutar current_user_is_admin()';
  end if;
  if has_function_privilege('anon', fn, 'execute') then
    raise exception 'ABORTADO: anon puede ejecutar current_user_is_admin() (no esperado tras E2.1)';
  end if;
  if not (select relrowsecurity from pg_class where oid = 'storage.objects'::regclass) then
    raise exception 'ABORTADO: RLS no está activado en storage.objects';
  end if;
end $$;

-- ---------------------------------------------------------------------------
-- 2. CAMBIO
-- ---------------------------------------------------------------------------
-- (select …) hace que la función se evalúe una vez por consulta y no por fila.

create policy "products_bucket_admin_select"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'products' and (select public.current_user_is_admin()));

create policy "products_bucket_admin_insert"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'products'
    and (select public.current_user_is_admin())
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
  );

create policy "products_bucket_admin_update"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'products' and (select public.current_user_is_admin()))
  with check (
    bucket_id = 'products'
    and (select public.current_user_is_admin())
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp)$'
  );

create policy "products_bucket_admin_delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'products' and (select public.current_user_is_admin()));

commit;
-- Si falla por permisos (riesgo P8 ya visto en E1b: el rol del SQL Editor podría no
-- poder crear políticas en storage.objects), la transacción se revierte entera.
-- Alternativa: Dashboard → Storage → Policies → bucket products → "New policy" →
-- "For full customization", con exactamente las mismas expresiones.

-- ---------------------------------------------------------------------------
-- 3. VERIFICACIÓN POSTERIOR (solo lectura)
-- ---------------------------------------------------------------------------
--   F1.1-verificaciones.sql → V8 y V9. Esperado en V8: 4 filas
--   products_bucket_admin_{delete,insert,select,update}, roles {authenticated},
--   todas con bucket_id = 'products'. V9: products sigue con public = true.
--   Instantánea S1 y comparar con S0 (snapshot.mjs comparar): la ÚNICA diferencia
--   debe estar en storage.policies (+4). products.* y functions sin cambios.
--
-- Pruebas funcionales: etapa 4 del plan (subida, lectura, reemplazo y borrado).

-- ---------------------------------------------------------------------------
-- Reversión: archivo ejecutable aparte (probado en réplica local F1.1):
--   supabase/propuestas/F1-storage-politicas.REVERSION.PROPUESTA-NO-EJECUTADA.sql
-- ---------------------------------------------------------------------------
