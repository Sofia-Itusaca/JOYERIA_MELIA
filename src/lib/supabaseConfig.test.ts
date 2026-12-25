import { describe, it, expect } from 'vitest';
import { readSupabaseConfig } from './supabaseConfig';

// Valores ficticios: ninguno es una clave real.
const URL = 'https://proyecto-ficticio.supabase.co';
const fakeJwt = (role: string) =>
  ['eyJhbGciOiJIUzI1NiJ9', btoa(JSON.stringify({ role })).replace(/=+$/, ''), 'firma-ficticia'].join('.');

describe('readSupabaseConfig', () => {
  it('exige VITE_SUPABASE_URL', () => {
    const r = readSupabaseConfig({ VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_x' });
    expect(r).toEqual({ ok: false, error: expect.stringContaining('VITE_SUPABASE_URL') });
  });

  it('rechaza una URL no válida', () => {
    const r = readSupabaseConfig({ VITE_SUPABASE_URL: 'no-es-url', VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_x' });
    expect(r.ok).toBe(false);
  });

  it('exige una clave pública', () => {
    const r = readSupabaseConfig({ VITE_SUPABASE_URL: URL });
    expect(r).toEqual({ ok: false, error: expect.stringContaining('VITE_SUPABASE_PUBLISHABLE_KEY') });
  });

  it('prefiere la clave publicable sobre la anon heredada', () => {
    const r = readSupabaseConfig({
      VITE_SUPABASE_URL: URL,
      VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_x',
      VITE_SUPABASE_ANON_KEY: fakeJwt('anon'),
    });
    expect(r).toEqual({ ok: true, url: URL, key: 'sb_publishable_x', keyKind: 'publishable' });
  });

  it('usa la anon heredada solo como respaldo', () => {
    const r = readSupabaseConfig({ VITE_SUPABASE_URL: URL, VITE_SUPABASE_ANON_KEY: fakeJwt('anon') });
    expect(r).toMatchObject({ ok: true, keyKind: 'legacy-anon' });
  });

  it('rechaza una clave service_role (JWT heredado)', () => {
    const r = readSupabaseConfig({ VITE_SUPABASE_URL: URL, VITE_SUPABASE_ANON_KEY: fakeJwt('service_role') });
    expect(r).toEqual({ ok: false, error: expect.stringContaining('SECRETA') });
  });

  it('rechaza una clave secreta sb_secret_', () => {
    const r = readSupabaseConfig({ VITE_SUPABASE_URL: URL, VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_secret_x' });
    expect(r).toEqual({ ok: false, error: expect.stringContaining('SECRETA') });
  });
});
