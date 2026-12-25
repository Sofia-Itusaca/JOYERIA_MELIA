-- =============================================================================
-- REVERSIÓN de F1-products-B-eliminacion-logica-permisos.PROPUESTA-NO-EJECUTADA.sql
-- NO EJECUTADA. Dos pasos, en este orden:
--
-- Paso 1 — privilegios EXACTOS de la instantánea tomada justo antes de B:
--     node supabase/herramientas/snapshot.mjs sql-privilegios <instantanea-previa-a-B>
--   Imprime una transacción (begin … commit) con REVOKE ALL + los GRANT de tabla y
--   de columna que tenían anon y authenticated. Revisarla y ejecutarla.
--   No se escriben aquí a mano: el estado real de producción solo se conoce por la
--   instantánea.
--
-- Paso 2 — este archivo: quita los CHECK y recrea products_delete_admin con la
--   definición literal de E2.2 (supabase/migrations/20261222130100_e22_products_admin_policies.sql).
--
-- Entre el paso 1 y el 2 no hay riesgo: DELETE vuelve a estar concedido, pero sin
--   política de DELETE la RLS no deja borrar ninguna fila.
-- Comprobación: instantánea nueva y `comparar` con la previa a B →
--   products_security idéntico (políticas, ACL, privilegios efectivos, restricciones).
-- =============================================================================
begin;

do $$
begin
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'products'
             and policyname = 'products_delete_admin') then
    raise exception 'ABORTADO: products_delete_admin ya existe (¿B no aplicada o ya revertida?)';
  end if;
end $$;

alter table public.products
  drop constraint if exists products_stock_nonneg_chk,
  drop constraint if exists products_price_chk;

CREATE POLICY products_delete_admin
ON public.products
FOR DELETE
TO authenticated
USING (public.current_user_is_admin());

commit;
