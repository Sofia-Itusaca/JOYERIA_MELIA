-- ════════════════════════════════════════════════════════════════════════════
-- E1a · Contención de las tablas de public
-- Joyas Meliá · Rama fase-2-auth · Preparada el 2026-12-22
--
-- ESTADO: PREPARADA, NO EJECUTADA. Validada contra D1–D4 y P5–P7 (2026-12-22).
--   No ejecutar hasta que:
--     1. Exista autorización explícita para ejecutar E1 en producción.
--     2. Se haya registrado la línea base T1/T7 (E1-PLAN.md, paso C2).
--
-- Requiere PostgreSQL 17 o superior: usa el privilegio MAINTAIN, que aparece
-- como "m" en la ACL observada en P5 (arwdDxtm).
--
-- Qué hace:
--   · products: sustituye las políticas `true` por una sola de lectura de
--     productos activos para anon y authenticated, y revoca toda escritura.
--   · users, pedidos, pedidos_producto, direcciones: elimina sus políticas y
--     revoca todos los privilegios a PUBLIC, anon y authenticated. Sin política,
--     RLS deniega todo a esos roles.
--   · No toca filas, columnas, funciones, triggers ni Storage (Storage va en E1b).
--   · No toca postgres ni service_role: el Dashboard sigue funcionando.
--
-- Cómo ejecutar: Dashboard → SQL Editor, pegar el archivo COMPLETO y ejecutar.
--   Todo va en una sola transacción: si cualquier sentencia falla, no se
--   aplica nada. Los DROP POLICY van sin IF EXISTS A PROPÓSITO: si el estado no
--   es el esperado, la migración aborta en vez de aplicarse a medias.
--
-- Reversión: ver supabase/migrations/rollback/ (R1–R4).
-- ════════════════════════════════════════════════════════════════════════════

begin;

-- Si una tabla está ocupada, cancelar en lugar de bloquear las lecturas del catálogo.
set local lock_timeout = '5s';

-- ── 1. products ─────────────────────────────────────────────────────────────
-- Primero la nueva lectura pública; después se quitan las antiguas. Dentro de la
-- transacción no existe ningún momento sin política de lectura.
-- `is distinct from false` deja ver active = true y active = NULL, igual que el
-- frontend actual (CatalogPage solo oculta active === false).
create policy "products_select_public_active" on public.products
  as permissive
  for select
  to anon, authenticated
  using (active is distinct from false);

drop policy "Allow admin full"    on public.products;
drop policy "Allow read products" on public.products;

-- Se conserva SELECT para anon y authenticated. Se revoca todo lo demás.
-- P5 muestra arwdDxtm: la "m" es MAINTAIN (PostgreSQL 17), que D2 no listaba.
-- (Revocar un privilegio de tabla revoca también los de columna equivalentes.)
revoke insert, update, delete, truncate, references, trigger, maintain
  on public.products
  from public, anon, authenticated;

-- ── 2. users ────────────────────────────────────────────────────────────────
-- Cierra la lectura pública de users (incluida la columna password).
-- Consecuencia aceptada (decisión D1): el login actual deja de funcionar.
drop policy "Allow login"      on public.users;
drop policy "Allow read users" on public.users;

revoke all on public.users from public, anon, authenticated;

-- ── 3. pedidos, pedidos_producto, direcciones ──────────────────────────────
-- Ningún archivo de src/ las usa. Se reabrirán con políticas por usuario en E4.
drop policy "Allow pedidos"          on public.pedidos;
drop policy "Allow pedidos producto" on public.pedidos_producto;
drop policy "Allow direcciones"      on public.direcciones;

revoke all on public.pedidos, public.pedidos_producto, public.direcciones
  from public, anon, authenticated;

-- ── 4. Comprobación final dentro de la transacción ─────────────────────────
-- Si el resultado no es el esperado, se lanza un error y TODO se deshace.
-- has_any_column_privilege detecta también privilegios por columna.
do $$
declare
  r   text;
  t   text;
  bad text := '';
begin
  foreach r in array array['anon', 'authenticated'] loop
    -- Tablas privadas: ningún privilegio.
    foreach t in array array['public.users', 'public.pedidos',
                             'public.pedidos_producto', 'public.direcciones'] loop
      if has_any_column_privilege(r, t, 'SELECT, INSERT, UPDATE, REFERENCES')
         or has_table_privilege(r, t, 'DELETE, TRUNCATE, TRIGGER, MAINTAIN') then
        bad := bad || format('%s conserva privilegios en %s; ', r, t);
      end if;
    end loop;

    -- products: solo SELECT.
    if not has_table_privilege(r, 'public.products', 'SELECT') then
      bad := bad || format('%s perdió SELECT en public.products; ', r);
    end if;
    if has_any_column_privilege(r, 'public.products', 'INSERT, UPDATE, REFERENCES')
       or has_table_privilege(r, 'public.products', 'DELETE, TRUNCATE, TRIGGER, MAINTAIN') then
      bad := bad || format('%s conserva escritura en public.products; ', r);
    end if;
  end loop;

  -- Políticas: en las cinco tablas solo debe quedar la nueva.
  if (select count(*) from pg_policies
       where schemaname = 'public'
         and tablename in ('users', 'products', 'pedidos', 'pedidos_producto', 'direcciones'))
     <> 1
  or not exists (select 1 from pg_policies
                  where schemaname = 'public' and tablename = 'products'
                    and policyname = 'products_select_public_active') then
    bad := bad || 'las políticas resultantes no son las esperadas; ';
  end if;

  if bad <> '' then
    raise exception 'E1a abortada, no se aplicó ningún cambio: %', bad;
  end if;
end
$$;

commit;
