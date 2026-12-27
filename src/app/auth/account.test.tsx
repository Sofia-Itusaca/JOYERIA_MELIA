import { StrictMode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { createSupabaseMock } from '../../test/mockSupabase';

// El cliente real se sustituye por un doble: no se crean cuentas ni se envían correos.
const mock = vi.hoisted(() => ({ current: null as ReturnType<typeof createSupabaseMock> | null }));
vi.mock('../../lib/supabase', () => ({
  get supabase() {
    return mock.current!.client;
  },
}));

import { AuthProvider } from '../context/AuthContext';
import { captureAuthCallback, clearAuthCallback } from '../../lib/authCallback';
import { LoginPage } from '../pages/LoginPage';
import { RegisterPage } from '../pages/RegisterPage';
import { ForgotPasswordPage } from '../pages/ForgotPasswordPage';
import { ResetPasswordPage } from '../pages/ResetPasswordPage';
import { ConfirmAccountPage } from '../pages/ConfirmAccountPage';
import { RequireAdmin } from './RequireAdmin';

const CLIENT = { id: 'client-uuid', email: 'cliente@example.test', password: 'clave-ficticia-1', isAdmin: false };
const auth = () => mock.current!.client.auth;

function renderAt(path: string) {
  const router = createMemoryRouter(
    [
      { path: '/', element: <div>INICIO TIENDA</div> },
      { path: '/login', element: <LoginPage /> },
      { path: '/registro', element: <RegisterPage /> },
      { path: '/recuperar-contrasena', element: <ForgotPasswordPage /> },
      { path: '/restablecer-contrasena', element: <ResetPasswordPage /> },
      { path: '/confirmar-cuenta', element: <ConfirmAccountPage /> },
      { element: <RequireAdmin />, children: [{ path: '/admin', element: <div>PANEL ADMIN</div> }] },
    ],
    { initialEntries: [path] }
  );
  render(<StrictMode><AuthProvider><RouterProvider router={router} /></AuthProvider></StrictMode>);
  return router;
}

/** Simula abrir la app desde un enlace; supabase-js retira el code al canjearlo. */
function openLink(url: string, exchanged = true) {
  window.history.replaceState(null, '', url);
  captureAuthCallback();
  if (exchanged) {
    mock.current!.state.persisted = {
      access_token: 't', user: { id: CLIENT.id, email: CLIENT.email, email_confirmed_at: '2026-12-26T00:00:00Z' } as never,
    };
    auth().initialize.mockImplementation(async () => {
      window.history.replaceState(null, '', window.location.pathname + window.location.hash);
      return { error: null };
    });
  }
}

async function fillRegister(values: Partial<Record<'name' | 'email' | 'password' | 'repeat', string>> = {}) {
  const user = userEvent.setup();
  const v = { name: ' Ana Ruiz ', email: ' ana@example.test ', password: 'joya2026x', repeat: 'joya2026x', ...values };
  if (v.name) await user.type(await screen.findByLabelText('Nombre'), v.name);
  if (v.email) await user.type(screen.getByLabelText('Email'), v.email);
  if (v.password) await user.type(screen.getByLabelText('Contraseña'), v.password);
  if (v.repeat) await user.type(screen.getByLabelText('Repite la contraseña'), v.repeat);
  await user.click(screen.getByRole('button', { name: 'Crear cuenta' }));
  return user;
}

beforeEach(() => {
  mock.current = createSupabaseMock();
  mock.current.state.accounts.push(CLIENT);
  clearAuthCallback();
  sessionStorage.clear();
  window.history.replaceState(null, '', '/');
});

describe('Registro de clientes (simulado)', () => {
  it('valida antes de llamar al servidor, asocia los errores y enfoca el primero', async () => {
    renderAt('/registro');
    await fillRegister({ name: '', email: 'correo-malo', password: 'corta', repeat: 'otra' });
    expect(auth().signUp).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Nombre')).toHaveFocus();
    expect(screen.getByLabelText('Email')).toHaveAccessibleDescription(/correo válido/);
    expect(screen.getByLabelText('Contraseña')).toBeInvalid();
    expect(screen.getByLabelText('Repite la contraseña')).toHaveAccessibleDescription(/no coinciden/);
  });

  it('crea la cuenta enviando SOLO nombre, correo y contraseña (ningún rol) y pide confirmar el correo', async () => {
    renderAt('/registro');
    await fillRegister();
    expect(await screen.findByRole('heading', { name: 'Revisa tu correo' })).toBeInTheDocument();
    expect(auth().signUp).toHaveBeenCalledTimes(1);
    expect(auth().signUp).toHaveBeenCalledWith({
      email: 'ana@example.test',
      password: 'joya2026x',
      options: { data: { name: 'Ana Ruiz' }, emailRedirectTo: `${window.location.origin}/?auth=confirm` },
    });
    expect(JSON.stringify(auth().signUp.mock.calls)).not.toMatch(/role|rol\b|admin|cliente/i);
    // El perfil lo crea el trigger del servidor, nunca el navegador.
    expect(mock.current!.client.from).not.toHaveBeenCalled();
  });

  it('un correo ya registrado recibe la misma respuesta que un alta nueva', async () => {
    mock.current!.state.accountError = { code: 'user_already_exists', status: 422, message: 'User already registered' };
    renderAt('/registro');
    await fillRegister();
    expect(await screen.findByRole('heading', { name: 'Revisa tu correo' })).toBeInTheDocument();
    expect(screen.queryByText(/already registered/)).not.toBeInTheDocument();
  });

  it('registro cerrado en Supabase: lo explica y conserva los datos', async () => {
    mock.current!.state.accountError = { code: 'signup_disabled', status: 422, message: 'Signups not allowed for this instance' };
    renderAt('/registro');
    await fillRegister();
    expect(await screen.findByRole('alert')).toHaveTextContent('todavía no está habilitado');
    expect(screen.getByLabelText('Nombre')).toHaveValue(' Ana Ruiz ');
  });

  it('evita el doble envío', async () => {
    let finish!: () => void;
    auth().signUp.mockImplementation(() => new Promise((r) => { finish = () => r({ data: { user: null, session: null }, error: null }); }));
    renderAt('/registro');
    const user = await fillRegister();
    const button = screen.getByRole('button', { name: 'Creando cuenta…' });
    expect(button).toBeDisabled();
    await user.type(screen.getByLabelText('Nombre'), '{Enter}');
    expect(auth().signUp).toHaveBeenCalledTimes(1);
    finish();
    expect(await screen.findByRole('heading', { name: 'Revisa tu correo' })).toBeInTheDocument();
  });

  it('una cuenta con rol falsificado en sus metadatos no entra al panel', async () => {
    mock.current!.state.persisted = {
      access_token: 't', user: { id: CLIENT.id, email: CLIENT.email, user_metadata: { role: 'admin', isAdmin: true } } as never,
    };
    renderAt('/admin');
    expect(await screen.findByText('Acceso restringido')).toBeInTheDocument();
  });
});

describe('Confirmación de correo (simulada)', () => {
  it('enlace correcto: informa y deja la sesión iniciada', async () => {
    openLink('/?auth=confirm&code=abc');
    renderAt('/confirmar-cuenta');
    expect(await screen.findByRole('heading', { name: '¡Cuenta confirmada!' })).toBeInTheDocument();
  });

  it('abierto en otro navegador: pide iniciar sesión sin afirmar que está confirmada', async () => {
    openLink('/?auth=confirm&code=abc', false);
    renderAt('/confirmar-cuenta');
    expect(await screen.findByRole('heading', { name: 'Inicia sesión para continuar' })).toBeInTheDocument();
    expect(screen.queryByText(/confirmad/i)).not.toBeInTheDocument();
  });

  it('enlace caducado: permite pedir otro correo', async () => {
    openLink('/?auth=confirm&error=access_denied&error_code=otp_expired', false);
    renderAt('/confirmar-cuenta');
    expect(await screen.findByRole('heading', { name: 'Enlace no válido' })).toBeInTheDocument();
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Email'), 'ana@example.test');
    await user.click(screen.getByRole('button', { name: 'Reenviar correo de confirmación' }));
    expect(await screen.findByText(/Si hay una cuenta pendiente/)).toBeInTheDocument();
    expect(auth().resend).toHaveBeenCalledWith({
      type: 'signup', email: 'ana@example.test', options: { emailRedirectTo: `${window.location.origin}/?auth=confirm` },
    });
  });

  it('fallo de red: error temporal', async () => {
    openLink('/?auth=confirm&code=abc', false);
    auth().initialize.mockResolvedValue({ error: { name: 'AuthRetryableFetchError', message: 'Failed to fetch' } });
    renderAt('/confirmar-cuenta');
    expect(await screen.findByRole('heading', { name: 'No se pudo completar el acceso' })).toBeInTheDocument();
  });

  it('visita directa sin enlace: va al inicio de sesión', async () => {
    const router = renderAt('/confirmar-cuenta');
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
  });

  it('el login distingue «correo sin confirmar» de «contraseña incorrecta»', async () => {
    auth().signInWithPassword.mockResolvedValue({
      data: { session: null, user: null },
      error: { name: 'AuthApiError', code: 'email_not_confirmed', message: 'Email not confirmed', status: 400 },
    } as never);
    renderAt('/login');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Email'), 'ana@example.test');
    await user.type(screen.getByLabelText('Contraseña'), 'joya2026x');
    await user.click(screen.getByRole('button', { name: 'Iniciar Sesión' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Debes confirmar tu correo');
  });
});

describe('Recuperación de contraseña (simulada)', () => {
  async function request(email: string) {
    const user = userEvent.setup();
    await user.click(await screen.findByRole('link', { name: '¿Olvidaste tu contraseña?' }));
    await user.type(await screen.findByLabelText('Email'), email);
    await user.click(screen.getByRole('button', { name: 'Enviar enlace' }));
  }

  it('desde el login se solicita el enlace, con respuesta neutral', async () => {
    renderAt('/login');
    await request('ana@example.test');
    expect(await screen.findByText(/Si hay una cuenta con ese correo/)).toBeInTheDocument();
    expect(auth().resetPasswordForEmail).toHaveBeenCalledWith('ana@example.test', { redirectTo: `${window.location.origin}/?auth=recovery` });
  });

  it('un error propio de cuentas existentes muestra lo mismo; uno de red sí se avisa', async () => {
    mock.current!.state.accountError = { code: 'over_email_send_rate_limit', status: 429, message: 'rate' };
    renderAt('/login');
    await request('ana@example.test');
    expect(await screen.findByText(/Si hay una cuenta con ese correo/)).toBeInTheDocument();

    mock.current!.state.accountError = { name: 'AuthRetryableFetchError', status: 0, message: 'Failed to fetch' };
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Volver a intentarlo' }));
    await user.click(screen.getByRole('button', { name: 'Enviar enlace' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo conectar');
  });

  it('con un enlace válido cambia la contraseña y el enlace deja de servir', async () => {
    openLink('/?auth=recovery&code=abc');
    renderAt('/restablecer-contrasena');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Nueva contraseña'), 'nueva2026x');
    await user.type(screen.getByLabelText('Repite la contraseña'), 'nueva2026y');
    await user.click(screen.getByRole('button', { name: 'Guardar contraseña' }));
    expect(auth().updateUser).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Repite la contraseña')).toHaveFocus();

    await user.type(screen.getByLabelText('Repite la contraseña'), '{Backspace}x');
    await user.click(screen.getByRole('button', { name: 'Guardar contraseña' }));
    expect(await screen.findByRole('heading', { name: 'Contraseña actualizada' })).toBeInTheDocument();
    expect(auth().updateUser).toHaveBeenCalledWith({ password: 'nueva2026x' });
    expect(sessionStorage.length).toBe(0);
  });

  it('una sesión normal, sin enlace de recuperación, no permite cambiar la contraseña', async () => {
    mock.current!.state.persisted = { access_token: 't', user: { id: CLIENT.id, email: CLIENT.email } };
    renderAt('/restablecer-contrasena');
    expect(await screen.findByRole('heading', { name: 'Enlace no válido' })).toBeInTheDocument();
    expect(screen.queryByLabelText('Nueva contraseña')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Solicitar un enlace nuevo' })).toHaveAttribute('href', '/recuperar-contrasena');
  });

  it('si la sesión caduca al guardar, ofrece un enlace nuevo', async () => {
    openLink('/?auth=recovery&code=abc');
    mock.current!.state.accountError = { name: 'AuthSessionMissingError', status: 400, message: 'Auth session missing!' };
    renderAt('/restablecer-contrasena');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Nueva contraseña'), 'nueva2026x');
    await user.type(screen.getByLabelText('Repite la contraseña'), 'nueva2026x');
    await user.click(screen.getByRole('button', { name: 'Guardar contraseña' }));
    expect(await screen.findByRole('link', { name: 'Solicitar un enlace nuevo' })).toBeInTheDocument();
  });
});
