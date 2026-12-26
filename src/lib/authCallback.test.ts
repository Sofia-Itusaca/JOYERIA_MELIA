import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authRedirectUrl, captureAuthCallback, clearAuthCallback, isRecoverySession, resolveAuthCallback } from './authCallback';

/** supabase-js REAL con un servidor simulado: comprueba el canje PKCE sin salir de la prueba. */
const URL_BASE = 'https://proyecto-ficticio.supabase.co';
const KEY = 'prueba-auth';
const USER = { id: 'cliente-1', email: 'ana@ejemplo.test', aud: 'authenticated', email_confirmed_at: '2026-12-26T00:00:00Z' };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const session = (id = USER.id) => ({
  access_token: 'cabecera.e30.firma', refresh_token: 'refresco', token_type: 'bearer', expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600, user: { ...USER, id },
});

function client(token: () => Response | Promise<Response> = () => json(session())) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit) => (String(input).includes('/token') ? token() : json({})));
  const supabase = createClient(URL_BASE, 'sb_publishable_ficticia', {
    auth: { flowType: 'pkce', storageKey: KEY, autoRefreshToken: false, detectSessionInUrl: true },
    global: { fetch: fetchMock as unknown as typeof fetch },
  });
  return { supabase: supabase as SupabaseClient, fetchMock };
}

const open = (url: string) => window.history.replaceState(null, '', url);
/** Como si este navegador hubiera hecho la solicitud. */
const withVerifier = () => localStorage.setItem(`${KEY}-code-verifier`, JSON.stringify('verificador'));

beforeEach(() => {
  clearAuthCallback();
  sessionStorage.clear();
  open('/');
  captureAuthCallback();
});

describe('Regreso desde los enlaces de correo', () => {
  it('la URL de regreso es la del propio sitio y solo lleva el tipo de enlace', () => {
    expect(authRedirectUrl('confirm')).toBe(`${window.location.origin}/?auth=confirm`);
    expect(authRedirectUrl('recovery')).toBe(`${window.location.origin}/?auth=recovery`);
  });

  it('una visita normal no cambia la URL ni se trata como enlace', async () => {
    open('/#/producto/1?color=oro');
    captureAuthCallback();
    expect(window.location.hash).toBe('#/producto/1?color=oro');
    expect(await resolveAuthCallback(client().supabase)).toBeNull();
  });

  it('confirmación: canjea el código, abre la pantalla correcta y limpia la URL', async () => {
    withVerifier();
    open('/?auth=confirm&code=abc');
    captureAuthCallback();
    const { supabase, fetchMock } = client();
    expect(await resolveAuthCallback(supabase)).toEqual({ flow: 'confirm', status: 'session' });
    expect(window.location.search).toBe('');
    expect(window.location.hash).toBe('#/confirmar-cuenta');
    const call = fetchMock.mock.calls.find(([u]) => String(u).includes('grant_type=pkce'))!;
    expect(JSON.parse(String(call[1]!.body))).toEqual({ auth_code: 'abc', code_verifier: 'verificador' });
    expect(isRecoverySession(USER.id)).toBe(false);
  });

  it('recuperación: solo el usuario del enlace queda habilitado, sin guardar códigos', async () => {
    withVerifier();
    open('/?auth=recovery&code=abc');
    captureAuthCallback();
    expect(await resolveAuthCallback(client().supabase)).toEqual({ flow: 'recovery', status: 'session' });
    expect(window.location.hash).toBe('#/restablecer-contrasena');
    expect(isRecoverySession(USER.id)).toBe(true);
    expect(isRecoverySession('otro')).toBe(false);
    expect(Object.values({ ...sessionStorage })).toEqual([USER.id]);
    clearAuthCallback();
    expect(isRecoverySession(USER.id)).toBe(false);
  });

  it('recuperación en otro navegador: una sesión previa NO se toma por la del enlace', async () => {
    localStorage.setItem(KEY, JSON.stringify(session('admin-con-sesion')));
    open('/?auth=recovery&code=abc');
    captureAuthCallback();
    const { supabase } = client();
    expect(await resolveAuthCallback(supabase)).toEqual({ flow: 'recovery', status: 'expired' });
    expect((await supabase.auth.getSession()).data.session?.user.id).toBe('admin-con-sesion');
    expect(isRecoverySession('admin-con-sesion')).toBe(false);
    expect(window.location.search).toBe('');
  });

  it.each([
    ['recovery', 'expired'], ['confirm', 'signin'],
  ] as const)('%s con el código ya usado', async (flow, status) => {
    withVerifier();
    open(`/?auth=${flow}&code=usado`);
    captureAuthCallback();
    const { supabase } = client(() => json({ code: 'flow_state_not_found', message: 'invalid flow state' }, 404));
    expect(await resolveAuthCallback(supabase)).toEqual({ flow, status });
    expect(window.location.search).toBe('');
  });

  it('fallo de red durante el canje: error temporal', async () => {
    withVerifier();
    open('/?auth=recovery&code=abc');
    captureAuthCallback();
    const { supabase } = client(() => Promise.reject(new TypeError('Failed to fetch')));
    expect(await resolveAuthCallback(supabase)).toEqual({ flow: 'recovery', status: 'error' });
  });

  it('enlace caducado: el error que Supabase pone en el fragmento no rompe la ruta', async () => {
    const e = 'error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid';
    open(`/?auth=recovery&${e}#${e}&sb=`);
    captureAuthCallback();
    expect(window.location.href).toBe(`${window.location.origin}/#/restablecer-contrasena`);
    expect(await resolveAuthCallback(client().supabase)).toEqual({ flow: 'recovery', status: 'expired' });

    open(`/#${e}`);
    captureAuthCallback();
    expect(window.location.href).toBe(`${window.location.origin}/#/confirmar-cuenta`);
    expect(await resolveAuthCallback(client().supabase)).toEqual({ flow: null, status: 'expired' });
  });

  it('tokens en el fragmento (reenvío): se retiran de la URL y no inician sesión', async () => {
    open('/?auth=confirm#access_token=AAA&refresh_token=BBB&expires_in=3600&token_type=bearer&type=signup');
    captureAuthCallback();
    expect(window.location.href).not.toMatch(/AAA|BBB/);
    const { supabase } = client();
    expect(await resolveAuthCallback(supabase)).toEqual({ flow: 'confirm', status: 'signin' });
    expect((await supabase.auth.getSession()).data.session).toBeNull();
  });
});
