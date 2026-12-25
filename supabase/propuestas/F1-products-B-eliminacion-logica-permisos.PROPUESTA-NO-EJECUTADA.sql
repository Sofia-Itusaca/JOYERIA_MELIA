-- =============================================================================
-- PROPUESTA F1-B — ELIMINACIÓN LÓGICA, ESCRITURA POR COLUMNAS E INTEGRIDAD (revisión F1.1)
-- NO EJECUTADA. NO EJECUTAR SIN AUTORIZACIÓN EXPRESA.
-- Etapa 5 de F1.1-PLAN-APLICACION.md, DESPUÉS de A (usa las columnas sizes/lengths).
-- =============================================================================
-- Qué hace
--   1. Retira el borrado físico (D-4 / R-5): DROP de products_delete_admin y
--      REVOKE DELETE. Nadie con anon/authenticated puede borrar productos.
--   2. Escritura por columnas: authenticated solo puede escribir las columnas que
--      usa el panel. NO puede fijar id, created_at, product_code (SKU) ni sixe.
--      Lista cotejada con src/lib/products.ts → writableColumns().
--   3. Defensa adicional: retira TRUNCATE, REFERENCES y TRIGGER de anon y
--      authenticated, e INSERT/UPDATE/DELETE de anon (si no los tenían, no pasa nada).
--      SELECT NO se toca: el catálogo público y el panel siguen leyendo igual.
--   4. CHECK de stock >= 0 y precio >= 0 con máx. 2 decimales, primero NOT VALID
--      (no revisan filas existentes) y se validan en un paso aparte.
--
-- Lo que NO cambia: las políticas products_select_public_active,
--   products_select_admin, products_insert_admin y products_update_admin (E2.2),
--   que siguen exigiendo current_user_is_admin() para escribir.
--
-- Comprobado que el frontend F1 sigue funcionando con estos permisos:
--   · INSERT/UPDATE solo envían columnas de la lista (tests "solo columnas existentes").
--   · .select('*') tras escribir necesita SELECT de tabla, que se mantiene.
--   · El trigger de SKU puede asignar product_code aunque el cliente no tenga
--     permiso sobre esa columna (los privilegios se comprueban sobre las columnas
--     de la sentencia, no sobre lo que cambia un trigger BEFORE).
--
-- Si NO se aprueba A: quitar `sizes, lengths` de ambos GRANT y eliminar la
--   comprobación correspondiente del bloque DO.
-- =============================================================================

begin;

do $$
begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public'
                 and table_name = 'products' and column_name = 'sizes')
     or not exists (select 1 from information_schema.columns where table_schema = 'public'
                 and table_name = 'products' and column_name = 'lengths') then
    raise exception 'ABORTADO: B requiere A (faltan sizes/lengths). Aplicar A o usar la variante sin A';
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'products'
                 and policyname = 'products_delete_admin') then
    raise exception 'ABORTADO: no existe products_delete_admin (estado distinto del esperado)';
  end if;
  if exists (select 1 from public.products where stock < 0) then
    raise exception 'ABORTADO: hay stock negativo (ver V4)';
  end if;
  if exists (select 1 from public.products where price < 0 or scale(price) > 2) then
    raise exception 'ABORTADO: hay precios negativos o con más de 2 decimales (ver V4)';
  end if;
  if exists (select 1 from pg_constraint where conrelid = 'public.products'::regclass
             and conname in ('products_stock_nonneg_chk', 'products_price_chk')) then
    raise exception 'ABORTADO: los CHECK ya existen (¿ya se aplicó B?)';
  end if;
end $$;

-- 1. Sin borrado físico
drop policy products_delete_admin on public.products;
revoke delete on public.products from authenticated, anon;

-- 2. Escritura por columnas
revoke insert, update on public.products from authenticated, anon;
grant insert (name, description, price, image, category, material, materials,
              size, length, sizes, lengths, stock, active, "targetGender")
  on public.products to authenticated;
grant update (name, description, price, image, category, material, materials,
              size, length, sizes, lengths, stock, active, "targetGender")
  on public.products to authenticated;

-- 3. Defensa adicional (no afecta a SELECT)
revoke truncate, references, trigger on public.products from authenticated, anon;

-- 4. Integridad (R-8, R-12). NOT VALID: no se revisan filas existentes aquí.
alter table public.products
  add constraint products_stock_nonneg_chk check (stock >= 0) not valid,
  add constraint products_price_chk check (price >= 0 and scale(price) <= 2) not valid;

commit;

-- 4b. Validación (paso aparte, tras revisar V4 = 0/0; no modifica filas):
--   alter table public.products validate constraint products_stock_nonneg_chk;
--   alter table public.products validate constraint products_price_chk;
--
-- Notas sobre los CHECK
--   · NULL pasa ambos CHECK: un stock nulo sigue permitido (R-9 está [PENDIENTE]).
--   · price >= 0 en el servidor; el formulario exige además > 0 (regla de interfaz
--     que ya existía). No se contradicen.
--   · Los 13 productos actuales cumplen (lectura pública 22-12-2026: 0 negativos, 0 con
--     más de 2 decimales). V4 lo confirma sobre TODAS las filas antes de aplicar.

-- ---------------------------------------------------------------------------
-- Verificación posterior (solo lectura): V6, V7, V7b, V7c, V11
-- ---------------------------------------------------------------------------
--   V6: sin products_delete_admin; siguen las otras 4 políticas.
--   V7: authenticated → DELETE false, TRUNCATE false, INSERT/UPDATE nivel_tabla false
--       y alguna_columna true, SELECT true. anon → solo SELECT true.
--   V7c: 14 columnas × INSERT/UPDATE para authenticated.
--   V11: products_stock_nonneg_chk y products_price_chk (convalidated false hasta 4b).
--   V12: huellas idénticas a S0.

-- ---------------------------------------------------------------------------
-- Reversión: archivo ejecutable aparte (probado en réplica local F1.1):
--   supabase/propuestas/F1-products-B-eliminacion-logica-permisos.REVERSION.PROPUESTA-NO-EJECUTADA.sql
-- ---------------------------------------------------------------------------
