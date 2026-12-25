import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider, useNavigate } from 'react-router-dom';
import { createSupabaseMock } from '../../test/mockSupabase';

// El cliente real se sustituye por un doble: estos tests NO contactan con Supabase.
const mock = vi.hoisted(() => ({ current: null as ReturnType<typeof createSupabaseMock> | null }));
vi.mock('../../lib/supabase', () => ({
  get supabase() {
    return mock.current!.client;
  },
}));

import { AuthProvider, useAuth, LEGACY_USER_STORAGE_KEY } from '../context/AuthContext';
import { RequireAdmin } from './RequireAdmin';
import { LoginPage } from '../pages/LoginPage';

const ADMIN = { id: 'admin-uuid', email: 'admin@example.test', password: 'clave-admin-ficticia', isAdmin: true };
const CLIENT = { id: 'client-uuid', email: 'cliente@example.test', password: 'clave-cliente-ficticia', isAdmin: false };

function LogoutButton() {
  const { signOut, email } = useAuth();
  const navigate = useNavigate();
  return (
    <div>
      <span data-testid="session-email">{email ?? ''}</span>
      <button onClick={() => void signOut().then(() => navigate('/'))}>Salir</button>
    </div>
  );
}

function renderApp(initialPath: string) {
  const router = createMemoryRouter(
    [
      { path: '/', element: <div>INICIO TIENDA</div> },
      { path: '/login', element: <LoginPage /> },
      {
        element: <RequireAdmin />,
        children: [
          {
            path: '/admin',
            element: (
              <div>
                PANEL ADMIN
                <LogoutButton />
              </div>
            ),
          },
        ],
      },
    ],
    { initialEntries: [initialPath] }
  );
  const utils = render(
    <AuthProvider>
      <RouterProvider router={router} />
    </AuthProvider>
  );
  return { ...utils, router };
}

async function login(email: string, password: string) {
  const user = userEvent.setup();
  await user.type(await screen.findByLabelText('Email'), email);
  await user.type(screen.getByLabelText('Contraseña'), password);
  await user.click(screen.getByRole('button', { name: 'Iniciar Sesión' }));
}

beforeEach(() => {
  mock.current = createSupabaseMock();
  mock.current.state.accounts.push(ADMIN, CLIENT);
});

describe('Autenticación del administrador (cliente Supabase simulado)', () => {
  it('1. inicio de sesión correcto: el administrador entra y se redirige al panel', async () => {
    renderApp('/login');
    await login(ADMIN.email, ADMIN.password);

    expect(await screen.findByText('PANEL ADMIN')).toBeInTheDocument();
    expect(screen.getByTestId('session-email')).toHaveTextContent(ADMIN.email);
    expect(mock.current!.client.auth.signInWithPassword).toHaveBeenCalledWith({
      email: ADMIN.email,
      password: ADMIN.password,
    });
    expect(mock.current!.client.rpc).toHaveBeenCalledWith('current_user_is_admin');
    // Nunca se consulta la tabla antigua.
    expect(mock.current!.client.from).not.toHaveBeenCalledWith('users');
  });

  it('2. credenciales incorrectas: mensaje genérico y sin acceso', async () => {
    renderApp('/login');
    await login(ADMIN.email, 'contraseña-equivocada');

    expect(await screen.findByRole('alert')).toHaveTextContent('Correo o contraseña incorrectos.');
    expect(screen.queryByText('PANEL ADMIN')).not.toBeInTheDocument();
    expect(mock.current!.state.persisted).toBeNull();
    expect(mock.current!.client.from).not.toHaveBeenCalledWith('users');
  });

  it('3. persistencia: tras recargar, la sesión guardada se recupera sin volver a iniciar sesión', async () => {
    const first = renderApp('/login');
    await login(ADMIN.email, ADMIN.password);
    expect(await screen.findByText('PANEL ADMIN')).toBeInTheDocument();
    first.unmount(); // "recarga": se desmonta todo el árbol de React

    const signInCalls = mock.current!.client.auth.signInWithPassword.mock.calls.length;
    renderApp('/admin');
    expect(await screen.findByText('PANEL ADMIN')).toBeInTheDocument();
    expect(mock.current!.client.auth.getSession).toHaveBeenCalled();
    expect(mock.current!.client.auth.signInWithPassword.mock.calls.length).toBe(signInCalls);
  });

  it('4. cierre de sesión: se elimina la sesión y el panel vuelve a estar bloqueado', async () => {
    const { router } = renderApp('/login');
    await login(ADMIN.email, ADMIN.password);
    expect(await screen.findByText('PANEL ADMIN')).toBeInTheDocument();

    await userEvent.setup().click(screen.getByRole('button', { name: 'Salir' }));
    expect(await screen.findByText('INICIO TIENDA')).toBeInTheDocument();
    expect(mock.current!.client.auth.signOut).toHaveBeenCalled();
    expect(mock.current!.state.persisted).toBeNull();

    await router.navigate('/admin');
    expect(await screen.findByLabelText('Email')).toBeInTheDocument(); // redirigido a /login
    expect(screen.queryByText('PANEL ADMIN')).not.toBeInTheDocument();
  });

  it('5. un administrador con sesión accede directamente al panel', async () => {
    mock.current!.state.persisted = { access_token: 't', user: { id: ADMIN.id, email: ADMIN.email } };
    renderApp('/admin');
    expect(await screen.findByText('PANEL ADMIN')).toBeInTheDocument();
  });

  it('6. un usuario autenticado NO administrador queda bloqueado', async () => {
    renderApp('/login');
    await login(CLIENT.email, CLIENT.password);
    // Tras iniciar sesión se le envía a la tienda, no al panel.
    expect(await screen.findByText('INICIO TIENDA')).toBeInTheDocument();

    // Acceso directo por URL: bloqueado por la verificación del servidor.
    mock.current!.state.persisted = { access_token: 't', user: { id: CLIENT.id, email: CLIENT.email } };
    renderApp('/admin');
    expect(await screen.findByText('Acceso restringido')).toBeInTheDocument();
    expect(screen.queryByText('PANEL ADMIN')).not.toBeInTheDocument();
  });

  it('6b. un rol "admin" guardado en localStorage (sistema antiguo) no concede acceso y se elimina', async () => {
    localStorage.setItem(LEGACY_USER_STORAGE_KEY, JSON.stringify({ id: 'x', role: 'admin' }));
    renderApp('/admin');
    expect(await screen.findByLabelText('Email')).toBeInTheDocument();
    expect(screen.queryByText('PANEL ADMIN')).not.toBeInTheDocument();
    expect(localStorage.getItem(LEGACY_USER_STORAGE_KEY)).toBeNull();
  });

  it('6c. una sesión de no administrador con metadatos falsificados sigue bloqueada', async () => {
    mock.current!.state.persisted = {
      access_token: 't',
      user: { id: CLIENT.id, email: CLIENT.email, user_metadata: { role: 'admin' } } as never,
    };
    renderApp('/admin');
    expect(await screen.findByText('Acceso restringido')).toBeInTheDocument();
  });

  it('7. sin sesión: el panel redirige al inicio de sesión', async () => {
    renderApp('/admin');
    expect(await screen.findByLabelText('Email')).toBeInTheDocument();
    expect(screen.queryByText('PANEL ADMIN')).not.toBeInTheDocument();
    expect(mock.current!.client.rpc).not.toHaveBeenCalled();
  });

  it('8a. error de conexión al verificar permisos: no muestra el panel y permite reintentar', async () => {
    mock.current!.state.persisted = { access_token: 't', user: { id: ADMIN.id, email: ADMIN.email } };
    mock.current!.state.rpcFailures.push('network');
    renderApp('/admin');

    expect(await screen.findByText('No se pudo verificar el acceso')).toBeInTheDocument();
    expect(screen.queryByText('PANEL ADMIN')).not.toBeInTheDocument();

    await userEvent.setup().click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('PANEL ADMIN')).toBeInTheDocument();
  });

  it('8b. error del servidor en la verificación: falla cerrado (sin panel)', async () => {
    mock.current!.state.persisted = { access_token: 't', user: { id: ADMIN.id, email: ADMIN.email } };
    mock.current!.state.rpcFailures.push('error');
    renderApp('/admin');
    expect(await screen.findByText('No se pudo verificar el acceso')).toBeInTheDocument();
    expect(screen.queryByText('PANEL ADMIN')).not.toBeInTheDocument();
  });

  it('8c. sesión irrecuperable (refresco fallido): se trata como sin sesión', async () => {
    mock.current!.state.getSessionFailure = 'error';
    renderApp('/admin');
    expect(await screen.findByLabelText('Email')).toBeInTheDocument();
    expect(screen.queryByText('PANEL ADMIN')).not.toBeInTheDocument();
  });

  it('8d. sin red al recuperar la sesión: no se rompe la app y se bloquea el panel', async () => {
    mock.current!.state.getSessionFailure = 'throw';
    renderApp('/admin');
    expect(await screen.findByLabelText('Email')).toBeInTheDocument();
  });

  it('8e. sin red al iniciar sesión: mensaje de conexión, no de credenciales', async () => {
    mock.current!.state.signInNetworkFailure = true;
    renderApp('/login');
    await login(ADMIN.email, ADMIN.password);
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo conectar con el servidor');
  });

  it('el correo mostrado procede de session.user.email', async () => {
    mock.current!.state.persisted = { access_token: 't', user: { id: ADMIN.id, email: ADMIN.email } };
    renderApp('/admin');
    await waitFor(() => expect(screen.getByTestId('session-email')).toHaveTextContent(ADMIN.email));
  });
});
