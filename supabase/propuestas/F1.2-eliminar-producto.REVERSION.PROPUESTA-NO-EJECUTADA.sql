-- =============================================================================
-- REVERSIÓN de F1.2-eliminar-producto.PROPUESTA-NO-EJECUTADA.sql
-- NO EJECUTADA. Quita la función: la eliminación permanente deja de estar
--   disponible (el frontend mostrará "no habilitada en el servidor").
-- Los productos ya eliminados NO se recuperan con esto: restaurarlos exige la
--   instantánea previa (products.rows) y las imágenes respaldadas.
-- Comprobación: instantánea nueva y `comparar` con la previa a F1.2 → funciones idénticas.
-- =============================================================================
begin;

drop function if exists public.admin_delete_product(uuid, text);

do $$
begin
  if to_regprocedure('public.admin_delete_product(uuid, text)') is not null then
    raise exception 'ABORTADO: public.admin_delete_product sigue existiendo';
  end if;
end $$;

commit;

notify pgrst, 'reload schema';
