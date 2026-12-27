import { vi } from 'vitest';

/**
 * Doble de prueba del cliente Supabase. NO contacta con ningún servidor.
 * Emula: persistencia de sesión (como el almacenamiento de supabase-js),
 * signInWithPassword, signOut, onAuthStateChange, rpc('current_user_is_admin'),
 * las operaciones de cuenta (signUp, resend, resetPasswordForEmail, updateUser)
 * y la lectura de public.profiles.
 */
export type FakeSession = { access_token: string; user: { id: string; email: string; user_metadata?: Record<string, unknown> } };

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
    /** Fila de public.profiles del usuario, y las escrituras recibidas. */
    profile: { name: 'Nombre de prueba', phone: null } as { name: string | null; phone: string | null },
    profileUpdates: [] as Array<{ changes: Record<string, unknown>; filter: unknown[] }>,
    /** Error que devuelve la próxima operación de cuenta (signUp, resend, reset, updateUser). */
    accountError: null as null | { code?: string; status?: number; name?: string; message: string },
  };

  const emit = (event: string, session: FakeSession | null) => {
    state.listeners.forEach((l) => l(event, session));
  };

  const accountFor = (session: FakeSession | null) =>
    session ? state.accounts.find((a) => a.id === session.user.id) ?? null : null;

  const accountCall = async () => ({ data: { user: null, session: null }, error: state.accountError });

  const auth = {
    initialize: vi.fn(async () => ({ error: null as null | { name: string; message: string } })),
    signUp: vi.fn(async (_credentials: unknown) => accountCall()),
    resend: vi.fn(async (_credentials: unknown) => accountCall()),
    resetPasswordForEmail: vi.fn(async (_email: string, _options?: unknown) => accountCall()),
    // Como el servidor: los metadatos se fusionan en el usuario de la sesión y en ningún otro.
    updateUser: vi.fn(async (attributes: { password?: string; data?: Record<string, unknown> }) => {
      if (state.accountError || !attributes.data || !state.persisted) return accountCall();
      const { user } = state.persisted;
      const session = { ...state.persisted, user: { ...user, user_metadata: { ...user.user_metadata, ...attributes.data } } };
      state.persisted = session;
      emit('USER_UPDATED', session);
      return { data: { user: session.user, session: null }, error: null };
    }),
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
    let changes: Record<string, unknown> | null = null;
    let filter: unknown[] = [];
    const builder = {
      select: vi.fn(() => builder),
      eq: vi.fn((...args: unknown[]) => { filter = args; return builder; }),
      update: vi.fn((values: Record<string, unknown>) => { changes = values; return builder; }),
      maybeSingle: vi.fn(async () => {
        if (table !== 'profiles') return { data: null, error: { message: 'tabla no disponible en el doble' } };
        return { data: state.profile, error: null };
      }),
      then: (resolve: (v: unknown) => void) => {
        if (changes) {
          state.profileUpdates.push({ changes, filter });
          state.profile = { ...state.profile, ...changes };
        }
        resolve({ data: null, error: null });
      },
    };
    return builder;
  });

  return { client: { auth, rpc, from }, state, emit };
}
