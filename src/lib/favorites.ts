/**
 * Favoritos («Me gustan»): almacenamiento local por usuario.
 *
 * Solo se guardan identificadores de producto y la fecha en que se marcaron.
 * Nada de precios, nombres ni datos personales.
 *
 * - Visitante sin sesión: lista «invitado» (clave `joyasMeliaFavorites:guest`).
 * - Cuenta: lista propia por id de usuario (`joyasMeliaFavorites:user:<id>`), de modo que
 *   dos cuentas en el mismo navegador nunca comparten favoritos.
 * - Al iniciar sesión, los favoritos de invitado se fusionan con los de la cuenta
 *   (sin duplicados) y la lista de invitado se vacía.
 *
 * La copia en la cuenta de Supabase (entre dispositivos) depende de la propuesta H1
 * (tabla user_favorites), todavía NO aplicada: ver src/lib/favoritesApi.ts.
 */

export type FavoriteEntry = { id: string; addedAt: number };

export const FAVORITES_PREFIX = 'joyasMeliaFavorites:';
export const GUEST_FAVORITES_KEY = `${FAVORITES_PREFIX}guest`;

export function favoritesKey(userId: string | null | undefined): string {
  return userId ? `${FAVORITES_PREFIX}user:${userId}` : GUEST_FAVORITES_KEY;
}

/** Ordena de más reciente a más antiguo y elimina duplicados (se conserva la marca más reciente). */
export function normalizeFavorites(entries: readonly FavoriteEntry[]): FavoriteEntry[] {
  const byId = new Map<string, FavoriteEntry>();
  for (const e of entries) {
    const prev = byId.get(e.id);
    if (!prev || e.addedAt > prev.addedAt) byId.set(e.id, e);
  }
  return [...byId.values()].sort((a, b) => b.addedAt - a.addedAt);
}

export function parseFavorites(raw: string | null): FavoriteEntry[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    const list = (parsed as { items?: unknown })?.items;
    if (!Array.isArray(list)) return [];
    return normalizeFavorites(
      list
        .filter((e): e is FavoriteEntry => !!e && typeof e.id === 'string' && e.id.length > 0 && e.id.length <= 64)
        .map((e) => ({ id: e.id, addedAt: Number.isFinite(e.addedAt) ? Number(e.addedAt) : 0 }))
    );
  } catch {
    return [];
  }
}

export function serializeFavorites(entries: readonly FavoriteEntry[]): string {
  return JSON.stringify({ v: 1, items: entries.map(({ id, addedAt }) => ({ id, addedAt })) });
}

export function readFavorites(key: string): FavoriteEntry[] {
  try {
    return parseFavorites(localStorage.getItem(key));
  } catch {
    // localStorage no disponible (modo privado estricto): los favoritos viven solo en memoria.
    return [];
  }
}

export function writeFavorites(key: string, entries: readonly FavoriteEntry[]): void {
  try {
    if (entries.length === 0) localStorage.removeItem(key);
    else localStorage.setItem(key, serializeFavorites(entries));
  } catch {
    /* no crítico */
  }
}

/** Une dos listas sin duplicados ni pérdidas. */
export function mergeFavorites(a: readonly FavoriteEntry[], b: readonly FavoriteEntry[]): FavoriteEntry[] {
  return normalizeFavorites([...a, ...b]);
}

/** Añade o quita un producto. Devuelve la lista nueva y si quedó marcado. */
export function toggleFavoriteEntry(
  entries: readonly FavoriteEntry[],
  id: string,
  now: number
): { entries: FavoriteEntry[]; added: boolean } {
  if (entries.some((e) => e.id === id)) return { entries: entries.filter((e) => e.id !== id), added: false };
  return { entries: [{ id, addedAt: now }, ...entries], added: true };
}
