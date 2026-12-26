import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { FavoritesProvider } from '../context/FavoritesContext';
import { FxTestProvider } from '../../test/fx';
import { createProductsBackend, sampleRow, STORAGE_BASE } from '../../test/fakeProductsBackend';
import { shuffle } from '../../lib/novelty';

// Backend SIMULADO (sin Supabase), rol anon. Solo se falsea el reloj (Date), no los temporizadores.
const backend = vi.hoisted(() => ({ current: null as ReturnType<typeof createProductsBackend> | null }));
vi.mock('../../lib/supabase', () => ({
  get supabase() {
    return backend.current!.client;
  },
}));
vi.mock('../context/AppContext', () => ({ useApp: () => ({ addToCart: vi.fn(), currentUser: null }) }));

import { CatalogPage } from './CatalogPage';

const TODAY = new Date('2026-12-25T12:00:00Z');

function renderCatalog(path = '/catalogo') {
  const router = createMemoryRouter(
    [
      { path: '/catalogo', element: <CatalogPage /> },
      { path: '/producto/:id', element: <p>Ficha</p> },
    ],
    { initialEntries: [path] }
  );
  render(
    <FxTestProvider><FavoritesProvider userId={null}>
      <RouterProvider router={router} />
    </FavoritesProvider></FxTestProvider>
  );
  return router;
}

const row = (id: string, name: string, over: Parameters<typeof sampleRow>[0] = {}) =>
  sampleRow({ id, name, product_code: id.toUpperCase(), image: STORAGE_BASE + id + '.jpg', materials: [{ type: 'gold', images: [STORAGE_BASE + id + '.jpg'] }], ...over });

const ROWS = () => [
  row('p1', 'Anillo Antiguo', { created_at: '2026-06-01T10:00:00' }),
  row('p2', 'Collar Reciente', { created_at: '2026-12-20T10:00:00', category: 'necklaces', size: null }),
  // Creado hace meses pero modificado el 23-12 (N1: novelty_started_at reiniciado por la BD).
  row('p3', 'Pulsera Editada', { created_at: '2026-05-16T07:31:10.198234', novelty_started_at: '2026-12-23T15:00:00+00:00', category: 'bracelets', size: null }),
  row('p4', 'Aretes Vencidos', { created_at: '2026-11-10T11:59:59', category: 'earrings', size: null }), // 45 días y 1 s
];

// La cuadrícula principal va antes que «También te puede gustar»: la primera coincidencia es su tarjeta.
const cardOf = async (name: string) => (await screen.findAllByRole('button', { name: `Ver ${name}` }))[0].closest('li')!;
const gridNames = () =>
  // Lista principal (la primera); debajo puede estar «También te puede gustar».
  within(screen.getAllByRole('list')[0]).getAllByRole('heading', { level: 3 }).map((h) => h.textContent);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(TODAY);
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo; // jsdom no lo implementa
  backend.current = createProductsBackend();
  backend.current.state.role = 'anon';
  backend.current.state.rows = ROWS();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Banner de novedades y productos nuevos (simulado)', () => {
  it('el banner muestra textos, botón y la foto real del producto creado o modificado más recientemente', async () => {
    renderCatalog();
    expect(await screen.findByRole('heading', { name: 'Elegancia atemporal' })).toBeInTheDocument();
    expect(screen.getByText('NUEVA COLECCIÓN')).toBeInTheDocument();
    expect(screen.queryByText('EL ARTE DE BRILLAR')).toBeNull();
    expect(screen.getByText('Diseños que realzan tu estilo y hacen especiales tus momentos')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Explorar colección/ })).toBeInTheDocument();
    const img = await screen.findByTestId('novelty-banner-image');
    expect(img).toHaveAttribute('src', STORAGE_BASE + 'p3.jpg');
    expect(img).toHaveAttribute('alt', 'Pulsera Editada');
    expect(screen.queryByText('Toda la colección', { selector: 'h1:not(.sr-only)' })).toBeNull();
  });

  it('la etiqueta «Nuevo» aparece solo en productos dentro de sus 45 días', async () => {
    renderCatalog();
    expect(within(await cardOf('Collar Reciente')).getByText('Nuevo')).toBeInTheDocument();
    expect(within(await cardOf('Pulsera Editada')).getByText('Nuevo')).toBeInTheDocument();
    expect(within(await cardOf('Anillo Antiguo')).queryByText('Nuevo')).toBeNull();
    expect(within(await cardOf('Aretes Vencidos')).queryByText('Nuevo')).toBeNull();
  });

  it('a los 45 días exactos deja de ser nuevo automáticamente', async () => {
    vi.setSystemTime(new Date('2026-12-20T10:00:00Z').getTime() + 45 * 86_400_000);
    renderCatalog();
    expect(within(await cardOf('Collar Reciente')).queryByText('Nuevo')).toBeNull();
    expect(within(await cardOf('Pulsera Editada')).getByText('Nuevo')).toBeInTheDocument();
  });

  it('«Explorar colección» abre la vista con todas las novedades vigentes, y se puede volver al catálogo completo', async () => {
    const router = renderCatalog();
    const user = userEvent.setup();
    await screen.findAllByRole('button', { name: 'Ver Anillo Antiguo' });
    await user.click(screen.getByRole('button', { name: /Explorar colección/ }));
    await waitFor(() => expect(router.state.location.search).toBe('?vista=novedades'));
    // Sin encabezado, sin contador y sin pastilla «Novedades»: solo queda el h1 para lectores de pantalla.
    expect(screen.queryByRole('heading', { name: 'Novedades', level: 2 })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Novedades' })).toBeNull();
    await waitFor(() => expect(gridNames()).toEqual(['Pulsera Editada', 'Collar Reciente']));
    expect(screen.queryByText(/creadas o actualizadas/)).toBeNull();
    expect(screen.queryByText(/^\d+ piezas?$/, { selector: ':not(.sr-only)' })).toBeNull();

    // Vuelta al catálogo completo como lo hace el logotipo de la cabecera (FullCatalogLink).
    await router.navigate('/catalogo', { state: { resetCatalog: Date.now() } });
    await waitFor(() => expect(router.state.location.search).toBe(''));
    await waitFor(() => expect(gridNames()).toHaveLength(4));
  });

  it('«Explorar colección» quita los filtros previos para mostrar todas las novedades', async () => {
    renderCatalog();
    const user = userEvent.setup();
    await screen.findAllByRole('button', { name: 'Ver Anillo Antiguo' });
    await user.click(screen.getByRole('button', { name: /Anillos/ }));
    await waitFor(() => expect(gridNames()).toEqual(['Anillo Antiguo']));
    await user.click(screen.getByRole('button', { name: /Explorar colección/ }));
    await waitFor(() => expect(gridNames()).toEqual(['Pulsera Editada', 'Collar Reciente']));
  });

  it('los filtros y el buscador existentes siguen funcionando dentro de las novedades', async () => {
    renderCatalog('/catalogo?vista=novedades');
    const user = userEvent.setup();
    await waitFor(() => expect(gridNames()).toEqual(['Pulsera Editada', 'Collar Reciente']));
    await user.click(screen.getByRole('button', { name: /Collares/ }));
    await waitFor(() => expect(gridNames()).toEqual(['Collar Reciente']));
    await user.click(screen.getByRole('button', { name: /Collares/ })); // la categoría se mantiene
    await user.type(screen.getByRole('searchbox', { name: 'Buscar productos' }), 'pulsera');
    expect(await screen.findByText('No se encontraron productos')).toBeInTheDocument();
  });

  it('sin productos vigentes, la vista de novedades lo indica y ofrece volver al catálogo', async () => {
    backend.current!.state.rows = [row('p1', 'Anillo Antiguo', { created_at: '2026-06-01T10:00:00' })];
    renderCatalog('/catalogo?vista=novedades');
    expect(await screen.findByText('Aún no hay novedades')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Ver toda la colección' }).length).toBeGreaterThan(0);
    // El banner sigue mostrando el producto más reciente aunque ya no sea nuevo.
    expect(await screen.findByTestId('novelty-banner-image')).toHaveAttribute('src', STORAGE_BASE + 'p1.jpg');
  });

  it('el catálogo principal mezcla al azar productos nuevos y normales', async () => {
    let seed = 3;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const sequence: number[] = [];
    vi.spyOn(Math, 'random').mockImplementation(() => {
      const v = rnd();
      sequence.push(v);
      return v;
    });
    renderCatalog();
    await screen.findAllByRole('button', { name: 'Ver Anillo Antiguo' });
    let i = 0;
    const expected = shuffle(['Anillo Antiguo', 'Collar Reciente', 'Pulsera Editada', 'Aretes Vencidos'], () => sequence[i++]);
    expect(gridNames()).toEqual(expected);
    expect(expected).not.toEqual(['Anillo Antiguo', 'Collar Reciente', 'Pulsera Editada', 'Aretes Vencidos']);
  });

  it('sin fotografía ni fechas no se inventa nada: el banner muestra un marcador neutro', async () => {
    backend.current!.state.rows = [row('p1', 'Sin Fecha', { created_at: null })];
    renderCatalog();
    await screen.findAllByRole('button', { name: 'Ver Sin Fecha' });
    expect(screen.queryByTestId('novelty-banner-image')).toBeNull();
  });
});

describe('Segunda refinación: filtros y novedades (simulado)', () => {
  it('ya no hay pastilla «Novedades» en las categorías: se accede solo desde «Explorar colección»', async () => {
    const router = renderCatalog();
    const user = userEvent.setup();
    await screen.findAllByRole('button', { name: 'Ver Anillo Antiguo' });
    const categorias = screen.getByRole('group', { name: 'Categorías' });
    expect(within(categorias).queryByRole('button', { name: /Novedades/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Novedades' })).toBeNull();
    await user.click(screen.getByRole('button', { name: /Explorar colección/ }));
    await waitFor(() => expect(router.state.location.search).toBe('?vista=novedades'));
    await waitFor(() => expect(gridNames()).toEqual(['Pulsera Editada', 'Collar Reciente']));
  });

  it('el botón «Filtrar» está junto al buscador (no flotante), abre los filtros y muestra cuántos hay activos', async () => {
    renderCatalog();
    const user = userEvent.setup();
    await screen.findAllByRole('button', { name: 'Ver Anillo Antiguo' });
    expect(document.getElementById('catalog-filter-fab')).toBeNull();
    const filter = screen.getByRole('button', { name: 'Filtrar' });
    expect(filter.parentElement?.querySelector('[role="search"]')).not.toBeNull();
    await user.click(filter);
    expect(await screen.findByText('Filtrar productos')).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: /Collares/ }).at(-1)!);
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Filtrar (1 activos)' })).toBeInTheDocument());
  });

  it('con filtros activos aparece «Limpiar» en la fila de categorías y los quita', async () => {
    renderCatalog();
    const user = userEvent.setup();
    await screen.findAllByRole('button', { name: 'Ver Anillo Antiguo' });
    await user.click(screen.getByRole('group', { name: 'Categorías' }).querySelector('button:nth-child(2)') as HTMLElement);
    await waitFor(() => expect(gridNames()).toHaveLength(1));
    await user.click(screen.getByRole('button', { name: 'Limpiar' }));
    await waitFor(() => expect(gridNames()).toHaveLength(4));
  });

  it('cada tarjeta conserva nombre, precios, favorito y botón de carrito', async () => {
    renderCatalog();
    for (const name of ['Anillo Antiguo', 'Collar Reciente', 'Pulsera Editada', 'Aretes Vencidos']) {
      const li = await cardOf(name);
      expect(within(li).getByRole('heading', { name })).toBeInTheDocument();
      expect(within(li).getByText(/S\/\s?\d/)).toBeInTheDocument();
      expect(within(li).getByText(/US\$/)).toBeInTheDocument();
      expect(within(li).getByRole('button', { name: `Favorito: ${name}` })).toBeInTheDocument();
      expect(within(li).getByRole('button', { name: `Añadir ${name} al carrito` })).toBeEnabled();
    }
  });
});
