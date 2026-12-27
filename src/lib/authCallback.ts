import type { SupabaseClient } from '@supabase/supabase-js';
import { isAuthNetworkError } from './authForms';

/**
 * Regreso desde los enlaces de correo de Supabase Auth (PKCE).
 *
 * El enlace vuelve a `/?auth=confirm|recovery&code=…` (o con `error_code`). La app usa
 * HashRouter y Supabase escribe los errores en el fragmento, así que la URL se interpreta
 * UNA vez, antes de crear el router y el cliente (ver main.tsx):
 *  1. captureAuthCallback() lee los parámetros y lleva a la pantalla correspondiente.
 *  2. supabase-js canjea el `code` al inicializarse (detectSessionInUrl).
 *  3. resolveAuthCallback() indica cómo terminó ese canje.
 * Aquí no se guardan códigos ni tokens, ni se muestra el texto de error de la URL.
 */
export type AuthFlow = 'confirm' | 'recovery';

export type AuthOutcome = {
  flow: AuthFlow | null;
  /**
   * session: canje correcto, hay sesión. signin: el enlace se procesó sin sesión en este navegador.
   * expired: enlace inválido, usado o caducado. error: fallo temporal (red).
   */
  status: 'session' | 'signin' | 'expired' | 'error';
};

export const CONFIRM_PATH = '/confirmar-cuenta';
export const RECOVERY_PATH = '/restablecer-contrasena';

/** Marca (no es un token) de que la sesión de esta pestaña viene de un enlace de recuperación. */
const RECOVERY_KEY = 'joyasMeliaRecovery';

const CALLBACK_PARAMS = [
  'auth', 'code', 'error', 'error_code', 'error_description', 'sb',
  'access_token', 'refresh_token', 'expires_in', 'expires_at', 'token_type', 'type', 'provider_token', 'provider_refresh_token',
];

type Pending = { flow: AuthFlow | null; kind: 'code' | 'tokens' | 'error' };

let pending: Pending | null = null;
let resolution: Promise<AuthOutcome | null> | null = null;

/** URL de regreso que se envía a Supabase. Debe estar en Authentication → URL Configuration → Redirect URLs. */
export function authRedirectUrl(flow: AuthFlow): string {
  const url = new URL(import.meta.env.BASE_URL, window.location.origin);
  url.searchParams.set('auth', flow);
  return url.toString();
}

export function captureAuthCallback(): void {
  pending = null;
  resolution = null;

  const url = new URL(window.location.href);
  // Un fragmento «#/ruta» es del router; cualquier otro puede traer la respuesta de Supabase.
  const fragment = new URLSearchParams(url.hash.startsWith('#/') ? '' : url.hash.slice(1));
  const read = (key: string) => url.searchParams.get(key) ?? fragment.get(key);

  const marker = url.searchParams.get('auth');
  const flow: AuthFlow | null = marker === 'confirm' || marker === 'recovery' ? marker : null;
  const hasError = !!(read('error') || read('error_code') || read('error_description'));
  const hasTokens = fragment.has('access_token');
  const code = url.searchParams.get('code');

  if (!flow && !hasError && !hasTokens) return;

  // Marca sin code, error ni tokens: no hay nada que canjear, se trata como enlace inválido.
  pending = { flow, kind: hasError ? 'error' : hasTokens ? 'tokens' : code ? 'code' : 'error' };

  for (const key of CALLBACK_PARAMS) url.searchParams.delete(key);
  // El code se deja en la URL solo hasta que supabase-js lo canjea.
  if (pending.kind === 'code') url.searchParams.set('code', code!);
  url.hash = flow === 'recovery' ? RECOVERY_PATH : CONFIRM_PATH;
  window.history.replaceState(window.history.state, '', url.toString());
}

function takeCodeFromUrl(): boolean {
  const url = new URL(window.location.href);
  if (!url.searchParams.has('code')) return false;
  url.searchParams.delete('code');
  window.history.replaceState(window.history.state, '', url.toString());
  return true;
}

async function resolve(client: SupabaseClient, { flow, kind }: Pending): Promise<AuthOutcome> {
  if (kind === 'error') return { flow, status: 'expired' };
  // Sin sesión en este navegador: la confirmación ya la hizo el servidor; la recuperación no puede seguir.
  const withoutSession = flow === 'recovery' ? 'expired' : 'signin';
  if (kind === 'tokens') return { flow, status: withoutSession };

  try {
    const { error } = await client.auth.initialize();
    // supabase-js retira el code solo si lo canjeó. Si sigue ahí, se abrió en otro navegador
    // (falta el verificador) y una sesión previa NO debe tomarse por la del enlace.
    const notExchanged = takeCodeFromUrl();
    if (error) return { flow, status: isAuthNetworkError(error) ? 'error' : withoutSession };
    if (notExchanged) return { flow, status: withoutSession };

    const { data } = await client.auth.getSession();
    if (!data.session) return { flow, status: withoutSession };
    if (flow === 'recovery') setRecoveryUser(data.session.user.id);
    return { flow, status: 'session' };
  } catch {
    takeCodeFromUrl();
    return { flow, status: 'error' };
  }
}

/** Resultado del enlace con el que se abrió la app, o null si no se abrió desde un enlace. */
export function resolveAuthCallback(client: SupabaseClient): Promise<AuthOutcome | null> {
  resolution ??= pending ? resolve(client, pending) : Promise.resolve(null);
  return resolution;
}

function setRecoveryUser(userId: string) {
  try {
    sessionStorage.setItem(RECOVERY_KEY, userId);
  } catch {
    // Sin sessionStorage solo se pierde la posibilidad de recargar la pantalla.
  }
}

/** ¿La sesión de este usuario viene de un enlace de recuperación (también tras recargar)? */
export function isRecoverySession(userId: string | null | undefined): boolean {
  try {
    return !!userId && sessionStorage.getItem(RECOVERY_KEY) === userId;
  } catch {
    return false;
  }
}

/** Olvida el enlace ya usado (contraseña cambiada o sesión cerrada). */
export function clearAuthCallback(): void {
  pending = null;
  resolution = null;
  try {
    sessionStorage.removeItem(RECOVERY_KEY);
  } catch {
    // Nada que limpiar.
  }
}
