-- =============================================================================
-- PROPUESTA F1-A — TALLAS Y LARGOS COMO LISTAS   (revisión F1.1)
-- NO EJECUTADA. NO EJECUTAR SIN AUTORIZACIÓN EXPRESA.
-- Etapa 5 de F1.1-PLAN-APLICACION.md. Requiere instantánea previa.
-- =============================================================================
-- Qué hace: añade `sizes text[]` y `lengths numeric[]` y las rellena a partir de
--   `size` / `length`. NO modifica `size` ni `length` ni ninguna otra columna:
--   la huella md5_core de las filas (16 columnas originales) no cambia.
--
-- Conversión (idéntica a la del frontend, src/lib/products.ts):
--   · separador: coma seguida de espacio(s) (", "); "6,5" es un solo valor;
--   · se recortan espacios y se descartan vacíos;
--   · duplicados: se conserva la PRIMERA aparición; el ORDEN ORIGINAL se mantiene
--     (corrección F1.1: la versión F1 usaba array_agg(distinct) y reordenaba).
--   · largos: se quita " cm" final, la coma decimal pasa a punto y se exige un
--     número > 0. Si algún largo no cumple, la transacción ABORTA sin cambios.
--
-- Frontend: tras A detecta las columnas y escribe ambas formas (listas + texto),
--   así `size`/`length` siguen sincronizadas para el bundle antiguo de producción.
-- =============================================================================

begin;

do $$
begin
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'products'
               and column_name in ('sizes', 'lengths')) then
    raise exception 'ABORTADO: sizes o lengths ya existen (¿ya se aplicó A?)';
  end if;
  -- Mismo criterio que V5b: todos los largos deben ser números positivos.
  if exists (
    select 1 from public.products p
    cross join lateral regexp_split_to_table(p.length, ',\s+') v(x)
    where p.length is not null and trim(v.x) <> ''
      and (replace(regexp_replace(trim(v.x), '\s*cm$', '', 'i'), ',', '.') !~ '^[0-9]+(\.[0-9]+)?$'
           or replace(regexp_replace(trim(v.x), '\s*cm$', '', 'i'), ',', '.') ~ '^0+(\.0+)?$')) then
    raise exception 'ABORTADO: hay largos que no son números positivos (ver V5b)';
  end if;
end $$;

alter table public.products
  add column sizes   text[],
  add column lengths numeric[];

update public.products p
   set sizes = s.arr
  from (
    select q.id, array_agg(t.v order by t.first_ord) as arr
    from public.products q
    cross join lateral (
      select trim(x) as v, min(ord) as first_ord
      from regexp_split_to_table(q.size, ',\s+') with ordinality as r(x, ord)
      where trim(x) <> ''
      group by trim(x)
    ) t
    where q.size is not null
    group by q.id
  ) s
 where p.id = s.id;

update public.products p
   set lengths = s.arr
  from (
    select q.id, array_agg(t.v order by t.first_ord) as arr
    from public.products q
    cross join lateral (
      select replace(regexp_replace(trim(x), '\s*cm$', '', 'i'), ',', '.')::numeric as v, min(ord) as first_ord
      from regexp_split_to_table(q.length, ',\s+') with ordinality as r(x, ord)
      where trim(x) <> ''
      group by 1
    ) t
    where q.length is not null
    group by q.id
  ) s
 where p.id = s.id;

alter table public.products
  add constraint products_lengths_positive_chk check (lengths is null or 0 < all (lengths));

-- E2.2 concedió INSERT/UPDATE a nivel de tabla: las columnas nuevas ya son
-- escribibles por el administrador (RLS products_*_admin) y legibles por anon
-- en filas activas (products_select_public_active). Si se aplica B, B las incluye.
commit;

-- Para que la API vea las columnas al momento (Supabase suele recargar solo):
--   notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------------
-- Verificación posterior (solo lectura)
-- ---------------------------------------------------------------------------
--   F1.1-verificaciones.sql → V5 (columnas sizes_si_existe / lengths_si_existe) y V12.
--   Esperado: size '3, 2, 1' → sizes {3,2,1} (mismo orden); '5' → {5}; length '45' → {45}.
--   V12: las huellas md5_core son IDÉNTICAS a S0 (A no toca las columnas originales).
--   Instantánea y comparar: cambian products.columns (+2), products.rows (campos
--   nuevos), products_security.constraints (+1); row_hashes sin cambios.
--
-- ---------------------------------------------------------------------------
-- Reversión: archivo ejecutable aparte (probado en réplica local F1.1):
--   supabase/propuestas/F1-products-A-tallas-largos.REVERSION.PROPUESTA-NO-EJECUTADA.sql
-- ---------------------------------------------------------------------------
