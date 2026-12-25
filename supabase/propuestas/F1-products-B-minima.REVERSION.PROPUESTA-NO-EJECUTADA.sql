-- =============================================================================
-- REVERSIÓN de F1-products-B-minima.PROPUESTA-NO-EJECUTADA.sql
-- NO EJECUTADA. NO EJECUTAR SIN AUTORIZACIÓN EXPRESA.
-- =============================================================================
-- Restaura exactamente el estado de S1 en lo que B-mínima cambió:
--   · GRANT DELETE ON public.products TO authenticated (concedido por postgres,
--     igual que en S1).
--   · Recrea products_delete_admin con la definición literal de E2.2
--     (supabase/migrations/20261222130100_e22_products_admin_policies.sql).
-- No concede TRUNCATE (en S1 ni anon ni authenticated lo tenían) ni DELETE a anon
-- (en S1 anon solo tenía SELECT).
--
-- ATENCIÓN: vuelve a permitir el DELETE directo por PostgREST al administrador,
-- sin comprobaciones de pedidos, SKU ni imágenes (el estado actual de S1).
--
-- Orden: si F1.2 (admin_delete_product) está aplicada, revertirla ANTES; esta
-- reversión aborta si la función existe.
-- Comprobación: instantánea nueva y `comparar` con la previa a B-mínima →
--   products_security idéntico.
-- =============================================================================

begin;

do $$
begin
  if to_regprocedure('public.admin_delete_product(uuid, text)') is not null then
    raise exception 'ABORTADO: F1.2 (admin_delete_product) sigue aplicada; revertir F1.2 primero';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'products'
             and policyname = 'products_delete_admin') then
    raise exception 'ABORTADO: products_delete_admin ya existe (¿B-mínima no aplicada o ya revertida?)';
  end if;
  if has_table_privilege('authenticated', 'public.products', 'DELETE') then
    raise exception 'ABORTADO: authenticated ya tiene DELETE (estado distinto del esperado)';
  end if;
end $$;

grant delete on public.products to authenticated;

CREATE POLICY products_delete_admin
ON public.products
FOR DELETE
TO authenticated
USING (public.current_user_is_admin());

commit;
