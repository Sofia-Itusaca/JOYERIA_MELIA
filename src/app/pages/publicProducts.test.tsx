import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { FavoritesProvider } from '../context/FavoritesContext';
import { FxTestProvider } from '../../test/fx';
import { createProductsBackend, sampleRow } from '../../test/fakeProductsBackend';

// Backend SIMULADO (sin Supabase). Rol anon: solo ve productos activos, como en producción.
const backend = vi.hoisted(() => ({ current: null as ReturnType<typeof createProductsBackend> | null }));
vi.mock('../../lib/supabase', () => ({
  get supabase() {
    return backend.current!.client;
  },
}));
const addToCart = vi.fn();
vi.mock('../context/AppContext', () => ({
  useApp: () => ({ addToCart, currentUser: null }),
}));

import { ProductPage } from './ProductPage';
import { CatalogPage } from './CatalogPage';

function renderAt(path: string) {
  const router = createMemoryRouter(
    [
      { path: '/catalogo', element: <CatalogPage /> },
      { path: '/producto/:id', element: <ProductPage /> },
    ],
    { initialEntries: [path] }
  );
  // Cotización de referencia (3.497): precios y compras habilitados, sin red.
  render(
    <FxTestProvider><FavoritesProvider userId={null}>
      <RouterProvider router={router} />
    </FavoritesProvider></FxTestProvider>
  );
}

beforeEach(() => {
  backend.current = createProductsBackend();
  backend.current.state.role = 'anon';
  addToCart.mockClear();
});

describe('Catálogo y detalle públicos (simulados)', () => {
  it('4. el detalle muestra las tallas guardadas como "3, 2, 1" y permite elegir una', async () => {
    backend.current!.state.rows = [sampleRow({ id: 'r1', size: '3, 2, 1' })];
    renderAt('/producto/r1');
    for (const s of ['3', '2', '1']) expect(await screen.findByRole('button', { name: s })).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: '2' }));
    await user.click(screen.getByRole('button', { name: /añadir|agregar/i }));
    expect(addToCart).toHaveBeenCalledWith(expect.objectContaining({ id: 'r1' }), 'gold', '2', undefined);
  });

  it('4b. el detalle muestra el largo guardado ("45") y lo envía al carrito', async () => {
    backend.current!.state.rows = [sampleRow({ id: 'n1', category: 'necklaces', size: null, length: '45' })];
    renderAt('/producto/n1');
    expect(await screen.findByRole('button', { name: /45/ })).toBeInTheDocument();
    await userEvent.setup().click(screen.getByRole('button', { name: /añadir|agregar/i }));
    expect(addToCart).toHaveBeenCalledWith(expect.anything(), 'gold', undefined, 45);
  });

  it('6. un producto desactivado no se abre por URL', async () => {
    backend.current!.state.rows = [sampleRow({ id: 'off', active: false })];
    renderAt('/producto/off');
    expect(await screen.findByText('Este producto no está disponible.')).toBeInTheDocument();
  });

  it('6b. tampoco se muestra a un admin que abre la URL pública', async () => {
    backend.current!.state.role = 'admin';
    backend.current!.state.rows = [sampleRow({ id: 'off', active: false })];
    renderAt('/producto/off');
    expect(await screen.findByText('Este producto no está disponible.')).toBeInTheDocument();
  });

  it('6c. el catálogo solo lista productos activos', async () => {
    backend.current!.state.role = 'admin'; // aunque el admin pueda leerlos, el catálogo los oculta
    backend.current!.state.rows = [
      sampleRow({ id: 'a', name: 'Visible' }),
      sampleRow({ id: 'b', name: 'Retirado', active: false }),
    ];
    renderAt('/catalogo');
    // «Visible» aparece en la cuadrícula y en «También te puede gustar»; «Retirado» en ninguna de las dos.
    expect((await screen.findAllByText('Visible'))[0]).toBeInTheDocument();
    expect(screen.queryByText('Retirado')).not.toBeInTheDocument();
  });
});

describe('Navegación entre productos (simulada)', () => {
  it('al pasar de un producto a otro no se muestran las tallas del anterior', async () => {
    backend.current!.state.rows = [
      sampleRow({ id: 'm', name: 'Multi', size: '3, 2, 1' }),
      sampleRow({ id: 'u', name: 'Unica', size: '5' }),
    ];
    const router = createMemoryRouter([{ path: '/producto/:id', element: <ProductPage /> }], { initialEntries: ['/producto/m'] });
    render(<FxTestProvider><FavoritesProvider userId={null}><RouterProvider router={router} /></FavoritesProvider></FxTestProvider>);
    expect(await screen.findByRole('button', { name: '3' })).toBeInTheDocument();
    await router.navigate('/producto/u');
    expect(await screen.findByRole('button', { name: '5' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '3' })).not.toBeInTheDocument();
  });
});
