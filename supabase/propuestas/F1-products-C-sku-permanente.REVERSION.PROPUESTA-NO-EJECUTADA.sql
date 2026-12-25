-- =============================================================================
-- REVERSIÓN CONSERVADORA de F1-products-C-sku-permanente.PROPUESTA-NO-EJECUTADA.sql
-- NO EJECUTADA. NO EJECUTAR SIN AUTORIZACIÓN EXPRESA.
-- =============================================================================
-- Principio: ninguna reversión puede habilitar la reutilización de un SKU.
--
-- Por qué NO se restaura el generador anterior (COUNT(*) + 1)
--   COUNT(*)+1 no tiene memoria: en cuanto se borre el producto con el SKU más alto
--   (por SQL, por service_role, con F1.2 o si se revierte B-mínima) vuelve a emitir ese
--   mismo SKU. Comprobar "es seguro ahora" en el momento de revertir no basta, porque la
--   garantía se pierde a partir de ese instante. Por tanto NO EXISTE una reversión
--   completa que sea segura y esa parte NO se ofrece: el núcleo de C es permanente.
--
-- Qué se mantiene SIEMPRE (núcleo de C)
--   · private.product_code_seq: no se borra, no se reinicia y nunca baja.
--   · public.generate_product_code() con nextval (SECURITY DEFINER, search_path '').
--   · product_code_immutable_trigger + private.prevent_product_code_change(): sin él un
--     UPDATE podría asignar a un producto el SKU de otro ya eliminado (reutilización),
--     y UNIQUE no lo impide porque el SKU eliminado ya no existe en la tabla.
--   · NOT NULL y UNIQUE de product_code.
--
-- Qué retira esta reversión (lo único de C cuya retirada no abre la reutilización)
--   · product_code_guard_trigger + private.guard_product_insert() (barrera NOT_ADMIN).
--     Uso previsto: si la barrera rechazara altas legítimas en producción. Sin ella se
--     vuelve al comportamiento de RLS: un no admin sigue sin poder crear, pero cada
--     intento rechazado vuelve a consumir un número (saltos; nunca reutilización).
--
-- Orden respecto a F1.2 y B-mínima
--   Esta reversión NO depende de F1.2: F1.2 solo exige el generador con secuencia, que
--   se mantiene, así que puede ejecutarse con F1.2 instalada o no (se informa con un
--   aviso). Revertir después F1.2 o B-mínima tampoco reabre la reutilización mientras
--   el núcleo de C siga en su sitio.
--
-- Una sola transacción, todo o nada: comprueba antes y después; si algo no cuadra,
--   aborta sin cambios.
-- =============================================================================

begin;

set local lock_timeout = '5s';
lock table public.products in share row exclusive mode;

-- 1. Comprobaciones previas
do $$
begin
  if to_regclass('private.product_code_seq') is null
     or position('product_code_seq' in pg_get_functiondef('public.generate_product_code()'::regprocedure)) = 0 then
    raise exception 'ABORTADO: el núcleo de C (secuencia + generador) no está como se esperaba; no se toca nada';
  end if;
  if to_regprocedure('private.guard_product_insert()') is null
     and not exists (select 1 from pg_trigger where tgrelid = 'public.products'::regclass
                     and tgname = 'product_code_guard_trigger' and not tgisinternal) then
    raise exception 'ABORTADO: la barrera NOT_ADMIN no está instalada; no hay nada que revertir';
  end if;
  if to_regprocedure('public.admin_delete_product(uuid, text)') is not null then
    raise notice 'F1.2 está instalada: sigue siendo segura, porque el generador con secuencia se mantiene';
  end if;
end $$;

-- Estado de la secuencia antes de revertir (para comprobar que no baja)
create temporary table _crev_pre on commit drop as
select last_value, is_called from private.product_code_seq;

-- 2. Retirar solo la barrera NOT_ADMIN
drop trigger if exists product_code_guard_trigger on public.products;
drop function if exists private.guard_product_insert();

-- 3. Comprobación final: el núcleo de C sigue intacto y la secuencia no ha bajado
do $$
declare
  v_pre record;
  v_now record;
begin
  select * into v_pre from _crev_pre;
  select last_value, is_called into v_now from private.product_code_seq;
  if v_now.last_value < v_pre.last_value
     or (v_now.last_value = v_pre.last_value and v_pre.is_called and not v_now.is_called) then
    raise exception 'ABORTADO: la secuencia habría bajado';
  end if;
  if not exists (select 1 from pg_proc where oid = 'public.generate_product_code()'::regprocedure
                 and prosecdef and proconfig = array['search_path=""']
                 and position('product_code_seq' in prosrc) > 0 and position('count(' in lower(prosrc)) = 0) then
    raise exception 'ABORTADO: generate_product_code() ya no es el generador permanente';
  end if;
  if not exists (select 1 from pg_trigger where tgrelid = 'public.products'::regclass
                 and tgname = 'product_code_trigger' and not tgisinternal)
     or not exists (select 1 from pg_trigger where tgrelid = 'public.products'::regclass
                    and tgname = 'product_code_immutable_trigger' and not tgisinternal) then
    raise exception 'ABORTADO: falta product_code_trigger o product_code_immutable_trigger';
  end if;
  if not (select attnotnull from pg_attribute
          where attrelid = 'public.products'::regclass and attname = 'product_code')
     or not exists (select 1 from pg_constraint where conrelid = 'public.products'::regclass
                    and contype = 'u' and pg_get_constraintdef(oid) = 'UNIQUE (product_code)') then
    raise exception 'ABORTADO: product_code perdió NOT NULL o UNIQUE';
  end if;
  if to_regprocedure('private.guard_product_insert()') is not null then
    raise exception 'ABORTADO: la barrera NOT_ADMIN sigue presente';
  end if;
end $$;

commit;

-- ---------------------------------------------------------------------------
-- Comprobación posterior: instantánea nueva y `comparar` con la posterior a C →
--   solo desaparecen product_code_guard_trigger y private.guard_product_insert();
--   secuencia (mismo last_value o mayor), generador, inmutabilidad, filas, políticas
--   y privilegios idénticos.
-- Para volver a instalar la barrera: aplicar de nuevo solo el bloque 3 de la propuesta
--   C (función + trigger), con autorización.
-- ---------------------------------------------------------------------------
