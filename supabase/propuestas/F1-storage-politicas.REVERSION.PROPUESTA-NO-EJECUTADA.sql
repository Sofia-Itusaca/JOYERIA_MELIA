-- =============================================================================
-- REVERSIÓN de F1-storage-politicas.PROPUESTA-NO-EJECUTADA.sql
-- NO EJECUTADA. Ejecutar solo si se aplicó la propuesta y hay que deshacerla.
-- Resultado: storage.objects vuelve a no tener políticas (estado S0, tras E1b).
-- Efecto: el administrador deja de poder subir/borrar imágenes desde la app.
--   La lectura pública de las imágenes del catálogo NO se ve afectada.
-- Los objetos subidos mientras estuvo aplicada NO se borran: si se quiere volver
--   exactamente a S0, borrarlos ANTES desde la app o Dashboard → Storage
--   (y solo si ningún producto los usa).
-- Comprobación: instantánea nueva y `comparar` con S0 → storage.policies idéntico.
-- =============================================================================
begin;

drop policy if exists "products_bucket_admin_select" on storage.objects;
drop policy if exists "products_bucket_admin_insert" on storage.objects;
drop policy if exists "products_bucket_admin_update" on storage.objects;
drop policy if exists "products_bucket_admin_delete" on storage.objects;

do $$
begin
  if exists (select 1 from pg_policies where schemaname = 'storage' and tablename = 'objects'
             and policyname like 'products_bucket_admin_%') then
    raise exception 'ABORTADO: siguen existiendo políticas products_bucket_admin_*';
  end if;
end $$;

commit;
