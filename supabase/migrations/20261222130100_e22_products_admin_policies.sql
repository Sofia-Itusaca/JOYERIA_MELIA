-- ============================================================================
-- E2.2 · Políticas CRUD administrativas de productos
-- Proyecto: Joyas Meliá
-- Estado: YA APLICADA Y VALIDADA EN PRODUCCIÓN (2026-12-22)
--
-- IMPORTANTE:
-- Este archivo reconstruye el registro de SQL ejecutado manualmente.
-- NO volver a ejecutar en producción.
--
-- Se conserva la política pública products_select_public_active.
-- Se conserva el trigger product_code_trigger.
-- ============================================================================

BEGIN;

GRANT SELECT, INSERT, UPDATE, DELETE
ON TABLE public.products
TO authenticated;

CREATE POLICY products_select_admin
ON public.products
FOR SELECT
TO authenticated
USING (public.current_user_is_admin());

CREATE POLICY products_insert_admin
ON public.products
FOR INSERT
TO authenticated
WITH CHECK (public.current_user_is_admin());

CREATE POLICY products_update_admin
ON public.products
FOR UPDATE
TO authenticated
USING (public.current_user_is_admin())
WITH CHECK (public.current_user_is_admin());

CREATE POLICY products_delete_admin
ON public.products
FOR DELETE
TO authenticated
USING (public.current_user_is_admin());

COMMIT;

-- Validación histórica:
-- RLS de public.products habilitado.
-- Políticas existentes:
--   products_select_public_active
--   products_select_admin
--   products_insert_admin
--   products_update_admin
--   products_delete_admin
-- El trigger products.product_code_trigger se conserva.
-- Los visitantes y clientes no administradores solo consultan
-- productos activos mediante la política pública.
