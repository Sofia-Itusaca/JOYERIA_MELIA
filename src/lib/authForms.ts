/**
 * Validación y mensajes de los formularios de cuenta (registro y contraseña).
 * Los mensajes nunca incluyen el texto original de Supabase ni confirman si un
 * correo está registrado.
 */
export const PASSWORD_MIN = 8;
/** Supabase Auth (bcrypt) no admite más de 72 bytes. */
const PASSWORD_MAX_BYTES = 72;
const NAME_MAX = 80;

export const PASSWORD_HINT = `Mínimo ${PASSWORD_MIN} caracteres, con al menos una letra y un número.`;

export function validateName(name: string): string | null {
  const value = name.trim();
  if (!value) return 'Escribe tu nombre.';
  if (value.length > NAME_MAX) return `El nombre no puede superar los ${NAME_MAX} caracteres.`;
  return null;
}

export function validateEmail(email: string): string | null {
  const value = email.trim();
  if (!value) return 'Escribe tu correo electrónico.';
  if (value.length > 254 || !/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(value)) return 'Escribe un correo válido, por ejemplo tu@email.com.';
  return null;
}

export function validatePassword(password: string): string | null {
  if (!password) return 'Escribe una contraseña.';
  if (password.length < PASSWORD_MIN) return `La contraseña debe tener al menos ${PASSWORD_MIN} caracteres.`;
  if (new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES) return 'La contraseña es demasiado larga.';
  if (!/\p{L}/u.test(password) || !/\d/.test(password)) return 'La contraseña debe incluir al menos una letra y un número.';
  return null;
}

export function validateRepeat(password: string, repeat: string): string | null {
  if (!repeat) return 'Repite la contraseña.';
  return password === repeat ? null : 'Las contraseñas no coinciden.';
}

export type AuthErrorLike = { code?: string; status?: number; name?: string; message?: string };

const NETWORK = 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.';
const RATE_LIMIT = 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.';
const WEAK = `La contraseña no es lo bastante segura. ${PASSWORD_HINT} Evita contraseñas comunes.`;

export function isAuthNetworkError(e: AuthErrorLike): boolean {
  return e.name === 'AuthRetryableFetchError' || e.name === 'TypeError' || /failed to fetch|networkerror|load failed/i.test(e.message ?? '');
}

/** El correo ya existe: la interfaz responde igual que en un alta normal. */
export function isExistingAccountError(e: AuthErrorLike): boolean {
  return e.code === 'user_already_exists' || e.code === 'email_exists';
}

export function mapSignUpError(e: AuthErrorLike): string {
  if (isAuthNetworkError(e)) return NETWORK;
  switch (e.code) {
    case 'signup_disabled':
    case 'email_provider_disabled':
      return 'El registro de nuevas cuentas todavía no está habilitado. Inténtalo más adelante.';
    case 'weak_password':
      return WEAK;
    case 'email_address_invalid':
    case 'validation_failed':
      return 'Revisa el correo: no parece válido.';
    case 'email_address_not_authorized':
      return 'Ahora mismo no podemos enviar el correo de confirmación. Inténtalo más adelante.';
  }
  if (e.status === 429) return RATE_LIMIT;
  return 'No se pudo crear la cuenta. Inténtalo de nuevo en unos minutos.';
}

/**
 * Peticiones de correo (recuperar contraseña, reenviar confirmación): solo se avisa de los
 * fallos que no dependen de la cuenta. El resto (límite por correo, fallo de envío…) solo
 * ocurre si el correo está registrado, y mostrarlo lo delataría: devuelve null (respuesta neutral).
 */
export function mapEmailRequestError(e: AuthErrorLike): string | null {
  if (isAuthNetworkError(e)) return NETWORK;
  if (e.code === 'over_request_rate_limit') return RATE_LIMIT;
  return null;
}

export function mapUpdatePasswordError(e: AuthErrorLike): { message: string; expired: boolean } {
  if (isAuthNetworkError(e)) return { message: NETWORK, expired: false };
  if (e.code === 'same_password') return { message: 'La nueva contraseña debe ser distinta de la anterior.', expired: false };
  if (e.code === 'weak_password') return { message: WEAK, expired: false };
  if (e.status === 429) return { message: RATE_LIMIT, expired: false };
  if (e.name === 'AuthSessionMissingError' || e.status === 401 || e.status === 403) {
    return { message: 'El enlace ha caducado. Solicita uno nuevo.', expired: true };
  }
  return { message: 'No se pudo cambiar la contraseña. Inténtalo de nuevo.', expired: false };
}
