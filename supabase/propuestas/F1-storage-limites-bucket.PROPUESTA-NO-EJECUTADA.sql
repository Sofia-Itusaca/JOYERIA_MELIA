-- =============================================================================
-- PROPUESTA F1 (OPCIONAL) — LÍMITES DEL BUCKET `products`   (revisión F1.1)
-- NO EJECUTADA. NO EJECUTAR SIN AUTORIZACIÓN EXPRESA.
-- =============================================================================
-- Refuerza en el SERVIDOR lo que el frontend ya valida: solo JPG/PNG/WebP y
-- máximo 5 MB por archivo. NO cambia `public` (el bucket sigue siendo público).
--
-- VÍA RECOMENDADA (revisión F1.1): Dashboard → Storage → bucket `products` →
--   "Edit bucket" → "Restrict file upload size" = 5 MB y
--   "Allowed MIME types" = image/jpeg, image/png, image/webp.
--   Es la vía documentada para configurar buckets; no depende de que el rol del
--   SQL Editor pueda escribir en storage.buckets (mismo riesgo P8 que E1b).
--   El SQL de abajo es equivalente y solo para quien prefiera hacerlo así.
--
-- Efecto sobre objetos existentes: ninguno; los límites se aplican a subidas
-- nuevas. Antes de aplicar, comprobar en S0 (storage.products_objects) que no se
-- vaya a necesitar re-subir algún objeto de otro tipo (p. ej. image/avif).
-- =============================================================================

begin;
do $$
begin
  if not exists (select 1 from storage.buckets where id = 'products' and public) then
    raise exception 'ABORTADO: el bucket products no existe o no es público';
  end if;
  -- Valores esperados según S0. Si S0 mostró otros, actualizar esta comprobación
  -- y la reversión ANTES de ejecutar.
  if exists (select 1 from storage.buckets where id = 'products'
             and (file_size_limit is not null or allowed_mime_types is not null)) then
    raise exception 'ABORTADO: el bucket ya tiene límites; revisar S0 antes de sobrescribirlos';
  end if;
end $$;

update storage.buckets
   set file_size_limit    = 5242880,                                  -- 5 MB
       allowed_mime_types = array['image/jpeg','image/png','image/webp']
 where id = 'products';
commit;

-- Posterior (solo lectura): F1.1-verificaciones.sql → V9.
--   Esperado: 5242880 · {image/jpeg,image/png,image/webp} · public = true
--   Instantánea y comparar con la anterior: solo cambia storage.buckets[products].
--

-- ---------------------------------------------------------------------------
-- Reversión: archivo ejecutable aparte (probado en réplica local F1.1):
--   supabase/propuestas/F1-storage-limites-bucket.REVERSION.PROPUESTA-NO-EJECUTADA.sql
-- ---------------------------------------------------------------------------
