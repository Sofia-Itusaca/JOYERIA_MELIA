-- =============================================================================
-- PROPUESTA F1-C — SKU PERMANENTE, ÚNICO Y NO REUTILIZABLE   (3ª revisión: propietarios)
-- NO EJECUTADA. NO EJECUTAR SIN AUTORIZACIÓN EXPRESA.
-- P2 decidido por el propietario (23-12-2026): suelo PROD015 = primer SKU que emitirá la
--   secuencia como mínimo. No cambiarlo sin una autorización nueva.
-- Afecta a generate_product_code(): restricción del propietario (E0) → requiere
-- aprobación explícita.
-- Orden de aplicación: F1.1 (hecho) → B-mínima (hecho) → C → F1.2.
-- C no depende técnicamente de B-mínima ni de la propuesta A (no usa sizes/lengths);
-- funciona con las 16 columnas actuales y no toca políticas, privilegios ni filas.
-- =============================================================================
-- Estado de partida (S3, tras B-mínima):
--   · 14 productos (PROD001…PROD014; PROD014 inactivo), 13 activos.
--   · product_code es UNIQUE (unique_product_code): dos filas nunca comparten SKU.
--   · Trigger product_code_trigger BEFORE INSERT → public.generate_product_code():
--       SELECT COUNT(*) + 1 … ; NEW.product_code := 'PROD' || LPAD(n, 3, '0');
--     SECURITY INVOKER, search_path sin fijar (md5 del cuerpo 9af15d9d…).
--   · Sin products_delete_admin; authenticated sin DELETE ni TRUNCATE (B-mínima).
--
-- Riesgos de COUNT(*)+1 que C elimina (análisis D13):
--   R1 dos altas simultáneas calculan el mismo código → la segunda falla (23505).
--   R2/R3 al borrar filas el conteo baja: se bloquean las altas o se REUTILIZA un código.
--   R5 a partir del producto 1000 LPAD(…,3) trunca → choque.
--   R6 un UPDATE de product_code (B-mínima no lo impide).
--   R7 search_path mutable.
--
-- Qué hace C (una sola transacción, todo o nada)
--   0. [P1] Bloquea public.products en modo SHARE ROW EXCLUSIVE con lock_timeout 5 s:
--      espera a que terminen las altas/ediciones/bajas en curso e impide otras nuevas
--      hasta el COMMIT, así la secuencia se inicializa sobre un estado estable. Las
--      LECTURAS (catálogo público, panel) no se bloquean por este modo. El paso 5
--      (SET NOT NULL) eleva el bloqueo a ACCESS EXCLUSIVE durante los milisegundos que
--      quedan hasta el COMMIT. Si hay una transacción larga sobre la tabla, C aborta a
--      los 5 s sin cambios (no se queda en cola bloqueando a los lectores).
--   1. Secuencia private.product_code_seq. Primer SKU = el mayor de: mayor sufijo + 1,
--      filas + 1 y el suelo autorizado 15 → con S3: PROD015 (last_value = 15,
--      is_called = false; el primer nextval devuelve 15). El suelo es un MÍNIMO: si al
--      aplicar C hubiera un SKU mayor, la secuencia empezaría después de él, nunca antes.
--      Sin CYCLE, bigint. Nadie salvo el propietario puede usarla: se revocan PUBLIC,
--      anon, authenticated, service_role y cualquier permiso añadido por privilegios por
--      defecto. Propietarios: C se ejecuta como el propietario de generate_product_code()
--      (en Supabase, postgres desde el SQL Editor: lo confirman S0/S1); así la secuencia
--      nace con ese mismo propietario y el generador SECURITY DEFINER puede usarla. Si se
--      ejecuta con otro rol, C aborta antes de cambiar nada (no transfiere propietarios ni
--      concede permisos). La autocomprobación lo verifica con has_sequence_privilege y
--      has_schema_privilege.
--   2. generate_product_code() usa nextval (atómico: sin choques concurrentes), no
--      trunca, SECURITY DEFINER con search_path ''. CREATE OR REPLACE conserva su ACL;
--      una función de trigger no se puede invocar directamente ni por RPC.
--   3. [P3] Trigger product_code_guard_trigger (BEFORE INSERT; se dispara ANTES que
--      product_code_trigger porque PostgreSQL ordena los triggers por nombre) →
--      private.guard_product_insert(), SECURITY INVOKER: rechaza con NOT_ADMIN el alta
--      de un rol sometido a RLS que no sea administrador, ANTES de consumir la
--      secuencia. Así un cliente autenticado no puede "quemar" números.
--      Cómo decide (sin depender de valores que el cliente pueda fijar):
--        · current_user dentro de una función INVOKER es el rol efectivo real que
--          ejecuta el INSERT (authenticated, anon, service_role, postgres…); un cliente
--          de la API no puede cambiarlo (solo SET ROLE a roles concedidos, y PostgREST
--          no lo expone).
--        · Pasan sin más los roles que RLS no filtra: superusuario, BYPASSRLS
--          (service_role, postgres en Supabase) o propietario de la tabla. Es la misma
--          regla con la que PostgreSQL decide si aplica RLS.
--        · El resto debe cumplir public.current_user_is_admin(), la MISMA comprobación
--          que la política products_insert_admin (auth.uid() del JWT verificado por
--          PostgREST). No añade una fuente de confianza nueva: solo adelanta la
--          decisión de RLS a antes de nextval.
--      Límite: un INSERT ejecutado dentro de otra función SECURITY DEFINER corre como su
--      propietario; esa función debe hacer su propia comprobación de administrador.
--   4. Trigger product_code_immutable_trigger: impide CAMBIAR product_code en un UPDATE
--      (también al admin y a postgres). Imprescindible para la garantía: sin él, un
--      UPDATE podría asignar a un producto el SKU de otro ya eliminado.
--   5. NOT NULL en product_code (la comprobación previa garantiza que no hay nulos).
--   6. Autocomprobación final: si algo no quedó como se espera, o si cambió algún
--      privilegio o política de products o de Storage, aborta y no queda ningún cambio.
--
-- ⚠ Decisión de negocio aceptada: los SKU pueden SALTAR números (un alta deshecha o
--   fallida después del trigger consume su número). Nunca se repiten ni se reutilizan.
-- ⚠ C es IRREVERSIBLE en su núcleo (secuencia, generador, inmutabilidad, NOT NULL): no
--   existe una vuelta a COUNT(*)+1 que garantice no reutilizar SKU. La reversión solo
--   quita el trigger del punto 3 (ver el archivo .REVERSION).
-- ⚠ RIESGO HISTÓRICO RESIDUAL (P2), ACEPTADO EXPRESAMENTE POR EL PROPIETARIO:
--   C garantiza que no se reutiliza ningún SKU existente al aplicarla ni ninguno emitido
--   después. NO garantiza el historial anterior: la tabla no guarda qué SKU se emitieron
--   y se borraron, las líneas de pedido solo guardan product_id, los logs y backups de
--   Supabase no llegan a mayo/septiembre de 2026 y las estadísticas de PostgreSQL no
--   cubren todo el historial. Hasta E1, anon tenía DELETE sobre products con la clave
--   pública. Si alguien creó y borró un SKU mayor que PROD014 antes de C (la única
--   ventana concreta identificada, el 18-09-2026, llegaría como mucho a PROD015), ese
--   SKU se volverá a emitir una vez. El propietario no recuerda haber eliminado nunca
--   un producto.
-- =============================================================================

begin;

-- 0. [P1] Bloqueo: espera como mucho 5 s; impide altas, ediciones y bajas concurrentes
set local lock_timeout = '5s';
lock table public.products in share row exclusive mode;

-- Estado previo de privilegios y políticas (para la autocomprobación del paso 6)
create temporary table _c_pre on commit drop as
select (select string_agg(r || ' ' || p || '=' || has_table_privilege(r, 'public.products', p), '; ' order by r, p)
          from unnest(array['anon', 'authenticated', 'service_role']) r,
               unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p) as privs,
       (select md5(coalesce(string_agg(policyname || ':' || cmd || ':' || roles::text || ':' ||
                   coalesce(qual, '') || ':' || coalesce(with_check, ''), '|' order by policyname), ''))
          from pg_policies where schemaname = 'public' and tablename = 'products') as pols,
       (select md5(coalesce(string_agg(policyname || ':' || cmd || ':' || roles::text || ':' ||
                   coalesce(qual, '') || ':' || coalesce(with_check, ''), '|' order by policyname), ''))
          from pg_policies where schemaname = 'storage') as storage_pols;

-- Comprobación previa: si algo no es lo esperado, aborta sin cambios
do $$
declare
  n_dup bigint; n_bad bigint; n_null bigint;
begin
  -- Primero el esquema: sin USAGE sobre private no se puede ni consultar la secuencia
  if to_regnamespace('private') is null
     or not has_schema_privilege(current_user, 'private', 'USAGE')
     or not has_schema_privilege(current_user, 'private', 'CREATE') then
    raise exception 'ABORTADO: % necesita USAGE y CREATE sobre el esquema private', current_user;
  end if;
  if to_regprocedure('public.generate_product_code()') is null then
    raise exception 'ABORTADO: no existe public.generate_product_code()';
  end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'public.products'::regclass
                 and tgname = 'product_code_trigger' and not tgisinternal) then
    raise exception 'ABORTADO: no existe product_code_trigger';
  end if;
  if to_regclass('private.product_code_seq') is not null then
    raise exception 'ABORTADO: private.product_code_seq ya existe (¿ya se aplicó C?)';
  end if;
  if to_regprocedure('private.guard_product_insert()') is not null
     or to_regprocedure('private.prevent_product_code_change()') is not null then
    raise exception 'ABORTADO: ya existen funciones de C (¿aplicación parcial anterior?)';
  end if;
  if to_regprocedure('public.current_user_is_admin()') is null then
    raise exception 'ABORTADO: falta public.current_user_is_admin() (E2.1)';
  end if;
  -- [Propietarios] La secuencia la crea (y la posee) quien ejecuta este script, y
  -- generate_product_code() (SECURITY DEFINER) llamará a nextval con los permisos de SU
  -- propietario, que CREATE OR REPLACE conserva. Ambos deben ser el mismo rol; si no, el
  -- generador no podría usar la secuencia y TODAS las altas fallarían después del COMMIT.
  -- No se transfieren propietarios ni se conceden permisos: se exige ejecutar como el
  -- propietario (en Supabase, postgres desde el SQL Editor, según S0/S1).
  if (select proowner from pg_proc where oid = 'public.generate_product_code()'::regprocedure)
     is distinct from (select oid from pg_roles where rolname = current_user) then
    raise exception 'ABORTADO: ejecutar C con el rol propietario de public.generate_product_code() (%); ahora se ejecuta como %. La secuencia pertenecería a otro rol y el generador no podría usarla.',
      (select pg_get_userbyid(proowner) from pg_proc where oid = 'public.generate_product_code()'::regprocedure), current_user;
  end if;
  select count(*) into n_dup from (select product_code from public.products
                                   where product_code is not null group by 1 having count(*) > 1) d;
  select count(*) into n_bad from public.products where product_code !~ '^PROD[0-9]+$';
  select count(*) into n_null from public.products where product_code is null;
  if n_dup > 0 then raise exception 'ABORTADO: % SKU duplicados', n_dup; end if;
  if n_bad > 0 then raise exception 'ABORTADO: % SKU con formato distinto de PROD<n>', n_bad; end if;
  if n_null > 0 then raise exception 'ABORTADO: % productos sin SKU', n_null; end if;
  if not exists (select 1 from pg_constraint where conrelid = 'public.products'::regclass
                 and contype = 'u' and pg_get_constraintdef(oid) = 'UNIQUE (product_code)')
     and not exists (select 1 from pg_indexes where schemaname = 'public' and tablename = 'products'
                 and indexdef ilike '%unique%(product_code)%') then
    raise exception 'ABORTADO: product_code no tiene restricción UNIQUE (se esperaba por D7)';
  end if;
end $$;

-- 1. Secuencia. Primer SKU = greatest(mayor sufijo + 1, filas + 1, 15) → PROD015 con S3.
--    [P2] 15 = suelo autorizado por el propietario. setval(…, false): last_value = 15,
--    is_called = false → el primer nextval devuelve 15 (PROD015).
create sequence private.product_code_seq as bigint minvalue 1 no cycle;
select setval('private.product_code_seq',
              greatest(coalesce((select max(substring(product_code from '^PROD([0-9]+)$')::bigint)
                                   from public.products), 0) + 1,
                       (select count(*) from public.products) + 1,
                       15),
              false);
revoke all on sequence private.product_code_seq from public, anon, authenticated, service_role;
-- Retira también cualquier permiso que hayan añadido privilegios por defecto
-- (ALTER DEFAULT PRIVILEGES) a otros roles: la secuencia solo la usa su propietario.
do $$
declare
  r record;
begin
  for r in select distinct a.grantee
             from pg_class s, aclexplode(s.relacl) a
            where s.oid = 'private.product_code_seq'::regclass
              and a.grantee <> s.relowner and a.grantee <> 0
  loop
    execute format('revoke all on sequence private.product_code_seq from %I', pg_get_userbyid(r.grantee));
  end loop;
end $$;

-- 2. Generador (solo INSERT). CREATE OR REPLACE conserva propietario y ACL.
create or replace function public.generate_product_code()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  n bigint;
begin
  n := nextval('private.product_code_seq');
  new.product_code := 'PROD' || lpad(n::text, greatest(3, length(n::text)), '0');
  return new;
end;
$$;

-- 3. [P3] Barrera previa: un rol sometido a RLS que no sea admin no consume la secuencia
create function private.guard_product_insert()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  -- Roles que RLS no filtra: pasan sin consultar current_user_is_admin() (IF separado:
  -- PostgreSQL no garantiza el orden de evaluación de AND y service_role puede no tener
  -- EXECUTE sobre esa función)
  if exists (select 1 from pg_catalog.pg_roles
             where rolname = current_user and (rolsuper or rolbypassrls))
     or pg_catalog.pg_has_role(current_user,
          (select c.relowner from pg_catalog.pg_class c where c.oid = tg_relid), 'USAGE') then
    return new;
  end if;
  if not coalesce(public.current_user_is_admin(), false) then
    raise exception 'NOT_ADMIN: solo un administrador puede crear productos'
      using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_product_insert() from public, anon, authenticated;

-- El nombre ordena ANTES que product_code_trigger ('g' < 't'): se comprueba en el paso 6
create trigger product_code_guard_trigger
  before insert on public.products
  for each row execute function private.guard_product_insert();

-- 4. Inmutabilidad del SKU
create function private.prevent_product_code_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.product_code is distinct from old.product_code then
    raise exception 'PRODUCT_CODE_IMMUTABLE: el SKU % no se puede cambiar', old.product_code
      using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.prevent_product_code_change() from public, anon, authenticated;

create trigger product_code_immutable_trigger
  before update of product_code on public.products
  for each row execute function private.prevent_product_code_change();

-- 5. NOT NULL (el bloque previo garantiza que no hay nulos)
alter table public.products alter column product_code set not null;

-- 6. Autocomprobación: si algo falla, se deshace todo
do $$
declare
  v_before_insert text[];
  v_pre record;
  v_seq record;
  v_max bigint;
  v_rows bigint;
begin
  select * into v_pre from _c_pre;
  -- [P2] el primer SKU respeta el suelo 15 y queda por encima de todo lo existente
  select last_value, is_called into v_seq from private.product_code_seq;
  select coalesce(max(substring(product_code from '^PROD([0-9]+)$')::bigint), 0), count(*)
    into v_max, v_rows from public.products;
  if v_seq.is_called or v_seq.last_value < 15 or v_seq.last_value <= v_max or v_seq.last_value <= v_rows then
    raise exception 'ABORTADO: inicio de la secuencia incoherente (last_value %, is_called %, mayor sufijo %, filas %)',
      v_seq.last_value, v_seq.is_called, v_max, v_rows;
  end if;
  if exists (select 1 from public.products
             where product_code = 'PROD' || lpad(v_seq.last_value::text, greatest(3, length(v_seq.last_value::text)), '0')) then
    raise exception 'ABORTADO: el primer SKU que emitiría la secuencia ya existe';
  end if;
  raise notice 'C: el primer SKU que se emitirá es PROD%',
    lpad(v_seq.last_value::text, greatest(3, length(v_seq.last_value::text)), '0');
  if (select string_agg(r || ' ' || p || '=' || has_table_privilege(r, 'public.products', p), '; ' order by r, p)
        from unnest(array['anon', 'authenticated', 'service_role']) r,
             unnest(array['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'TRUNCATE']) p) is distinct from v_pre.privs then
    raise exception 'ABORTADO: cambiaron los privilegios sobre products';
  end if;
  if (select md5(coalesce(string_agg(policyname || ':' || cmd || ':' || roles::text || ':' ||
              coalesce(qual, '') || ':' || coalesce(with_check, ''), '|' order by policyname), ''))
        from pg_policies where schemaname = 'public' and tablename = 'products') is distinct from v_pre.pols
     or (select md5(coalesce(string_agg(policyname || ':' || cmd || ':' || roles::text || ':' ||
              coalesce(qual, '') || ':' || coalesce(with_check, ''), '|' order by policyname), ''))
        from pg_policies where schemaname = 'storage') is distinct from v_pre.storage_pols then
    raise exception 'ABORTADO: cambiaron políticas de products o de Storage';
  end if;
  if exists (select 1 from pg_class s, aclexplode(s.relacl) a
             where s.oid = 'private.product_code_seq'::regclass and a.grantee <> s.relowner) then
    raise exception 'ABORTADO: la secuencia tiene permisos para roles distintos del propietario';
  end if;
  if exists (select 1 from unnest(array['anon', 'authenticated', 'service_role']) r
             where has_sequence_privilege(r, 'private.product_code_seq', 'USAGE')
                or has_sequence_privilege(r, 'private.product_code_seq', 'SELECT')
                or has_sequence_privilege(r, 'private.product_code_seq', 'UPDATE')) then
    raise exception 'ABORTADO: anon, authenticated o service_role pueden usar la secuencia';
  end if;
  -- [Propietarios] el propietario efectivo del generador puede consumir la secuencia:
  -- es su propietario, y nextval exige USAGE (o UPDATE) sobre ella y USAGE sobre private
  if (select relowner from pg_class where oid = 'private.product_code_seq'::regclass)
     is distinct from (select proowner from pg_proc where oid = 'public.generate_product_code()'::regprocedure) then
    raise exception 'ABORTADO: la secuencia y generate_product_code() tienen propietarios distintos';
  end if;
  if not exists (select 1 from pg_proc f
                 where f.oid = 'public.generate_product_code()'::regprocedure
                   and has_sequence_privilege(f.proowner, 'private.product_code_seq'::regclass, 'USAGE')
                   and has_schema_privilege(f.proowner, 'private', 'USAGE')) then
    raise exception 'ABORTADO: el propietario de generate_product_code() no puede usar private.product_code_seq';
  end if;
  if not exists (select 1 from pg_proc where oid = 'public.generate_product_code()'::regprocedure
                 and prosecdef and proconfig = array['search_path=""']
                 and position('product_code_seq' in prosrc) > 0 and position('count(' in lower(prosrc)) = 0) then
    raise exception 'ABORTADO: generate_product_code() no quedó como se esperaba';
  end if;
  if not exists (select 1 from pg_proc where oid = 'private.guard_product_insert()'::regprocedure
                 and not prosecdef and proconfig = array['search_path=""']) then
    raise exception 'ABORTADO: guard_product_insert() no quedó como SECURITY INVOKER con search_path vacío';
  end if;
  -- Orden de disparo: PostgreSQL ejecuta los triggers BEFORE ROW por orden de nombre
  select array_agg(tgname::text order by tgname::text collate "C") into v_before_insert
    from pg_trigger
   where tgrelid = 'public.products'::regclass and not tgisinternal
     and (tgtype & 2) <> 0 and (tgtype & 4) <> 0;   -- BEFORE e INSERT
  if v_before_insert is distinct from array['product_code_guard_trigger', 'product_code_trigger'] then
    raise exception 'ABORTADO: triggers BEFORE INSERT inesperados o en otro orden: %', v_before_insert;
  end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'public.products'::regclass
                 and tgname = 'product_code_immutable_trigger' and not tgisinternal) then
    raise exception 'ABORTADO: falta product_code_immutable_trigger';
  end if;
  if not (select attnotnull from pg_attribute
          where attrelid = 'public.products'::regclass and attname = 'product_code') then
    raise exception 'ABORTADO: product_code no quedó NOT NULL';
  end if;
end $$;

commit;

-- ---------------------------------------------------------------------------
-- Verificación posterior en Supabase (SOLO LECTURA), justo después del COMMIT y ANTES
-- de crear ningún producto. Copiar la consulta sin los "-- " iniciales. Debe dar 17
-- filas y todas con resultado OK; cualquier DETENER (también un valor nulo) → no seguir
-- con F1.2 y enviar el resultado para revisión.
-- Además: instantánea nueva (F1.1-respaldo-snapshot.sql) y `comparar` con S3 → solo
-- cambian la columna product_code (nullable), 2 triggers, 2 funciones nuevas,
-- generate_product_code (config/definición/DEFINER) y la secuencia nueva.
-- VERIFICACION-POSTERIOR-C-INICIO
-- with seq as (select last_value, is_called from private.product_code_seq),
-- p as (select count(*) as n, count(*) filter (where active is distinct from false) as act,
--              coalesce(max(substring(product_code from '^PROD([0-9]+)$')::bigint), 0) as mx
--         from public.products),
-- fn as (select f.prosecdef, f.proconfig, f.prosrc from (select 1) x
--          left join pg_proc f on f.oid = to_regprocedure('public.generate_product_code()')),
-- checks(n, comprobacion, esperado, actual, ok) as (
--   select 1, 'Secuencia: last_value / is_called', '15 / false',
--          (select last_value || ' / ' || is_called from seq),
--          (select last_value = 15 and not is_called from seq)
--   union all
--   select 2, 'Próximo SKU (aún no existe)', 'PROD015',
--          (select 'PROD' || lpad(last_value::text, 3, '0') from seq),
--          (select 'PROD' || lpad(last_value::text, 3, '0') from seq) = 'PROD015'
--          and not exists (select 1 from public.products where product_code = 'PROD015')
--   union all
--   select 3, 'Productos / activos / mayor sufijo (sin cambios)', '14 / 13 / 14',
--          (select n || ' / ' || act || ' / ' || mx from p), (select n = 14 and act = 13 and mx = 14 from p)
--   union all
--   select 4, 'PROD014 existe e inactivo', 'false',
--          coalesce((select active::text from public.products where product_code = 'PROD014'), 'no existe'),
--          coalesce((select active = false from public.products where product_code = 'PROD014'), false)
--   union all
--   select 5, 'Triggers de products', 'product_code_guard_trigger,product_code_immutable_trigger,product_code_trigger',
--          (select coalesce(string_agg(tgname::text, ',' order by tgname::text collate "C"), '') from pg_trigger
--            where tgrelid = 'public.products'::regclass and not tgisinternal),
--          (select coalesce(string_agg(tgname::text, ',' order by tgname::text collate "C"), '') from pg_trigger
--            where tgrelid = 'public.products'::regclass and not tgisinternal)
--            = 'product_code_guard_trigger,product_code_immutable_trigger,product_code_trigger'
--   union all
--   select 6, 'Generador: DEFINER / search_path / usa la secuencia / sin COUNT', 'true / {search_path=""} / true / true',
--          coalesce((select prosecdef || ' / ' || coalesce(proconfig::text, 'null') || ' / ' || (position('product_code_seq' in prosrc) > 0)
--                    || ' / ' || (position('count(' in lower(prosrc)) = 0) from fn), 'NO EXISTE'),
--          coalesce((select prosecdef and proconfig = array['search_path=""'] and position('product_code_seq' in prosrc) > 0
--                    and position('count(' in lower(prosrc)) = 0 from fn), false)
--   union all
--   select 7, 'Barrera NOT_ADMIN: INVOKER con search_path vacío', 'false / {search_path=""}',
--          coalesce((select prosecdef || ' / ' || coalesce(proconfig::text, 'null') from pg_proc
--                     where oid = to_regprocedure('private.guard_product_insert()')), 'NO EXISTE'),
--          coalesce((select not prosecdef and proconfig = array['search_path=""'] from pg_proc
--                     where oid = to_regprocedure('private.guard_product_insert()')), false)
--   union all
--   select 8, 'Inmutabilidad: función presente', 'true',
--          (to_regprocedure('private.prevent_product_code_change()') is not null)::text,
--          to_regprocedure('private.prevent_product_code_change()') is not null
--   union all
--   select 9, 'product_code NOT NULL y UNIQUE', 'true / true',
--          (select attnotnull from pg_attribute where attrelid = 'public.products'::regclass and attname = 'product_code')
--            || ' / ' || exists (select 1 from pg_constraint where conrelid = 'public.products'::regclass
--                                 and contype = 'u' and pg_get_constraintdef(oid) = 'UNIQUE (product_code)'),
--          coalesce((select attnotnull from pg_attribute where attrelid = 'public.products'::regclass and attname = 'product_code'), false)
--            and exists (select 1 from pg_constraint where conrelid = 'public.products'::regclass
--                         and contype = 'u' and pg_get_constraintdef(oid) = 'UNIQUE (product_code)')
--   union all
--   select 10, 'Secuencia: permisos solo del propietario', '0',
--          (select count(*)::text from pg_class s, aclexplode(s.relacl) a
--            where s.oid = 'private.product_code_seq'::regclass and a.grantee <> s.relowner),
--          (select count(*) = 0 from pg_class s, aclexplode(s.relacl) a
--            where s.oid = 'private.product_code_seq'::regclass and a.grantee <> s.relowner)
--   union all
--   select 11, 'Privilegios authenticated (B-mínima intacta)', 'INSERT,SELECT,UPDATE',
--          (select string_agg(p, ',' order by p) from unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE']) p
--            where has_table_privilege('authenticated', 'public.products', p)),
--          (select string_agg(p, ',' order by p) from unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE']) p
--            where has_table_privilege('authenticated', 'public.products', p)) = 'INSERT,SELECT,UPDATE'
--   union all
--   select 12, 'Privilegios anon', 'SELECT',
--          (select string_agg(p, ',' order by p) from unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE']) p
--            where has_table_privilege('anon', 'public.products', p)),
--          (select string_agg(p, ',' order by p) from unnest(array['SELECT','INSERT','UPDATE','DELETE','TRUNCATE']) p
--            where has_table_privilege('anon', 'public.products', p)) = 'SELECT'
--   union all
--   select 13, 'Políticas de products (4, sin products_delete_admin)',
--          'products_insert_admin,products_select_admin,products_select_public_active,products_update_admin',
--          (select coalesce(string_agg(policyname::text, ',' order by policyname), '') from pg_policies
--            where schemaname = 'public' and tablename = 'products'),
--          (select coalesce(string_agg(policyname::text, ',' order by policyname), '') from pg_policies
--            where schemaname = 'public' and tablename = 'products')
--            = 'products_insert_admin,products_select_admin,products_select_public_active,products_update_admin'
--   union all
--   select 14, 'Políticas de Storage (4)', '4',
--          (select count(*)::text from pg_policies where schemaname = 'storage' and tablename = 'objects'
--            and policyname like 'products_bucket_admin_%'),
--          (select count(*) = 4 from pg_policies where schemaname = 'storage' and tablename = 'objects'
--            and policyname like 'products_bucket_admin_%')
--   union all
--   select 15, 'F1.2 todavía NO aplicada', 'false',
--          (to_regprocedure('public.admin_delete_product(uuid, text)') is not null)::text,
--          to_regprocedure('public.admin_delete_product(uuid, text)') is null
--   union all
--   select 16, 'Productos sin SKU o con SKU repetido', '0 / 0',
--          (select count(*) from public.products where product_code is null) || ' / ' ||
--          (select count(*) from (select product_code from public.products group by 1 having count(*) > 1) d),
--          (select count(*) = 0 from public.products where product_code is null)
--          and (select count(*) = 0 from (select product_code from public.products group by 1 having count(*) > 1) d)
--   union all
--   select 17, 'Propietario secuencia = propietario generador, y puede usarla (USAGE secuencia / USAGE private)',
--          'postgres = postgres / true / true',
--          coalesce((select pg_get_userbyid(s.relowner) || ' = ' || pg_get_userbyid(f.proowner) || ' / '
--                      || has_sequence_privilege(f.proowner, s.oid, 'USAGE') || ' / '
--                      || has_schema_privilege(f.proowner, 'private', 'USAGE')
--                      from pg_class s, pg_proc f
--                     where s.oid = to_regclass('private.product_code_seq')
--                       and f.oid = to_regprocedure('public.generate_product_code()')), 'NO EXISTE'),
--          coalesce((select s.relowner = f.proowner and pg_get_userbyid(f.proowner) = 'postgres'
--                      and has_sequence_privilege(f.proowner, s.oid, 'USAGE')
--                      and has_schema_privilege(f.proowner, 'private', 'USAGE')
--                      from pg_class s, pg_proc f
--                     where s.oid = to_regclass('private.product_code_seq')
--                       and f.oid = to_regprocedure('public.generate_product_code()')), false)
-- )
-- select n, comprobacion, esperado, coalesce(actual, '(nulo)') as actual,
--        case when ok is true then 'OK' else 'DETENER' end as resultado
-- from checks order by n;
-- VERIFICACION-POSTERIOR-C-FIN
--   Prueba funcional (después, con autorización): crear UN producto de prueba desde el
--   panel → SKU PROD015. Editarlo conserva el SKU; cambiar product_code por REST o SQL
--   falla con PRODUCT_CODE_IMMUTABLE; un usuario no administrador recibe NOT_ADMIN y
--   last_value no avanza por sus intentos.
-- ---------------------------------------------------------------------------
-- Reversión: archivo aparte, una sola transacción. Solo retira el punto 3 (barrera
--   NOT_ADMIN); el núcleo de C se mantiene siempre. Ver
--   supabase/propuestas/F1-products-C-sku-permanente.REVERSION.PROPUESTA-NO-EJECUTADA.sql
-- ---------------------------------------------------------------------------
