import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { FxTestProvider } from '../../test/fx';
import { createProductsBackend, sampleRow, STORAGE_BASE } from '../../test/fakeProductsBackend';
import { FavoritesProvider } from '../context/FavoritesContext';
import { GUEST_FAVORITES_KEY, readFavorites } from '../../lib/favorites';

// Backend SIMULADO (sin Supabase). Solo se falsea el reloj (Date) para la regla de 45 días.
const backend = vi.hoisted(() => ({ current: null as ReturnType<typeof createProductsBackend> | null }));
vi.mock('../../lib/supabase', () => ({
  get supabase() {
    return backend.current!.client;
  },
}));
const addToCart = vi.fn();
vi.mock('../context/AppContext', () => ({ useApp: () => ({ addToCart, currentUser: null }) }));

import { CatalogPage } from './CatalogPage';
import { FavoritesPage } from './FavoritesPage';

const TODAY = new Date('2026-12-25T12:00:00Z');
const SECTION = 'También te puede gustar';

const row = (id: string, name: string, over: Parameters<typeof sampleRow>[0] = {}) =>
  sampleRow({
    id, name, product_code: id.toUpperCase(), size: null, length: null,
    image: STORAGE_BASE + id + '.jpg', materials: [{ type: 'gold', images: [STORAGE_BASE + id + '.jpg'] }],
    created_at: '2026-06-01T10:00:00', ...over,
  });

// 3 novedades (dentro de 45 días), 6 productos normales y 1 inactivo.
const ROWS = () => [
  row('n1', 'Collar Novedad', { created_at: '2026-12-20T10:00:00', category: 'necklaces' }),
  row('n2', 'Pulsera Novedad', { created_at: '2026-12-10T10:00:00', category: 'bracelets' }),
  row('n3', 'Aretes Novedad', { created_at: '2026-12-01T10:00:00', category: 'earrings' }),
  row('o1', 'Anillo Clásico'),
  row('o2', 'Collar Clásico', { category: 'necklaces' }),
  row('o3', 'Pulsera Clásica', { category: 'bracelets' }),
  row('o4', 'Aretes Clásicos', { category: 'earrings' }),
  row('o5', 'Reloj Clásico', { category: 'watches' }),
  row('o6', 'Anillo Sencillo'),
  row('off', 'Producto Retirado', { active: false }),
];
const NOVELTIES = ['Collar Novedad', 'Pulsera Novedad', 'Aretes Novedad'];

function renderAt(path: string) {
  const router = createMemoryRouter(
    [
      { path: '/catalogo', element: <CatalogPage /> },
      { path: '/me-gustan', element: <FavoritesPage /> },
      { path: '/producto/:id', element: <p>Ficha</p> },
    ],
    { initialEntries: [path] }
  );
  const view = render(
    <FxTestProvider>
      <FavoritesProvider userId={null}>
        <RouterProvider router={router} />
      </FavoritesProvider>
    </FxTestProvider>
  );
  return { router, ...view };
}

const section = () => screen.findByRole('region', { name: SECTION });
const namesIn = (el: HTMLElement) => within(el).queryAllByRole('heading', { level: 3 }).map((h) => h.textContent!);
const mainList = () => screen.getAllByRole('list')[0];
const recNames = async () => {
  const s = await section();
  return waitFor(() => {
    const n = namesIn(s);
    expect(n.length).toBeGreaterThan(0);
    return n;
  });
};

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(TODAY);
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  backend.current = createProductsBackend();
  // admin: la consulta del catálogo devuelve también el inactivo, para comprobar que se descarta.
  backend.current.state.role = 'admin';
  backend.current.state.rows = ROWS();
  addToCart.mockClear();
  sessionStorage.clear();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('«Novedades»: También te puede gustar', () => {
  it('va debajo de todas las novedades y excluye las novedades, los inactivos y los repetidos', async () => {
    renderAt('/catalogo?vista=novedades');
    const s = await section();
    const names = await recNames();
    // La regla de 45 días no cambia: la lista principal sigue siendo solo las novedades.
    await waitFor(() => expect(namesIn(mainList()).sort()).toEqual([...NOVELTIES].sort()));
    expect(mainList().compareDocumentPosition(s) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(names.some((n) => NOVELTIES.includes(n))).toBe(false);
    expect(names).not.toContain('Producto Retirado');
    expect(new Set(names).size).toBe(names.length);
    // 6 productos normales disponibles: se muestran los 6, sin rellenar.
    expect(names).toHaveLength(6);
    // No reciben la etiqueta «Nuevo».
    expect(within(s).queryByText('Nuevo')).toBeNull();
    expect(within(mainList()).getAllByText('Nuevo')).toHaveLength(3);
  });

  it('con un filtro activo, las novedades ocultas tampoco se recomiendan', async () => {
    const user = userEvent.setup();
    renderAt('/catalogo?vista=novedades');
    await recNames();
    await user.click(screen.getByRole('button', { name: 'Collares' }));
    await waitFor(() => expect(namesIn(mainList())).toEqual(['Collar Novedad']));
    expect((await recNames()).some((n) => NOVELTIES.includes(n))).toBe(false);
  });

  it('permite marcar favoritos y añadir al carrito desde las recomendaciones', async () => {
    const user = userEvent.setup();
    renderAt('/catalogo?vista=novedades');
    const s = await section();
    const [first] = await recNames();
    const heart = within(s).getByRole('button', { name: `Favorito: ${first}` });
    await user.click(heart);
    expect(heart).toHaveAttribute('aria-pressed', 'true');
    expect(readFavorites(GUEST_FAVORITES_KEY)).toHaveLength(1);
    await user.click(within(s).getByRole('button', { name: `Añadir ${first} al carrito` }));
    expect(addToCart).toHaveBeenCalledWith(expect.objectContaining({ name: first }), 'gold');
  });

  it('sin ninguna novedad vigente, la sección aparece debajo de «Aún no hay novedades»', async () => {
    backend.current!.state.rows = ROWS().filter((r) => !String(r.id).startsWith('n'));
    renderAt('/catalogo?vista=novedades');
    const empty = await screen.findByText('Aún no hay novedades');
    const s = await section();
    expect(empty.compareDocumentPosition(s) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(await recNames()).toHaveLength(6);
  });
});

describe('Catálogo: También te puede gustar siempre después de los resultados', () => {
  const ACTIVE = ['Collar Novedad', 'Pulsera Novedad', 'Aretes Novedad', 'Anillo Clásico', 'Collar Clásico',
    'Pulsera Clásica', 'Aretes Clásicos', 'Reloj Clásico', 'Anillo Sencillo'];
  // Resultados = tarjetas fuera de la sección de recomendaciones.
  const resultNames = () =>
    screen.queryAllByRole('heading', { level: 3 })
      .filter((h) => !h.closest('section[aria-labelledby]'))
      .map((h) => h.textContent!);
  const search = (user: ReturnType<typeof userEvent.setup>, text: string) =>
    user.type(screen.getByLabelText('Buscar productos'), text);
  const sidebar = () => screen.getByRole('complementary', { name: 'Filtros' });

  /** La sección existe, va DESPUÉS de los resultados (o del mensaje vacío) y es la misma selección estable. */
  async function expectSectionAfter(anchor: HTMLElement, baseline: string[]) {
    const s = await section();
    expect(anchor.compareDocumentPosition(s) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    const names = await recNames();
    expect(names).toEqual(baseline);
    expect(names).not.toContain('Producto Retirado');
    expect(new Set(names).size).toBe(names.length);
    names.forEach((n) => expect(ACTIVE).toContain(n));
    return s;
  }

  async function setup() {
    backend.current!.state.rows = ROWS().map((r) =>
      r.id === 'o1' ? { ...r, targetGender: 'ella', materials: [{ type: 'silver', images: [STORAGE_BASE + 'o1.jpg'] }] }
        : r.id === 'o2' ? { ...r, targetGender: 'ella' }
          : r.id === 'o5' ? { ...r, targetGender: 'ellos', materials: [{ type: 'silver', images: [STORAGE_BASE + 'o5.jpg'] }] }
            : r
    );
    const user = userEvent.setup();
    renderAt('/catalogo');
    await waitFor(() => expect(resultNames()).toHaveLength(9));
    const baseline = await recNames();
    // Catálogo sin filtros: la sección también aparece, debajo de la lista completa.
    await expectSectionAfter(mainList(), baseline);
    return { user, baseline };
  }

  it('1. búsqueda con varios resultados', async () => {
    const { user, baseline } = await setup();
    await search(user, 'Clásic');
    await waitFor(() => expect(resultNames().length).toBeGreaterThan(1));
    expect(resultNames().every((n) => n.includes('Clásic'))).toBe(true);
    await expectSectionAfter(mainList(), baseline);
  });

  it('2. búsqueda con un solo resultado', async () => {
    const { user, baseline } = await setup();
    await search(user, 'Sencillo');
    await waitFor(() => expect(resultNames()).toEqual(['Anillo Sencillo']));
    await expectSectionAfter(mainList(), baseline);
  });

  it('3. búsqueda sin resultados: mensaje vacío y, debajo, las recomendaciones (con favorito y carrito)', async () => {
    const { user, baseline } = await setup();
    await search(user, 'zzzz inexistente');
    const empty = await screen.findByText('No se encontraron productos');
    expect(resultNames()).toEqual([]);
    const s = await expectSectionAfter(empty, baseline);
    const first = baseline[0];
    const heart = within(s).getByRole('button', { name: `Favorito: ${first}` });
    await user.click(heart);
    expect(heart).toHaveAttribute('aria-pressed', 'true');
    // La selección es aleatoria: cada recomendado debe añadirse con SU material (oro o plata).
    for (const name of baseline) {
      const materials = backend.current!.state.rows.find((r) => r.name === name)!.materials as Array<{ type: string }>;
      await user.click(within(s).getByRole('button', { name: `Añadir ${name} al carrito` }));
      expect(addToCart).toHaveBeenLastCalledWith(expect.objectContaining({ name }), materials[0].type);
    }
    expect(addToCart).toHaveBeenCalledTimes(baseline.length);
  });

  it('4. filtro por categoría', async () => {
    const { user, baseline } = await setup();
    await user.click(screen.getByRole('button', { name: 'Relojes' }));
    await waitFor(() => expect(resultNames()).toEqual(['Reloj Clásico']));
    await expectSectionAfter(mainList(), baseline);
  });

  it('5. filtro por material', async () => {
    const { user, baseline } = await setup();
    await user.click(within(sidebar()).getByRole('button', { name: 'Plata' }));
    await waitFor(() => expect(resultNames().sort()).toEqual(['Anillo Clásico', 'Reloj Clásico']));
    await expectSectionAfter(mainList(), baseline);
  });

  it('6. filtro por destinatario', async () => {
    const { user, baseline } = await setup();
    await user.click(within(sidebar()).getByRole('button', { name: 'Para Ellos' }));
    await waitFor(() => expect(resultNames()).toEqual(['Reloj Clásico']));
    await expectSectionAfter(mainList(), baseline);
  });

  it('7. combinación de varios filtros (incluido un caso sin resultados)', async () => {
    const { user, baseline } = await setup();
    await user.click(screen.getByRole('button', { name: 'Anillos' }));
    await user.click(within(sidebar()).getByRole('button', { name: 'Plata' }));
    await user.click(within(sidebar()).getByRole('button', { name: 'Para Ella' }));
    await waitFor(() => expect(resultNames()).toEqual(['Anillo Clásico']));
    await expectSectionAfter(mainList(), baseline);
    await user.click(within(sidebar()).getByRole('button', { name: 'Para Ellos' }));
    await expectSectionAfter(await screen.findByText('No se encontraron productos'), baseline);
  });

  it('8. búsqueda combinada con filtros', async () => {
    const { user, baseline } = await setup();
    await user.click(screen.getByRole('button', { name: 'Collares' }));
    await search(user, 'Clásico');
    await waitFor(() => expect(resultNames()).toEqual(['Collar Clásico']));
    await expectSectionAfter(mainList(), baseline);
  });

  it('9. limpiar filtros y búsqueda restaura los resultados y la sección sigue igual', async () => {
    const { user, baseline } = await setup();
    await user.click(screen.getByRole('button', { name: 'Relojes' }));
    await search(user, 'zzzz');
    await screen.findByText('No se encontraron productos');
    await user.click(screen.getAllByRole('button', { name: 'Limpiar filtros' })[0]);
    await waitFor(() => expect(resultNames()).toHaveLength(9));
    await expectSectionAfter(mainList(), baseline);
  });

  it('la selección es estable en la sesión al volver a montar la página', async () => {
    const { baseline } = await setup();
    cleanup();
    renderAt('/catalogo?search=zzzz');
    await screen.findByText('No se encontraron productos');
    expect(await recNames()).toEqual(baseline);
  });
});

describe('«Me gustan»: También te puede gustar', () => {
  const favorites = (ids: string[]) =>
    localStorage.setItem(GUEST_FAVORITES_KEY, JSON.stringify({ v: 1, items: ids.map((id, i) => ({ id, addedAt: 100 - i })) }));

  it('va debajo de todos los favoritos y excluye los favoritos, los inactivos y los repetidos', async () => {
    favorites(['o1', 'n2']);
    renderAt('/me-gustan');
    const s = await section();
    const names = await recNames();
    await waitFor(() => expect(namesIn(mainList())).toEqual(['Anillo Clásico', 'Pulsera Novedad']));
    expect(mainList().compareDocumentPosition(s) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(names).not.toContain('Anillo Clásico');
    expect(names).not.toContain('Pulsera Novedad');
    expect(names).not.toContain('Producto Retirado');
    expect(new Set(names).size).toBe(names.length);
    expect(names).toHaveLength(7); // 9 activos − 2 favoritos
    within(s).getAllByRole('listitem').forEach((li) => {
      expect(li.querySelector('img')).not.toBeNull();
      expect(li.textContent).toMatch(/S\/\s?[\d,.]+/);
      expect(li.textContent).toMatch(/US\$\s?[\d,.]+/);
    });
  });

  it('al marcar un recomendado como favorito pasa a la lista de arriba y sale de las recomendaciones; el resto no se rebaraja', async () => {
    const user = userEvent.setup();
    favorites(['o1']);
    renderAt('/me-gustan');
    const s = await section();
    const before = await recNames();
    const chosen = before[1];
    await user.click(within(s).getByRole('button', { name: `Favorito: ${chosen}` }));
    await waitFor(() => expect(namesIn(mainList())).toEqual([chosen, 'Anillo Clásico']));
    await waitFor(() => expect(namesIn(s)).not.toContain(chosen));
    expect(namesIn(s)).toEqual(before.filter((n) => n !== chosen));
    // Quitarlo de favoritos lo devuelve a las recomendaciones.
    await user.click(within(mainList()).getByRole('button', { name: `Favorito: ${chosen}` }));
    await waitFor(() => expect(namesIn(s)).toContain(chosen));
  });

  it('añadir al carrito desde una recomendación', async () => {
    const user = userEvent.setup();
    favorites(['o1']);
    renderAt('/me-gustan');
    const s = await section();
    const [first] = await recNames();
    await user.click(within(s).getByRole('button', { name: `Añadir ${first} al carrito` }));
    expect(addToCart).toHaveBeenCalledWith(expect.objectContaining({ name: first }), 'gold');
  });

  it('la selección es estable en la misma sesión (nuevo montaje) y si apenas quedan productos muestra los disponibles', async () => {
    favorites(['o1']);
    const first = renderAt('/me-gustan');
    const a = await recNames();
    first.unmount();
    renderAt('/me-gustan');
    expect(await recNames()).toEqual(a);
  });

  it('si todos los productos activos son favoritos, la sección no aparece', async () => {
    favorites(['n1', 'n2', 'n3', 'o1', 'o2', 'o3', 'o4', 'o5', 'o6']);
    renderAt('/me-gustan');
    await waitFor(() => expect(namesIn(mainList())).toHaveLength(9));
    await act(async () => {});
    expect(screen.queryByRole('region', { name: SECTION })).toBeNull();
  });
});

describe('Tarjeta: etiqueta «Nuevo» desactivable', () => {
  it('con showNewBadge={false} un producto nuevo no muestra «Nuevo»; por defecto sí', async () => {
    const { ProductCard } = await import('../components/shop/ProductCard');
    const { normalizeProduct } = await import('../../lib/products');
    const p = normalizeProduct(ROWS()[0]);
    const router = (badge?: boolean) =>
      createMemoryRouter([{ path: '/', element: <ul><ProductCard product={p} now={TODAY.getTime()} onAddToCart={() => {}} showNewBadge={badge} /></ul> }]);
    const view = render(<FxTestProvider><FavoritesProvider userId={null}><RouterProvider router={router()} /></FavoritesProvider></FxTestProvider>);
    expect(screen.getByText('Nuevo')).toBeInTheDocument();
    view.unmount();
    render(<FxTestProvider><FavoritesProvider userId={null}><RouterProvider router={router(false)} /></FavoritesProvider></FxTestProvider>);
    expect(screen.queryByText('Nuevo')).toBeNull();
  });
});
