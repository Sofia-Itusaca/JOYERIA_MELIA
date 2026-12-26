import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router-dom';
import { FxTestProvider } from '../../test/fx';
import { createProductsBackend, sampleRow } from '../../test/fakeProductsBackend';
import { FavoritesProvider } from '../context/FavoritesContext';
import { favoritesKey, GUEST_FAVORITES_KEY, readFavorites } from '../../lib/favorites';

// Backend SIMULADO (sin Supabase). Rol anon: solo productos activos, como en producción.
const backend = vi.hoisted(() => ({ current: null as ReturnType<typeof createProductsBackend> | null }));
vi.mock('../../lib/supabase', () => ({
  get supabase() {
    return backend.current!.client;
  },
}));
const addToCart = vi.fn();
vi.mock('../context/AppContext', () => ({
  useApp: () => ({ addToCart, currentUser: null, cart: [], toggleCart: vi.fn() }),
}));

import { CatalogPage } from './CatalogPage';
import { ProductPage } from './ProductPage';
import { FavoritesPage } from './FavoritesPage';
import { Header } from '../components/Header';

const NAMES = ['Anillo Uno', 'Collar Dos', 'Pulsera Tres', 'Aretes Cuatro', 'Reloj Cinco', 'Anillo Seis'];

function seed() {
  backend.current!.state.rows = NAMES.map((name, i) =>
    sampleRow({ id: `p${i + 1}`, name, size: null, length: null, price: 100 * (i + 1) })
  );
  // Un producto inactivo nunca debe recomendarse.
  backend.current!.state.rows.push(sampleRow({ id: 'off', name: 'Producto Retirado', active: false, size: null }));
}

function app(userId: string | null, path: string) {
  const router = createMemoryRouter(
    [
      {
        element: (
          <>
            <Header />
            <Outlet />
          </>
        ),
        children: [
          { path: '/catalogo', element: <CatalogPage /> },
          { path: '/producto/:id', element: <ProductPage /> },
          { path: '/me-gustan', element: <FavoritesPage /> },
        ],
      },
    ],
    { initialEntries: [path] }
  );
  const tree = (uid: string | null) => (
    <FxTestProvider>
      <FavoritesProvider userId={uid}>
        <RouterProvider router={router} />
      </FavoritesProvider>
    </FxTestProvider>
  );
  const view = render(tree(userId));
  return { router, ...view, setUser: (uid: string | null) => view.rerender(tree(uid)) };
}

// Corazón de la tarjeta principal (cuadrícula del catálogo o ficha): va antes que «También te puede gustar».
const heart = (name: string) => screen.getAllByRole('button', { name: `Favorito: ${name}` })[0];
const findHeart = async (name: string) => (await screen.findAllByRole('button', { name: `Favorito: ${name}` }))[0];

beforeEach(() => {
  backend.current = createProductsBackend();
  backend.current.state.role = 'anon';
  addToCart.mockClear();
  sessionStorage.clear();
  seed();
});

describe('Favoritos reales (corazón)', () => {
  it('el corazón marca y desmarca, y el estado se comparte entre catálogo, detalle, recomendados y «Me gustan»', async () => {
    const user = userEvent.setup();
    const { router } = app(null, '/catalogo');

    const h = await findHeart('Collar Dos');
    expect(h).toHaveAttribute('aria-pressed', 'false');
    await user.click(h);
    expect(heart('Collar Dos')).toHaveAttribute('aria-pressed', 'true');
    expect(readFavorites(GUEST_FAVORITES_KEY).map((e) => e.id)).toEqual(['p2']);

    // Detalle de ese producto: el corazón aparece marcado.
    await act(() => router.navigate('/producto/p2'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Collar Dos' })).toBeInTheDocument();
    expect(heart('Collar Dos')).toHaveAttribute('aria-pressed', 'true');

    // Marcar uno recomendado en la ficha.
    const rec = within(await screen.findByRole('region', { name: 'Recomendados' }));
    const recName = rec.getAllByRole('heading', { level: 3 })[0].textContent!;
    await user.click(rec.getByRole('button', { name: `Favorito: ${recName}` }));
    expect(rec.getByRole('button', { name: `Favorito: ${recName}` })).toHaveAttribute('aria-pressed', 'true');

    // Desde el detalle se quita Collar Dos.
    await user.click(heart('Collar Dos'));
    expect(heart('Collar Dos')).toHaveAttribute('aria-pressed', 'false');

    // «Me gustan» muestra solo el recomendado.
    await act(() => router.navigate('/me-gustan'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Me gustan' })).toBeInTheDocument();
    expect(await findHeart(recName)).toHaveAttribute('aria-pressed', 'true');
    // Ya no está entre los favoritos (puede aparecer abajo, en «También te puede gustar»).
    expect(within(screen.getAllByRole('list')[0]).queryByRole('button', { name: 'Favorito: Collar Dos' })).toBeNull();

    // De vuelta en el catálogo, cada tarjeta refleja lo guardado.
    await act(() => router.navigate('/catalogo'));
    expect(await findHeart(recName)).toHaveAttribute('aria-pressed', 'true');
    expect(heart('Collar Dos')).toHaveAttribute('aria-pressed', 'false');
  });

  it('se conservan al actualizar el navegador (nuevo montaje de la app)', async () => {
    const user = userEvent.setup();
    const first = app(null, '/catalogo');
    await user.click(await findHeart('Pulsera Tres'));
    first.unmount();

    app(null, '/catalogo');
    expect(await findHeart('Pulsera Tres')).toHaveAttribute('aria-pressed', 'true');
    expect(heart('Anillo Uno')).toHaveAttribute('aria-pressed', 'false');
  });

  it('no se mezclan entre cuentas, y los de invitado pasan a la cuenta al iniciar sesión (sin duplicar)', async () => {
    const user = userEvent.setup();
    const view = app('cuenta-a', '/catalogo');
    await user.click(await findHeart('Anillo Uno'));
    expect(readFavorites(favoritesKey('cuenta-a')).map((e) => e.id)).toEqual(['p1']);

    // Otra cuenta en el mismo navegador: no ve los de la cuenta A.
    view.setUser('cuenta-b');
    await waitFor(() => expect(heart('Anillo Uno')).toHaveAttribute('aria-pressed', 'false'));
    await user.click(heart('Reloj Cinco'));

    // Cierre de sesión: el visitante no ve los de ninguna cuenta.
    view.setUser(null);
    await waitFor(() => expect(heart('Reloj Cinco')).toHaveAttribute('aria-pressed', 'false'));
    expect(heart('Anillo Uno')).toHaveAttribute('aria-pressed', 'false');

    // Como invitado marca Anillo Uno (ya estaba en A) y Collar Dos.
    await user.click(heart('Anillo Uno'));
    await user.click(heart('Collar Dos'));

    // Entra la cuenta A: se fusionan sin duplicados y la lista de invitado se vacía.
    view.setUser('cuenta-a');
    await waitFor(() => expect(heart('Collar Dos')).toHaveAttribute('aria-pressed', 'true'));
    expect(readFavorites(favoritesKey('cuenta-a')).map((e) => e.id).sort()).toEqual(['p1', 'p2']);
    expect(localStorage.getItem(GUEST_FAVORITES_KEY)).toBeNull();
    expect(readFavorites(favoritesKey('cuenta-b')).map((e) => e.id)).toEqual(['p5']);
  });
});

describe('Vista «Me gustan»', () => {
  it('muestra los favoritos (del más reciente al más antiguo) con foto, nombre, S/ y US$, corazón y carrito; quitar uno lo retira', async () => {
    const user = userEvent.setup();
    const { router } = app(null, '/catalogo');
    await user.click(await findHeart('Anillo Uno'));
    await user.click(heart('Aretes Cuatro'));

    await act(() => router.navigate('/me-gustan'));
    const list = (await screen.findAllByRole('list'))[0];
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(2));
    const cards = within(list).getAllByRole('listitem');
    expect(cards.map((c) => within(c).getByRole('heading', { level: 3 }).textContent)).toEqual(['Aretes Cuatro', 'Anillo Uno']);
    const first = within(cards[0]);
    expect(first.getByRole('img', { name: 'Aretes Cuatro' })).toBeInTheDocument();
    expect(cards[0].textContent).toMatch(/S\/\s?[\d,.]+/);
    expect(cards[0].textContent).toMatch(/US\$\s?[\d,.]+/);
    expect(first.getByRole('button', { name: 'Añadir Aretes Cuatro al carrito' })).toBeEnabled();

    await user.click(first.getByRole('button', { name: 'Añadir Aretes Cuatro al carrito' }));
    expect(addToCart).toHaveBeenCalledWith(expect.objectContaining({ id: 'p4' }), 'gold');

    await user.click(first.getByRole('button', { name: 'Favorito: Aretes Cuatro' }));
    expect(within(list).queryByRole('heading', { level: 3, name: 'Aretes Cuatro' })).toBeNull();
    expect(within(list).getByRole('heading', { level: 3, name: 'Anillo Uno' })).toBeInTheDocument();
    expect(readFavorites(GUEST_FAVORITES_KEY).map((e) => e.id)).toEqual(['p1']);
  });

  it('sin favoritos muestra el estado vacío y permite volver al catálogo', async () => {
    const user = userEvent.setup();
    const { router } = app(null, '/me-gustan');
    expect(await screen.findByText('Aún no tienes productos favoritos')).toBeInTheDocument();
    expect(screen.getByText('Pulsa el corazón de tus productos preferidos para guardarlos aquí.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Volver al catálogo' }));
    expect(router.state.location.pathname).toBe('/catalogo');
  });

  it('un favorito retirado del catálogo no se muestra y se avisa', async () => {
    localStorage.setItem(GUEST_FAVORITES_KEY, JSON.stringify({ v: 1, items: [{ id: 'off', addedAt: 2 }, { id: 'p3', addedAt: 1 }] }));
    app(null, '/me-gustan');
    expect(await screen.findByRole('heading', { level: 3, name: 'Pulsera Tres' })).toBeInTheDocument();
    expect(screen.queryByText('Producto Retirado')).toBeNull();
    expect(screen.getByText('1 producto guardado ya no está disponible en el catálogo.')).toBeInTheDocument();
  });
});

describe('Detalle: orden de la compra y recomendados', () => {
  it('botón, mensaje de pago y luego «Recomendados»: productos reales, sin el actual ni repetidos', async () => {
    app(null, '/producto/p1');
    const button = await screen.findByRole('button', { name: /Añadir al carrito/ });
    const pay = screen.getByText(/Pagas al momento de la entrega/);
    const section = await screen.findByRole('region', { name: 'Recomendados' });
    // Orden en el documento: botón → mensaje → recomendados.
    expect(button.compareDocumentPosition(pay) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(pay.compareDocumentPosition(section) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // El mensaje va justo después del botón.
    expect(button.nextElementSibling).toBe(pay);

    const names = await waitFor(() => {
      const n = within(section).getAllByRole('heading', { level: 3 }).map((h) => h.textContent);
      expect(n.length).toBeGreaterThan(0);
      return n;
    });
    expect(names).not.toContain('Anillo Uno');
    expect(names).not.toContain('Producto Retirado');
    expect(new Set(names).size).toBe(names.length);
    expect(names.every((n) => NAMES.includes(n!))).toBe(true);
    // Hay 5 candidatos: se muestran los 5, sin rellenar con duplicados.
    expect(names).toHaveLength(5);
    // Cada recomendado abre su detalle.
    expect(within(section).getByRole('button', { name: `Ver ${names[0]}` })).toBeInTheDocument();
  });

  it('la selección no cambia al volver a renderizar dentro de la misma sesión', async () => {
    const first = app(null, '/producto/p2');
    const read = async () =>
      within(await screen.findByRole('region', { name: 'Recomendados' }))
        .getAllByRole('heading', { level: 3 })
        .map((h) => h.textContent)
        .join('|');
    const a = await waitFor(read);
    first.unmount();
    app(null, '/producto/p2');
    expect(await waitFor(read)).toBe(a);
  });
});
