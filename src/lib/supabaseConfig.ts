/**
 * Lectura y validación de la configuración pública de Supabase.
 *
 * Solo se leen variables VITE_* (públicas por diseño). La clave service_role o
 * cualquier clave secreta NUNCA debe llegar al navegador: si se detecta, se
 * rechaza la configuración en lugar de crear el cliente.
 */

export type SupabaseEnv = {
  VITE_SUPABASE_URL?: string;
  VITE_SUPABASE_PUBLISHABLE_KEY?: string;
  VITE_SUPABASE_ANON_KEY?: string;
};

export type SupabaseConfig =
  | { ok: true; url: string; key: string; keyKind: 'publishable' | 'legacy-anon' }
  | { ok: false; error: string };

function decodeJwtRole(token: string): string | null {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded));
    return typeof payload?.role === 'string' ? payload.role : null;
  } catch {
    return null;
  }
}

export function readSupabaseConfig(env: SupabaseEnv): SupabaseConfig {
  const url = env.VITE_SUPABASE_URL?.trim() ?? '';
  const publishable = env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim() ?? '';
  const legacyAnon = env.VITE_SUPABASE_ANON_KEY?.trim() ?? '';

  if (!url) {
    return { ok: false, error: 'Falta la variable de entorno VITE_SUPABASE_URL.' };
  }
  if (!/^https:\/\/[^\s/]+/.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?/.test(url)) {
    return { ok: false, error: 'VITE_SUPABASE_URL no es una URL válida.' };
  }

  const key = publishable || legacyAnon;
  if (!key) {
    return {
      ok: false,
      error: 'Falta la clave pública: define VITE_SUPABASE_PUBLISHABLE_KEY (o, temporalmente, VITE_SUPABASE_ANON_KEY).',
    };
  }

  if (key.startsWith('sb_secret_') || decodeJwtRole(key) === 'service_role') {
    return {
      ok: false,
      error: 'La clave configurada es SECRETA (service_role / sb_secret_). Nunca debe usarse en el navegador.',
    };
  }

  return { ok: true, url, key, keyKind: publishable ? 'publishable' : 'legacy-anon' };
}
