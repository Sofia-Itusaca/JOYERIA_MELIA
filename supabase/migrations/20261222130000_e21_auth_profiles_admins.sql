-- ============================================================================
-- E2.1 · Preparación de Supabase Auth y perfiles
-- Proyecto: Joyas Meliá
-- Estado: YA APLICADA Y VALIDADA EN PRODUCCIÓN (2026-12-22)
--
-- IMPORTANTE:
-- Este archivo reconstruye el registro de SQL ejecutado manualmente.
-- NO volver a ejecutar en producción.
-- ============================================================================

BEGIN;

CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;
REVOKE ALL ON SCHEMA private FROM anon;
REVOKE ALL ON SCHEMA private FROM authenticated;

CREATE TABLE IF NOT EXISTS public.profiles (
 id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 email TEXT,
 name TEXT,
 phone TEXT,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.profiles TO authenticated;
GRANT UPDATE (name, phone) ON TABLE public.profiles TO authenticated;

DROP POLICY IF EXISTS profiles_select_own ON public.profiles;
CREATE POLICY profiles_select_own ON public.profiles
 FOR SELECT TO authenticated
 USING (id = (SELECT auth.uid()));

DROP POLICY IF EXISTS profiles_update_own ON public.profiles;
CREATE POLICY profiles_update_own ON public.profiles
 FOR UPDATE TO authenticated
 USING (id = (SELECT auth.uid()))
 WITH CHECK (id = (SELECT auth.uid()));

CREATE TABLE IF NOT EXISTS private.admins (
 user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE private.admins ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE private.admins FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.is_admin()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path=''
AS $$
 SELECT EXISTS (
   SELECT 1
   FROM private.admins
   WHERE user_id = (SELECT auth.uid())
 );
$$;

REVOKE ALL ON FUNCTION private.is_admin() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.current_user_is_admin()
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path=''
AS $$
 SELECT private.is_admin();
$$;

REVOKE ALL ON FUNCTION public.current_user_is_admin() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.current_user_is_admin() TO authenticated;

CREATE OR REPLACE FUNCTION private.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path=''
AS $$
BEGIN
 INSERT INTO public.profiles (id, email, name, phone)
 VALUES (
   NEW.id,
   NEW.email,
   NULLIF(NEW.raw_user_meta_data->>'name', ''),
   NULLIF(NEW.raw_user_meta_data->>'phone', '')
 )
 ON CONFLICT (id) DO NOTHING;

 RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION private.handle_new_auth_user()
FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS joyas_melia_handle_new_auth_user ON auth.users;

CREATE TRIGGER joyas_melia_handle_new_auth_user
AFTER INSERT ON auth.users
FOR EACH ROW
EXECUTE FUNCTION private.handle_new_auth_user();

COMMIT;

-- Validación histórica:
-- public.profiles y private.admins existen.
-- El trigger joyas_melia_handle_new_auth_user existe.
-- authenticated puede consultar y actualizar name/phone de su propio perfil.
-- authenticated no puede modificar id ni consultar private.admins.
-- El usuario administrador fue registrado en private.admins.
