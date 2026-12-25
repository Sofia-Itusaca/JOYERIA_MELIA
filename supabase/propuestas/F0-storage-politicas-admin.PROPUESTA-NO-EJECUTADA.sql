-- ⚠ SUSTITUIDA por F1-storage-politicas.PROPUESTA-NO-EJECUTADA.sql. NO EJECUTAR ESTE ARCHIVO.
-- Se conserva solo como historial (usa los mismos nombres de política).
-- =============================================================================
-- PROPUESTA — NO EJECUTADA. NO EJECUTAR SIN AUTORIZACIÓN EXPRESA.
-- =============================================================================
-- Proyecto: Joyas Meliá · Fase F0 (integración de autenticación del administrador)
-- Estado:   borrador para revisión. Deliberadamente FUERA de supabase/migrations/
--           para que `supabase db push` nunca lo aplique por accidente.
--
-- Problema que resuelve
--   Desde E1b no queda ninguna política sobre storage.objects. Por eso la subida
--   de imágenes desde "Crear producto" falla incluso con una sesión de
--   administrador válida (Storage exige INSERT para upload, SELECT+DELETE para
--   remove y SELECT+INSERT+UPDATE para upsert).
--   La lectura pública de imágenes NO depende de esto: el bucket `products` es
--   público y las URL /object/public/... no pasan por RLS.
--
-- Qué hace
--   Crea 4 políticas sobre storage.objects, limitadas al bucket `products` y a
--   sesiones autenticadas cuyo usuario figure en private.admins, comprobado con
--   public.current_user_is_admin() (SECURITY DEFINER; EXECUTE solo para
--   authenticated, según E2.1). anon no obtiene ningún permiso nuevo.
--
-- Comprobaciones previas (solo lectura) — ejecutar ANTES y revisar:
--   select policyname, cmd, roles from pg_policies
--    where schemaname = 'storage' and tablename = 'objects';      -- esperado: 0 filas
--   select id, public from storage.buckets where id = 'products'; -- esperado: public = true
--   select has_function_privilege('authenticated',
--          'public.current_user_is_admin()', 'execute');          -- esperado: true
--
-- Riesgo conocido
--   Igual que en E1b (P8): no está verificado que el rol del SQL Editor pueda
--   crear políticas en storage.objects. Si falla por permisos, la transacción se
--   revierte completa; en ese caso crearlas desde Dashboard → Storage → Policies.
-- =============================================================================

begin;

create policy "products_bucket_admin_select"
  on storage.objects for select
  to authenticated
  using (bucket_id = 'products' and (select public.current_user_is_admin()));

create policy "products_bucket_admin_insert"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'products' and (select public.current_user_is_admin()));

create policy "products_bucket_admin_update"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'products' and (select public.current_user_is_admin()))
  with check (bucket_id = 'products' and (select public.current_user_is_admin()));

create policy "products_bucket_admin_delete"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'products' and (select public.current_user_is_admin()));

commit;

-- Verificación posterior (solo lectura):
--   select policyname, cmd, roles from pg_policies
--    where schemaname = 'storage' and tablename = 'objects' order by policyname;
--   -- esperado: las 4 políticas products_bucket_admin_*, todas para {authenticated}
--
-- Prueba funcional (manual, desde la app local con sesión de administrador):
--   Admin → Crear producto → subir una imagen → debe aparecer sin el aviso
--   "No se pudo subir la imagen …". Con una sesión no administradora o sin
--   sesión, la subida debe seguir fallando.
--
-- Reversión:
--   begin;
--   drop policy if exists "products_bucket_admin_select" on storage.objects;
--   drop policy if exists "products_bucket_admin_insert" on storage.objects;
--   drop policy if exists "products_bucket_admin_update" on storage.objects;
--   drop policy if exists "products_bucket_admin_delete" on storage.objects;
--   commit;
