import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { useAuth } from './AuthContext';
import {
  favoritesKey,
  GUEST_FAVORITES_KEY,
  mergeFavorites,
  parseFavorites,
  readFavorites,
  serializeFavorites,
  toggleFavoriteEntry,
  writeFavorites,
  type FavoriteEntry,
} from '../../lib/favorites';
import { addRemoteFavorites, fetchRemoteFavorites, FAVORITES_REMOTE_ENABLED, removeRemoteFavorite } from '../../lib/favoritesApi';

type FavoritesContextValue = {
  /** Identificadores en orden: el marcado más recientemente primero. */
  favoriteIds: string[];
  count: number;
  /** false mientras se recupera la sesión (el estado guardado aún no se conoce). */
  ready: boolean;
  isFavorite: (productId: string) => boolean;
  /** Añade o quita el producto. Devuelve true si quedó guardado. */
  toggleFavorite: (productId: string) => boolean;
};

const FavoritesContext = createContext<FavoritesContextValue | undefined>(undefined);

/** Lista de favoritos del dueño actual: la clave (invitado o cuenta) viaja junto a sus datos. */
type Owned = { key: string; userId: string | null; entries: FavoriteEntry[] };

/**
 * Carga la lista del dueño. Al entrar en una cuenta, los favoritos de invitado se
 * fusionan con los de la cuenta y la lista de invitado se vacía (no pasan a otra cuenta).
 */
function loadOwned(userId: string | null): Owned {
  const key = favoritesKey(userId);
  let entries = readFavorites(key);
  if (userId) {
    const guest = readFavorites(GUEST_FAVORITES_KEY);
    if (guest.length > 0) {
      entries = mergeFavorites(entries, guest);
      writeFavorites(key, entries);
      writeFavorites(GUEST_FAVORITES_KEY, []);
    }
  }
  return { key, userId, entries };
}

let lastStamp = 0;
/** Marca de tiempo estrictamente creciente (dos toques en el mismo milisegundo no empatan). */
function stamp(): number {
  lastStamp = Math.max(Date.now(), lastStamp + 1);
  return lastStamp;
}

type ProviderProps = {
  /** Cuenta con sesión, o null para visitante. */
  userId: string | null;
  /** true mientras se recupera la sesión: aún no se sabe de quién son los favoritos. */
  initializing?: boolean;
  children: ReactNode;
};

export function FavoritesProvider({ userId, initializing = false, children }: ProviderProps) {
  const [owned, setOwned] = useState<Owned | null>(null);
  const ownedRef = useRef<Owned | null>(null);
  ownedRef.current = owned;

  // Cambio de dueño (inicio de sesión, cierre de sesión o cambio de cuenta).
  useEffect(() => {
    if (initializing) return;
    const next = loadOwned(userId);
    setOwned(next);
    if (!FAVORITES_REMOTE_ENABLED || !userId) return;
    // Copia en la cuenta (propuesta H1). Se une con la local sin perder ninguno.
    let cancelled = false;
    void (async () => {
      const remote = await fetchRemoteFavorites();
      if (cancelled) return;
      if (!remote.ok) {
        toast.error(remote.message);
        return;
      }
      const remoteIds = new Set(remote.value.map((e) => e.id));
      const current = ownedRef.current?.key === next.key ? ownedRef.current.entries : next.entries;
      const merged = mergeFavorites(current, remote.value);
      setOwned({ ...next, entries: merged });
      const pending = current.filter((e) => !remoteIds.has(e.id));
      const pushed = await addRemoteFavorites(userId, pending);
      if (!pushed.ok && !cancelled) toast.error(pushed.message);
    })();
    return () => {
      cancelled = true;
    };
  }, [userId, initializing]);

  // Persistencia: cada lista se guarda en su propia clave.
  useEffect(() => {
    if (!owned) return;
    try {
      const serialized = serializeFavorites(owned.entries);
      const stored = localStorage.getItem(owned.key);
      if (owned.entries.length === 0 ? stored !== null : stored !== serialized) writeFavorites(owned.key, owned.entries);
    } catch {
      /* no crítico */
    }
  }, [owned]);

  // Otra pestaña del mismo navegador cambió la lista de este dueño.
  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      const cur = ownedRef.current;
      if (!cur || e.key !== cur.key) return;
      setOwned({ ...cur, entries: parseFavorites(e.newValue) });
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const toggleFavorite = useCallback((productId: string) => {
    const cur = ownedRef.current ?? loadOwned(null);
    const { entries, added } = toggleFavoriteEntry(cur.entries, productId, stamp());
    const next = { ...cur, entries };
    ownedRef.current = next;
    setOwned(next);
    if (FAVORITES_REMOTE_ENABLED && cur.userId) {
      const uid = cur.userId;
      void (added ? addRemoteFavorites(uid, [{ id: productId, addedAt: Date.now() }]) : removeRemoteFavorite(uid, productId)).then(
        (r) => !r.ok && toast.error(r.message)
      );
    }
    return added;
  }, []);

  const value = useMemo<FavoritesContextValue>(() => {
    const entries = owned?.entries ?? [];
    const ids = entries.map((e) => e.id);
    const set = new Set(ids);
    return {
      favoriteIds: ids,
      count: ids.length,
      ready: owned !== null,
      isFavorite: (id) => set.has(id),
      toggleFavorite,
    };
  }, [owned, toggleFavorite]);

  return <FavoritesContext.Provider value={value}>{children}</FavoritesContext.Provider>;
}

/** Favoritos del usuario de la sesión actual (Supabase Auth). */
export function AccountFavoritesProvider({ children }: { children: ReactNode }) {
  const { session, initializing } = useAuth();
  return (
    <FavoritesProvider userId={session?.user?.id ?? null} initializing={initializing}>
      {children}
    </FavoritesProvider>
  );
}

export function useFavorites(): FavoritesContextValue {
  const ctx = useContext(FavoritesContext);
  if (!ctx) throw new Error('useFavorites must be used within FavoritesProvider');
  return ctx;
}
