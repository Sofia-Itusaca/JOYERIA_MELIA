-- =============================================================================
-- PROPUESTA F1.2 — ELIMINACIÓN PERMANENTE DE PRODUCTOS (RPC de administrador)
-- NO EJECUTADA. NO EJECUTAR SIN AUTORIZACIÓN EXPRESA.
-- Fuera de supabase/migrations/ a propósito: `supabase db push` no la aplica.
-- =============================================================================
-- Requisitos (la comprobación previa aborta si faltan):
--   · C aplicada (private.product_code_seq): con el generador COUNT(*)+1 cualquier
--     borrado provoca choque de SKU (todas las altas fallan con 23505) o reutiliza
--     el SKU del producto borrado. La función lo vuelve a comprobar en cada llamada.
--   · B-mínima aplicada (F1-products-B-minima: sin products_delete_admin ni DELETE
--     para authenticated): así esta función es la ÚNICA vía de borrado; sin ella un
--     admin podría borrar por REST saltándose todas las comprobaciones. (El mensaje
--     de error dice "propuesta B": se refiere a esta variante mínima.)
--   Orden de aplicación: B-mínima → C → F1.2. No requiere la propuesta A (sizes/lengths).
--   Orden de reversión: F1.2 → C → B-mínima. Las reversiones de C y de B-mínima
--   abortan mientras esta función siga instalada.
--
-- Qué hace public.admin_delete_product(p_product_id, p_confirmation), en UNA transacción:
--   1. Quien llama debe ser administrador (private.is_admin(), misma fuente que
--      current_user_is_admin()). Si no → 42501 NOT_ADMIN.
--   2. p_confirmation debe ser exactamente 'ELIMINAR' → si no, 22023 CONFIRMATION_REQUIRED.
--   3. El generador de SKU debe usar la secuencia (C) → si no, 55000 SKU_GENERATOR_UNSAFE.
--   4. Bloquea la fila (FOR UPDATE: una línea de pedido simultánea espera o falla).
--      Inexistente → P0002 PRODUCT_NOT_FOUND.
--   5. Si hay líneas en pedidos_producto → 23503 PRODUCT_HAS_ORDERS. No borra pedidos.
--   6. DELETE. Si cualquier otra FK lo impide → 23503 PRODUCT_REFERENCED (todo se deshace).
--   7. Devuelve JSON con id, product_code, name y las URL de imagen del bucket que
--      YA NO usa ningún otro producto (activo o inactivo): exclusive_image_urls.
--      Las compartidas van en shared_image_urls. URL externas, blob: y data: se ignoran.
--
-- Storage: la función NO borra archivos (Supabase no permite borrar objetos por SQL;
--   se hace con la API de Storage). El frontend borra exclusive_image_urls DESPUÉS del
--   commit, con las políticas products_bucket_admin_* ya aplicadas. Si ese paso falla,
--   quedan archivos sin uso (se avisa); nunca un producto con imágenes rotas.
--
-- Pedidos históricos: pedidos_producto no guarda nombre ni SKU; por eso se bloquea.
--   Conservar un resumen del producto en la línea de pedido es una propuesta futura (E2.3).
-- =============================================================================

begin;

do $$
begin
  if to_regprocedure('private.is_admin()') is null
     or to_regprocedure('public.current_user_is_admin()') is null then
    raise exception 'ABORTADO: faltan private.is_admin() o public.current_user_is_admin() (E2.1)';
  end if;
  if to_regclass('private.product_code_seq') is null
     or position('product_code_seq' in pg_get_functiondef('public.generate_product_code()'::regprocedure)) = 0 then
    raise exception 'ABORTADO: requiere la propuesta C (SKU con secuencia) aplicada antes';
  end if;
  if exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'products'
             and policyname = 'products_delete_admin')
     or has_table_privilege('authenticated', 'public.products', 'DELETE') then
    raise exception 'ABORTADO: requiere la propuesta B aplicada antes (DELETE directo aún permitido)';
  end if;
  if to_regprocedure('public.admin_delete_product(uuid, text)') is not null then
    raise exception 'ABORTADO: public.admin_delete_product ya existe (¿ya se aplicó?)';
  end if;
end $$;

create function public.admin_delete_product(p_product_id uuid, p_confirmation text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row       public.products%rowtype;
  v_orders    bigint := 0;
  v_urls      text[];
  v_url       text;
  v_exclusive text[] := '{}';
  v_shared    text[] := '{}';
begin
  if not coalesce(private.is_admin(), false) then
    raise exception 'NOT_ADMIN: solo un administrador puede eliminar productos' using errcode = '42501';
  end if;

  if p_confirmation is distinct from 'ELIMINAR' then
    raise exception 'CONFIRMATION_REQUIRED: falta la confirmación ELIMINAR' using errcode = '22023';
  end if;

  if to_regclass('private.product_code_seq') is null
     or position('product_code_seq' in pg_get_functiondef('public.generate_product_code()'::regprocedure)) = 0 then
    raise exception 'SKU_GENERATOR_UNSAFE: el generador de SKU no usa la secuencia; borrar provocaría SKU repetidos'
      using errcode = '55000';
  end if;

  select * into v_row from public.products where id = p_product_id for update;
  if not found then
    raise exception 'PRODUCT_NOT_FOUND: el producto no existe' using errcode = 'P0002';
  end if;

  if to_regclass('public.pedidos_producto') is not null then
    select count(*) into v_orders from public.pedidos_producto where product_id = p_product_id;
  end if;
  if v_orders > 0 then
    raise exception 'PRODUCT_HAS_ORDERS: el producto aparece en % línea(s) de pedido', v_orders
      using errcode = '23503';
  end if;

  -- URL referenciadas por la fila: image + materials[].images[] (solo cadenas)
  select coalesce(array_agg(distinct u), '{}') into v_urls
  from (
    select v_row.image as u
    union all
    select e #>> '{}'
    from jsonb_array_elements(case when jsonb_typeof(v_row.materials) = 'array' then v_row.materials else '[]'::jsonb end) m
    cross join lateral jsonb_array_elements(case when jsonb_typeof(m -> 'images') = 'array' then m -> 'images' else '[]'::jsonb end) e
    where jsonb_typeof(e) = 'string'
  ) x
  where u is not null and u <> '';

  begin
    delete from public.products where id = p_product_id;
  exception when foreign_key_violation then
    raise exception 'PRODUCT_REFERENCED: otra tabla depende de este producto' using errcode = '23503';
  end;

  foreach v_url in array v_urls loop
    continue when v_url like 'blob:%' or v_url like 'data:%'
               or position('/storage/v1/object/public/products/' in v_url) = 0;
    if exists (
      select 1 from public.products p
      where p.image = v_url
         or (jsonb_typeof(p.materials) = 'array' and exists (
               select 1 from jsonb_array_elements(p.materials) m
               where jsonb_typeof(m -> 'images') = 'array' and (m -> 'images') ? v_url))
    ) then
      v_shared := v_shared || v_url;
    else
      v_exclusive := v_exclusive || v_url;
    end if;
  end loop;

  return jsonb_build_object(
    'id', v_row.id,
    'product_code', v_row.product_code,
    'name', v_row.name,
    'exclusive_image_urls', to_jsonb(v_exclusive),
    'shared_image_urls', to_jsonb(v_shared));
end;
$$;

revoke all on function public.admin_delete_product(uuid, text) from public, anon, authenticated;
grant execute on function public.admin_delete_product(uuid, text) to authenticated;

commit;

notify pgrst, 'reload schema';

-- Posterior (solo lectura): instantánea y `comparar` con la previa → cambia solo
--   `funciones` (+admin_delete_product, security_definer, acl con authenticated y sin anon).
-- Pruebas: producto de prueba inactivo creado para ello; nunca un original.

-- ---------------------------------------------------------------------------
-- Reversión: archivo ejecutable aparte (probado en réplica local F1.2):
--   supabase/propuestas/F1.2-eliminar-producto.REVERSION.PROPUESTA-NO-EJECUTADA.sql
-- ---------------------------------------------------------------------------
