import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createSupabaseMock } from '../test/mockSupabase';
import { createProductsBackend, sampleRow, STORAGE_BASE, type Role } from '../test/fakeProductsBackend';
import { testQuote, TEST_NOW } from '../test/fx';

/**
 * Acceso por tipo de visitante con la aplicación COMPLETA (rutas y proveedores reales).
 * Supabase y el tipo de cambio están simulados: no hay red.
 */
const h = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('../lib/supabase', () => ({
  get supabase() {
    return h.client;
  },
}));

import App from './App';
import { router } from './routes';

const ACCOUNTS = {
  client: { id: 'cliente-1', email: 'cliente@example.test', password: 'x', isAdmin: false },
  admin: { id: 'admin-1', email: 'admin@example.test', password: 'x', isAdmin: true },
};

const photo = (id: string) => `${STORAGE_BASE}${id}.jpg`;
const row = (id: string, name: string, category: string, price: number, active = true) =>
  sampleRow({ id, name, category, price, active, size: null, image: photo(id), materials: [{ type: 'gold', images: [photo(id)] }] });
const ROWS = () => [
  row('a1', 'Anillo Aurora', 'rings', 100),
  row('c1', 'Collar Brisa', 'necklaces', 200),
  row('p1', 'Pulsera Cielo', 'bracelets', 300),
  row('e1', 'Aretes Duna', 'earrings', 400),
  row('r1', 'Reloj Eterno', 'watches', 500),
  row('x1', 'Pieza Oculta', 'rings', 600, false),
];
const VISIBLE = ['Anillo Aurora', 'Aretes Duna', 'Collar Brisa', 'Pulsera Cielo', 'Reloj Eterno'];

async function open(role: Role, path: string) {
  const auth = createSupabaseMock();
  const products = createProductsBackend();
  auth.state.accounts.push(ACCOUNTS.client, ACCOUNTS.admin);
  if (role !== 'anon') {
    const { id, email } = ACCOUNTS[role];
    auth.state.persisted = { access_token: 't', user: { id, email } };
  }
  products.state.role = role;
  products.state.rows = ROWS();
  h.client = {
    auth: auth.client.auth,
    storage: products.client.storage,
    rpc: auth.client.rpc,
    from: (table: string) => (table === 'products' ? products.client.from(table) : auth.client.from(table)),
  };
  await act(() => router.navigate(path));
  render(<App />);
}

const cards = () =>
  within(screen.getAllByRole('list').find((l) => within(l).queryAllByRole('heading', { level: 3 }).length > 0)!)
    .getAllByRole('listitem')
    .map((li) => ({
      name: within(li).getByRole('heading', { level: 3 }).textContent!,
      price: li.textContent!.match(/S\/\s?[\d.,]+/)?.[0],
      photos: [...li.querySelectorAll('img')].map((i) => i.getAttribute('src')),
    }))
    .sort((a, b) => a.name.localeCompare(b.name));

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(TEST_NOW);
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  // jsdom no lo incluye y lo usan los tooltips al interactuar.
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ quote: testQuote() }), { status: 200 })));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('El catálogo es público', () => {
  it('visitante sin cuenta, cliente y administrador ven los mismos productos, precios y fotos', async () => {
    const seen: Record<string, ReturnType<typeof cards>> = {};
    for (const role of ['anon', 'client', 'admin'] as const) {
      await open(role, '/catalogo');
      await screen.findAllByRole('button', { name: 'Ver Anillo Aurora' });
      await waitFor(() => expect(cards().every((c) => c.price)).toBe(true));
      seen[role] = cards();
      expect(router.state.location.pathname).toBe('/catalogo');
      cleanup();
      localStorage.clear();
    }
    expect(seen.anon.map((c) => c.name)).toEqual(VISIBLE);
    expect(seen.anon.find((c) => c.name === 'Collar Brisa')!.photos).toContain(photo('c1'));
    expect(seen.client).toEqual(seen.anon);
    expect(seen.admin).toEqual(seen.anon);
  });

  it.each(['anon', 'client'] as const)('%s: portada, categoría, búsqueda y detalle sin pedir inicio de sesión', async (role) => {
    await open(role, '/');
    const user = userEvent.setup();
    await screen.findAllByRole('button', { name: 'Ver Anillo Aurora' });

    await act(() => router.navigate('/catalogo?category=necklaces'));
    await waitFor(() => expect(cards().map((c) => c.name)).toEqual(['Collar Brisa']));

    await act(() => router.navigate('/catalogo?category=all'));
    await waitFor(() => expect(cards()).toHaveLength(VISIBLE.length));
    await user.type(screen.getByPlaceholderText(/Buscar/), 'reloj');
    await waitFor(() => expect(cards().map((c) => c.name)).toEqual(['Reloj Eterno']));

    await act(() => router.navigate('/producto/p1'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Pulsera Cielo' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: /Añadir al carrito/ })).toBeEnabled();
    expect(router.state.location.pathname).toBe('/producto/p1');
  });
});

describe('Las zonas privadas siguen protegidas', () => {
  it.each(['/perfil', '/admin', '/admin/pedidos', '/admin/crear-producto', '/admin/producto/a1'])('sin sesión, %s lleva al inicio de sesión', async (path) => {
    await open('anon', path);
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
  });

  it('un cliente entra en su perfil (como Cliente) pero no en la administración', async () => {
    await open('client', '/perfil');
    expect(await screen.findByText('Cliente')).toBeInTheDocument();
    await act(() => router.navigate('/admin'));
    expect(await screen.findByText('Acceso restringido')).toBeInTheDocument();
  });

  it('el administrador conserva el acceso al panel', async () => {
    await open('admin', '/admin');
    expect(await screen.findByRole('heading', { level: 1, name: /Productos|Panel/ })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/admin');
  });

  it('cerrar sesión devuelve a la tienda, que sigue visible', async () => {
    await open('client', '/perfil');
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Cerrar sesión' }));
    expect(await screen.findAllByRole('button', { name: 'Ver Anillo Aurora' })).not.toHaveLength(0);
    await act(() => router.navigate('/perfil'));
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
  });
});
