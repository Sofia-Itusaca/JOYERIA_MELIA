import { describe, it, expect, vi } from 'vitest';
import type { RouteObject } from 'react-router-dom';
import { createSupabaseMock } from '../test/mockSupabase';

vi.mock('../lib/supabase', () => ({ supabase: createSupabaseMock().client }));

import { router } from './routes';
import { RequireAdmin } from './auth/RequireAdmin';

/** Recorre el árbol de rutas y devuelve, por ruta, si está bajo RequireAdmin. */
function collect(routes: RouteObject[], guarded = false, out: Array<{ path: string; guarded: boolean }> = []) {
  for (const r of routes) {
    const isGuard = (r.element as { type?: unknown } | undefined)?.type === RequireAdmin;
    if (r.path) out.push({ path: r.path, guarded: guarded || isGuard });
    if (r.children) collect(r.children, guarded || isGuard, out);
  }
  return out;
}

describe('Configuración de rutas (verificación estructural)', () => {
  const all = collect(router.routes as RouteObject[]);

  it('todas las rutas /admin están protegidas por RequireAdmin', () => {
    const admin = all.filter((r) => r.path.startsWith('admin'));
    expect(admin.map((r) => r.path).sort()).toEqual(
      ['admin', 'admin/crear-producto', 'admin/pedidos', 'admin/producto/:id'].sort()
    );
    expect(admin.every((r) => r.guarded)).toBe(true);
  });

  it('las rutas públicas no están detrás de RequireAdmin', () => {
    for (const path of ['catalogo', 'producto/:id', 'checkout', 'login', 'registro', 'confirmar-cuenta', 'recuperar-contrasena', 'restablecer-contrasena']) {
      expect(all.find((r) => r.path === path)).toEqual({ path, guarded: false });
    }
  });
});
