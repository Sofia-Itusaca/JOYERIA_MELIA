import { vi } from 'vitest';

/**
 * Doble de prueba del cliente Supabase. NO contacta con ningún servidor.
 * Emula: persistencia de sesión (como el almacenamiento de supabase-js),
 * signInWithPassword, signOut, onAuthStateChange, rpc('current_user_is_admin')
 * y la lectura de public.profiles.
 */
export type FakeSession = { access_token: string; user: { id: string; email: string } };

type Listener = (event: string, session: FakeSession | null) => void;

export type FakeAccount = { email: string; password: string; id: string; isAdmin: boolean };

export function createSupabaseMock() {
  const state = {
    accounts: [] as FakeAccount[],
    persisted: null as FakeSession | null,
    listeners: new Set<Listener>(),
    /** Fallos programados (se consumen en orden). */
    rpcFailures: [] as Array<'network' | 'error'>,
    getSessionFailure: null as null | 'error' | 'throw',
    signInNetworkFailure: false,
  };

  const emit = (event: string, session: FakeSession | null) => {
    state.listeners.forEach((l) => l(event, session));
  };

  const accountFor = (session: FakeSession | null) =>
    session ? state.accounts.find((a) => a.id === session.user.id) ?? null : null;

  const auth = {
    getSession: vi.fn(async () => {
      if (state.getSessionFailure === 'throw') throw new TypeError('Failed to fetch');
      if (state.getSessionFailure === 'error') {
        return { data: { session: null }, error: { name: 'AuthSessionMissingError', message: 'refresh failed', status: 400 } };
      }
      return { data: { session: state.persisted }, error: null };
    }),
    onAuthStateChange: vi.fn((cb: Listener) => {
      state.listeners.add(cb);
      return { data: { subscription: { unsubscribe: () => state.listeners.delete(cb) } } };
    }),
    signInWithPassword: vi.fn(async ({ email, password }: { email: string; password: string }) => {
      if (state.signInNetworkFailure) {
        return { data: { session: null, user: null }, error: { name: 'AuthRetryableFetchError', message: 'Failed to fetch', status: 0 } };
      }
      const account = state.accounts.find((a) => a.email === email && a.password === password);
      if (!account) {
        return {
          data: { session: null, user: null },
          error: { name: 'AuthApiError', code: 'invalid_credentials', message: 'Invalid login credentials', status: 400 },
        };
      }
      const session: FakeSession = { access_token: `token-${account.id}`, user: { id: account.id, email: account.email } };
      state.persisted = session;
      emit('SIGNED_IN', session);
      return { data: { session, user: session.user }, error: null };
    }),
    signOut: vi.fn(async () => {
      state.persisted = null;
      emit('SIGNED_OUT', null);
      return { error: null };
    }),
  };

  const rpc = vi.fn(async (fn: string) => {
    if (fn !== 'current_user_is_admin') {
      return { data: null, error: { message: `función no permitida en el doble: ${fn}` } };
    }
    const failure = state.rpcFailures.shift();
    if (failure === 'network') throw new TypeError('Failed to fetch');
    if (failure === 'error') return { data: null, error: { message: 'permission denied', code: '42501' } };
    // Igual que en el servidor: sin sesión -> false.
    return { data: accountFor(state.persisted)?.isAdmin === true, error: null };
  });

  const from = vi.fn((table: string) => {
    const builder = {
      select: vi.fn(() => builder),
      eq: vi.fn(() => builder),
      update: vi.fn(() => builder),
      maybeSingle: vi.fn(async () => {
        if (table !== 'profiles') return { data: null, error: { message: 'tabla no disponible en el doble' } };
        return { data: { name: 'Nombre de prueba', phone: null }, error: null };
      }),
      then: (resolve: (v: unknown) => void) => resolve({ data: null, error: null }),
    };
    return builder;
  });

  return { client: { auth, rpc, from }, state, emit };
}
