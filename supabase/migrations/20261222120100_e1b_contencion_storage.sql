-- ════════════════════════════════════════════════════════════════════════════
-- E1b · Contención de Storage
-- Joyas Meliá · Rama fase-2-auth · Preparada el 2026-12-22
--
-- ESTADO: PREPARADA, NO EJECUTADA. Validada contra D3 y D4 (2026-12-22).
--   Ejecutar SOLO después de E1a y de que V1–V6 y T1–T5 hayan pasado.
--   No se sabe si el SQL Editor puede hacer DROP POLICY en storage.objects: P8
--   solo confirmó el privilegio DELETE, no la propiedad de la tabla. Si falla,
--   no se aplica nada y se usa el Dashboard.
--
-- Qué hace:
--   · Elimina las dos políticas de storage.objects (D3). Ninguna filtraba por
--     bucket_id: permitían a cualquiera SUBIR archivos y LISTAR objetos de
--     todos los buckets.
--   · NO modifica el bucket `products`: sigue siendo público, así que las
--     imágenes del catálogo se siguen sirviendo por URL pública
--     (/storage/v1/object/public/products/...), que no pasa por estas políticas.
--     Esto último debe confirmarse con la prueba T7 antes y después.
--   · Límite de tamaño y tipos MIME del bucket: se dejan para E3.
--
-- Posible fallo de permisos: si storage.objects no pertenece al rol del
--   SQL Editor (sin confirmar, ver estado), DROP POLICY fallará con
--   "must be owner of table objects". En ese caso la transacción no aplica nada
--   y las políticas se borran desde el Dashboard (ver E1-PLAN.md, sección C5).
--
-- Reversión: ver supabase/migrations/rollback/ (R5b preferente; R5a completo).
-- ════════════════════════════════════════════════════════════════════════════

begin;

set local lock_timeout = '5s';

-- Sin IF EXISTS a propósito: si no existen, el estado no es el esperado y se aborta.
drop policy "Allow uploads 1ifhysk_0" on storage.objects;
drop policy "Allow viewing 1ifhysk_0" on storage.objects;

-- Comprobación: no debe quedar ninguna política sobre storage.objects que
-- conceda INSERT o SELECT a PUBLIC, anon o authenticated.
do $$
declare
  restantes text;
begin
  select string_agg(policyname, ', ') into restantes
  from pg_policies
  where schemaname = 'storage' and tablename = 'objects'
    and cmd in ('INSERT', 'SELECT', 'ALL')
    and roles && array['public', 'anon', 'authenticated']::name[];

  if restantes is not null then
    raise exception 'E1b abortada, no se aplicó ningún cambio. Quedan políticas abiertas: %', restantes;
  end if;
end
$$;

commit;
