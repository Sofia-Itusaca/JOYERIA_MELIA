-- =============================================================================
-- REVERSIÓN de F1-storage-limites-bucket.PROPUESTA-NO-EJECUTADA.sql
-- NO EJECUTADA. Vuelve a los valores de S0 (la propuesta exige que fueran NULL).
-- Alternativa equivalente: Dashboard → Storage → bucket products → Edit bucket →
--   desactivar "Restrict file size" y "Restrict MIME types".
-- Comprobación: instantánea nueva y `comparar` con la previa → storage.buckets idéntico.
-- =============================================================================
begin;

update storage.buckets
   set file_size_limit = null,
       allowed_mime_types = null
 where id = 'products';

do $$
begin
  if not exists (select 1 from storage.buckets where id = 'products' and public
                 and file_size_limit is null and allowed_mime_types is null) then
    raise exception 'ABORTADO: el bucket products no quedó en el estado esperado';
  end if;
end $$;

commit;
