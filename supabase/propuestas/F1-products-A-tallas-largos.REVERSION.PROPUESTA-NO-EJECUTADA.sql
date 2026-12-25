-- =============================================================================
-- REVERSIÓN de F1-products-A-tallas-largos.PROPUESTA-NO-EJECUTADA.sql
-- NO EJECUTADA. Elimina las columnas sizes/lengths y su CHECK.
-- No se pierden datos de origen: A nunca modificó size ni length, y el frontend
--   F1 escribe siempre también size/length en texto.
-- Orden: si B está aplicada, revertir B ANTES (este archivo aborta si detecta B).
-- Después: Dashboard → API (o `notify pgrst, 'reload schema';`) para que la API
--   deje de anunciar las columnas; el frontend detecta su ausencia y usa el modo texto.
-- Comprobación: instantánea nueva y `comparar` con la previa a A → columnas,
--   restricciones y md5_core iguales.
-- =============================================================================
begin;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'products'
                 and policyname = 'products_delete_admin')
     or exists (select 1 from pg_constraint where conrelid = 'public.products'::regclass
                and conname in ('products_stock_nonneg_chk', 'products_price_chk')) then
    raise exception 'ABORTADO: B parece aplicada; revertir B antes que A';
  end if;
end $$;

alter table public.products drop constraint if exists products_lengths_positive_chk;
alter table public.products drop column if exists sizes, drop column if exists lengths;

commit;

notify pgrst, 'reload schema';
