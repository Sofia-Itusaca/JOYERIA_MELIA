import { isAuthNetworkError, type AuthErrorLike } from './authForms';

/**
 * Dirección de entrega del cliente.
 *
 * Se guarda en los metadatos de su propia cuenta de Supabase Auth (user_metadata), que solo
 * puede modificar la sesión del dueño. `public.profiles` no tiene columna de dirección y
 * `public.direcciones` no concede permisos a los clientes: cuando se habilite esa tabla, basta
 * con cambiar aquí y en AuthContext.updateAddress. Es un dato de contacto, nunca un permiso.
 */
export type Address = { line: string; district: string; reference: string };

export const ADDRESS_METADATA_KEY = 'delivery_address';

// Los metadatos viajan en el token de sesión: se mantienen cortos.
export const ADDRESS_LIMITS = { line: 120, district: 60, reference: 120 } as const;

const clean = (value: unknown, max: number) =>
  typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '';

export function normalizeAddress(value: Partial<Record<keyof Address, unknown>>): Address {
  return {
    line: clean(value.line, ADDRESS_LIMITS.line),
    district: clean(value.district, ADDRESS_LIMITS.district),
    reference: clean(value.reference, ADDRESS_LIMITS.reference),
  };
}

export function validateAddressLine(value: string): string | null {
  return clean(value, ADDRESS_LIMITS.line).length < 5 ? 'Escribe la calle y el número.' : null;
}

export function validateDistrict(value: string): string | null {
  return clean(value, ADDRESS_LIMITS.district).length < 2 ? 'Escribe el distrito y la ciudad.' : null;
}

/** Opcional: solo se comprueba si se escribió algo. */
export function validatePhone(value: string): string | null {
  const phone = value.trim();
  if (!phone) return null;
  const digits = phone.replace(/\D/g, '');
  return /^[+\d\s()-]+$/.test(phone) && digits.length >= 6 && digits.length <= 15 ? null : 'Revisa el teléfono: no parece válido.';
}

/** Dirección guardada en la cuenta, o null si no hay ninguna completa. */
export function readAddress(metadata: Record<string, unknown> | null | undefined): Address | null {
  const stored = metadata?.[ADDRESS_METADATA_KEY];
  if (!stored || typeof stored !== 'object') return null;
  const address = normalizeAddress(stored as Record<string, unknown>);
  return validateAddressLine(address.line) || validateDistrict(address.district) ? null : address;
}

export function formatAddress(address: Address | null): string {
  if (!address) return '';
  return `${address.line}, ${address.district}${address.reference ? ` (Ref.: ${address.reference})` : ''}`;
}

export function mapAddressError(e: AuthErrorLike): string {
  if (isAuthNetworkError(e)) return 'No se pudo conectar con el servidor. Revisa tu conexión e inténtalo de nuevo.';
  if (e.name === 'AuthSessionMissingError' || e.status === 401 || e.status === 403) return 'Tu sesión ha caducado. Inicia sesión de nuevo.';
  if (e.status === 429) return 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.';
  return 'No se pudo guardar la dirección. Inténtalo de nuevo.';
}
