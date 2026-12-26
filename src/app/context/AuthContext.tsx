import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AuthError, Session, User as AuthUser } from '@supabase/supabase-js';
import { supabase } from '../../lib/supabase';
import { authRedirectUrl, clearAuthCallback } from '../../lib/authCallback';
import { isExistingAccountError, mapEmailRequestError, mapSignUpError, mapUpdatePasswordError, type AuthErrorLike } from '../../lib/authForms';

/**
 * Autenticación con Supabase Auth.
 *
 * Reglas:
 * - El correo SIEMPRE sale de session.user.email (nunca de una tabla propia).
 * - La condición de administrador SOLO se obtiene del servidor mediante
 *   rpc('current_user_is_admin'), que consulta private.admins con SECURITY DEFINER.
 *   No se confía en roles del frontend, en localStorage ni en user_metadata.
 * - Dentro de onAuthStateChange no se hace await de llamadas a Supabase
 *   (recomendación oficial para evitar bloqueos); las consultas dependientes
 *   se lanzan en un efecto aparte.
 */

/** Clave heredada del login antiguo (tabla public.users). Ya no se usa. */
export const LEGACY_USER_STORAGE_KEY = 'joyasMeliaUser';

export type AdminStatus = 'unknown' | 'checking' | 'admin' | 'not_admin' | 'error';

export type Profile = {
  name: string | null;
  phone: string | null;
};

export type AuthActionResult = { ok: true } | { ok: false; message: string };
export type SignInResult = AuthActionResult;

export type AuthContextValue = {
  /** true mientras se recupera la sesión inicial. */
  initializing: boolean;
  session: Session | null;
  user: AuthUser | null;
  email: string | null;
  profile: Profile | null;
  adminStatus: AdminStatus;
  isAdmin: boolean;
  /** Último error de sesión/conexión/verificación (mensaje para el usuario). */
  error: string | null;
  signIn: (email: string, password: string) => Promise<SignInResult>;
  /** Alta de cliente. ok también si el correo ya existía (no se revela). */
  signUp: (data: { name: string; email: string; password: string }) => Promise<AuthActionResult>;
  resendConfirmation: (email: string) => Promise<AuthActionResult>;
  /** Pide el enlace de recuperación. La respuesta no indica si el correo está registrado. */
  requestPasswordReset: (email: string) => Promise<AuthActionResult>;
  /** Cambia la contraseña de la sesión abierta con el enlace de recuperación. */
  updatePassword: (password: string) => Promise<{ ok: true } | { ok: false; message: string; expired: boolean }>;
  signOut: () => Promise<void>;
  /** Reintenta recuperar la sesión y la verificación de administrador. */
  retry: () => Promise<void>;
  updateProfile: (changes: { name: string; phone: string }) => Promise<{ ok: true } | { ok: false; message: string }>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

const NETWORK_ERROR_MESSAGE = 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.';

export function mapSignInError(error: AuthError | Error): string {
  const code = (error as AuthError).code;
  const status = (error as AuthError).status;
  // También llega con status 400: se comprueba antes que las credenciales.
  if (code === 'email_not_confirmed') {
    return 'Debes confirmar tu correo antes de iniciar sesión.';
  }
  if (code === 'invalid_credentials' || status === 400) {
    return 'Correo o contraseña incorrectos.';
  }
  if (code === 'over_request_rate_limit' || status === 429) {
    return 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.';
  }
  if (error.name === 'AuthRetryableFetchError' || status === 0 || /fetch|network/i.test(error.message)) {
    return NETWORK_ERROR_MESSAGE;
  }
  return 'No se pudo iniciar sesión. Inténtalo de nuevo.';
}

async function requestEmail(send: () => Promise<{ error: AuthErrorLike | null }>): Promise<AuthActionResult> {
  let failure: AuthErrorLike | null;
  try {
    failure = (await send()).error;
  } catch (e) {
    failure = e as AuthErrorLike;
  }
  const message = failure && mapEmailRequestError(failure);
  return message ? { ok: false, message } : { ok: true };
}

function removeLegacyUser() {
  try {
    localStorage.removeItem(LEGACY_USER_STORAGE_KEY);
  } catch {
    // localStorage puede no estar disponible (modo privado); no es crítico.
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [initializing, setInitializing] = useState(true);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [adminStatus, setAdminStatus] = useState<AdminStatus>('unknown');
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  const userId = session?.user.id ?? null;
  const requestSeq = useRef(0);

  // 1) Recuperación de sesión + suscripción a cambios.
  useEffect(() => {
    removeLegacyUser();
    let active = true;

    supabase.auth
      .getSession()
      .then(({ data, error: sessionError }) => {
        if (!active) return;
        if (sessionError) {
          setError('No se pudo recuperar la sesión. Vuelve a iniciar sesión.');
          setSession(null);
        } else {
          setSession(data.session);
        }
      })
      .catch(() => {
        if (!active) return;
        setError(NETWORK_ERROR_MESSAGE);
        setSession(null);
      })
      .finally(() => {
        if (active) setInitializing(false);
      });

    const { data: subscription } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      // Sin await aquí: solo se actualiza el estado.
      setSession(nextSession);
      if (!nextSession) {
        setProfile(null);
        setAdminStatus('unknown');
      }
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  // 2) Verificación de administrador y perfil, por usuario (no por refresco de token).
  useEffect(() => {
    if (!userId) {
      requestSeq.current++; // invalida respuestas pendientes de un usuario anterior
      setProfile(null);
      setAdminStatus('unknown');
      return;
    }

    const seq = ++requestSeq.current;
    setAdminStatus('checking');

    (async () => {
      try {
        const { data, error: rpcError } = await supabase.rpc('current_user_is_admin');
        if (seq !== requestSeq.current) return;
        if (rpcError) {
          setAdminStatus('error');
          setError('No se pudo verificar los permisos de administrador.');
        } else {
          setAdminStatus(data === true ? 'admin' : 'not_admin');
          setError(null);
        }
      } catch {
        if (seq !== requestSeq.current) return;
        setAdminStatus('error');
        setError(NETWORK_ERROR_MESSAGE);
      }

      try {
        const { data, error: profileError } = await supabase
          .from('profiles')
          .select('name, phone')
          .eq('id', userId)
          .maybeSingle();
        if (seq !== requestSeq.current) return;
        // Un perfil ausente o ilegible no bloquea la sesión: solo se muestra sin nombre.
        setProfile(profileError || !data ? null : { name: data.name ?? null, phone: data.phone ?? null });
      } catch {
        if (seq !== requestSeq.current) return;
        setProfile(null);
      }
    })();
  }, [userId, reloadToken]);

  const signIn = useCallback(async (email: string, password: string): Promise<SignInResult> => {
    setError(null);
    try {
      const { error: signInError } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (signInError) {
        return { ok: false, message: mapSignInError(signInError) };
      }
      return { ok: true };
    } catch (e) {
      return { ok: false, message: mapSignInError(e instanceof Error ? e : new Error(String(e))) };
    }
  }, []);

  const signUp = useCallback<AuthContextValue['signUp']>(async ({ name, email, password }) => {
    try {
      const { error: signUpError } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        // Solo el nombre: el trigger del servidor crea el perfil y nunca lee un rol de aquí.
        options: { data: { name: name.trim() }, emailRedirectTo: authRedirectUrl('confirm') },
      });
      if (signUpError && !isExistingAccountError(signUpError)) return { ok: false, message: mapSignUpError(signUpError) };
      return { ok: true };
    } catch (e) {
      return { ok: false, message: mapSignUpError(e as AuthErrorLike) };
    }
  }, []);

  const resendConfirmation = useCallback((email: string) => requestEmail(() =>
    supabase.auth.resend({ type: 'signup', email: email.trim(), options: { emailRedirectTo: authRedirectUrl('confirm') } })
  ), []);

  const requestPasswordReset = useCallback((email: string) => requestEmail(() =>
    supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: authRedirectUrl('recovery') })
  ), []);

  const updatePassword = useCallback<AuthContextValue['updatePassword']>(async (password) => {
    try {
      const { error: updateError } = await supabase.auth.updateUser({ password });
      return updateError ? { ok: false, ...mapUpdatePasswordError(updateError) } : { ok: true };
    } catch (e) {
      return { ok: false, ...mapUpdatePasswordError(e as AuthErrorLike) };
    }
  }, []);

  const signOut = useCallback(async () => {
    try {
      await supabase.auth.signOut();
    } catch {
      // Aunque falle la llamada remota, se limpia el estado local.
    }
    removeLegacyUser();
    clearAuthCallback();
    setSession(null);
    setProfile(null);
    setAdminStatus('unknown');
    setError(null);
  }, []);

  const retry = useCallback(async () => {
    setError(null);
    try {
      const { data, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) {
        setError('No se pudo recuperar la sesión. Vuelve a iniciar sesión.');
        setSession(null);
        return;
      }
      setSession(data.session);
      setReloadToken((n) => n + 1);
    } catch {
      setError(NETWORK_ERROR_MESSAGE);
    }
  }, []);

  const updateProfile = useCallback<AuthContextValue['updateProfile']>(
    async ({ name, phone }) => {
      if (!userId) return { ok: false, message: 'No hay una sesión activa.' };
      // authenticated solo tiene UPDATE sobre (name, phone) y la política profiles_update_own.
      const { error: updateError } = await supabase
        .from('profiles')
        .update({ name: name.trim() || null, phone: phone.trim() || null })
        .eq('id', userId);
      if (updateError) {
        return { ok: false, message: 'No se pudo guardar el perfil.' };
      }
      setProfile({ name: name.trim() || null, phone: phone.trim() || null });
      return { ok: true };
    },
    [userId]
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      initializing,
      session,
      user: session?.user ?? null,
      email: session?.user.email ?? null,
      profile,
      adminStatus,
      isAdmin: adminStatus === 'admin',
      error,
      signIn,
      signUp,
      resendConfirmation,
      requestPasswordReset,
      updatePassword,
      signOut,
      retry,
      updateProfile,
    }),
    [initializing, session, profile, adminStatus, error, signIn, signUp, resendConfirmation, requestPasswordReset, updatePassword, signOut, retry, updateProfile]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth debe usarse dentro de AuthProvider');
  }
  return ctx;
}
