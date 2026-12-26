import { supabase } from './supabase';
import type { FavoriteEntry } from './favorites';

/**
 * Copia de los favoritos en la cuenta (Supabase), para conservarlos entre dispositivos.
 *
 * DESACTIVADO: depende de la tabla public.user_favorites de la propuesta
 * supabase/propuestas/H1-favoritos-cuenta.PROPUESTA-NO-EJECUTADA.sql, que todavía no se ha
 * aplicado. Mientras sea `false`, los favoritos de cada cuenta se guardan solo en este
 * navegador (separados por usuario) y este módulo no hace ninguna llamada.
 *
 * Tras aplicar H1 y comprobarla, basta con cambiarlo a `true`.
 */
export const FAVORITES_REMOTE_ENABLED = false;

const TABLE = 'user_favorites';

type Row = { product_id: string; created_at: string | null };

export type RemoteResult<T> = { ok: true; value: T } | { ok: false; message: string };

const FAIL = 'No se pudieron sincronizar tus favoritos con tu cuenta. Se conservan en este dispositivo.';

/** Favoritos de la cuenta con sesión (RLS: cada usuario solo ve los suyos). */
export async function fetchRemoteFavorites(): Promise<RemoteResult<FavoriteEntry[]>> {
  const { data, error } = await supabase.from(TABLE).select('product_id, created_at');
  if (error || !Array.isArray(data)) return { ok: false, message: FAIL };
  return {
    ok: true,
    value: (data as Row[]).map((r) => ({ id: r.product_id, addedAt: r.created_at ? Date.parse(r.created_at) || 0 : 0 })),
  };
}

/** Añade varios favoritos; los que ya existen se ignoran (clave primaria user_id + product_id). */
export async function addRemoteFavorites(userId: string, entries: readonly FavoriteEntry[]): Promise<RemoteResult<null>> {
  if (entries.length === 0) return { ok: true, value: null };
  const rows = entries.map((e) => ({ user_id: userId, product_id: e.id, created_at: new Date(e.addedAt || Date.now()).toISOString() }));
  const { error } = await supabase.from(TABLE).upsert(rows, { onConflict: 'user_id,product_id', ignoreDuplicates: true });
  return error ? { ok: false, message: FAIL } : { ok: true, value: null };
}

export async function removeRemoteFavorite(userId: string, productId: string): Promise<RemoteResult<null>> {
  const { error } = await supabase.from(TABLE).delete().eq('user_id', userId).eq('product_id', productId);
  return error ? { ok: false, message: FAIL } : { ok: true, value: null };
}
