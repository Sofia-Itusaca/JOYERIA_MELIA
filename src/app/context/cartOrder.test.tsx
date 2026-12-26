import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { FxTestProvider } from '../../test/fx';
import { createProductsBackend, sampleRow } from '../../test/fakeProductsBackend';
import { computeTotals, salePen } from '../../lib/pricing';
import { formatPEN, normalizeProduct, type ProductRow } from '../../lib/products';

// Backend SIMULADO (sin Supabase) y sesión de visitante: se prueba el AppContext REAL.
const backend = vi.hoisted(() => ({ current: null as ReturnType<typeof createProductsBackend> | null }));
vi.mock('../../lib/supabase', () => ({
  get supabase() {
    return backend.current!.client;
  },
}));
vi.mock('./AuthContext', () => ({
  useAuth: () => ({ session: null, email: null, profile: null, signOut: vi.fn(), updateProfile: vi.fn() }),
}));

import { AppProvider, useApp } from './AppContext';
import { CartSidebar } from '../components/CartSidebar';

const RATE = 3.497;
const ROWS = [
  sampleRow({ id: 'c1', name: 'Collar Elena', category: 'necklaces', size: null, length: null, price: 300 }),
  sampleRow({ id: 'b1', name: 'Pulsera Baby Premium', category: 'bracelets', size: null, length: null, price: 150 }),
  sampleRow({ id: 'a1', name: 'Aretes Diamante', category: 'earrings', size: null, length: null, price: 800 }),
  sampleRow({ id: 'r1', name: 'Anillo Elegante Solitario', category: 'rings', size: '6, 7', length: null, price: 2500 }),
];
const product = (id: string) => normalizeProduct(ROWS.find((r) => r.id === id) as ProductRow);

let api: ReturnType<typeof useApp>;
function Probe() {
  api = useApp();
  return null;
}

function mount() {
  return render(
    <FxTestProvider>
      <MemoryRouter>
        <AppProvider>
          <Probe />
          <CartSidebar />
        </AppProvider>
      </MemoryRouter>
    </FxTestProvider>
  );
}

const ready = () => waitFor(() => expect(api.cartStatus).toBe('ready'));
const cartNames = () => api.cart.map((i) => i.product.name);
async function openCart() {
  act(() => api.toggleCart());
  return within(await screen.findByRole('dialog', { name: 'Mi Carrito' }));
}
const visibleNames = (dialog: ReturnType<typeof within>) => dialog.getAllByRole('heading', { level: 3 }).map((h) => h.textContent);

async function addInOrder() {
  act(() => api.addToCart(product('c1'), 'gold'));
  act(() => api.addToCart(product('b1'), 'gold'));
  act(() => api.addToCart(product('a1'), 'gold'));
  act(() => api.addToCart(product('r1'), 'gold', '7'));
}

beforeEach(() => {
  backend.current = createProductsBackend();
  backend.current.state.role = 'anon';
  backend.current.state.rows = ROWS.map((r) => ({ ...r }));
});

describe('Carrito ordenado por fecha de última adición', () => {
  it('el último añadido aparece primero y el más antiguo al final (ejemplo del pedido)', async () => {
    mount();
    await ready();
    await addInOrder();
    expect(cartNames()).toEqual(['Anillo Elegante Solitario', 'Aretes Diamante', 'Pulsera Baby Premium', 'Collar Elena']);
    const dialog = await openCart();
    expect(visibleNames(dialog)).toEqual(['Anillo Elegante Solitario', 'Aretes Diamante', 'Pulsera Baby Premium', 'Collar Elena']);
  });

  it('el orden se conserva al actualizar la página (formato v3 con fecha, sin precios)', async () => {
    const first = mount();
    await ready();
    await addInOrder();
    const stored = JSON.parse(localStorage.getItem('joyasMeliaCart')!);
    expect(stored.v).toBe(3);
    expect(stored.lines.map((l: { productId: string }) => l.productId)).toEqual(['r1', 'a1', 'b1', 'c1']);
    expect(stored.lines.every((l: { addedAt: number; price?: unknown }) => l.addedAt > 0 && l.price === undefined)).toBe(true);
    first.unmount();

    mount();
    await ready();
    expect(cartNames()).toEqual(['Anillo Elegante Solitario', 'Aretes Diamante', 'Pulsera Baby Premium', 'Collar Elena']);
  });

  it('volver a añadir un producto que ya está suma una unidad y lo sube al principio (misma línea, sin duplicar)', async () => {
    mount();
    await ready();
    await addInOrder();
    act(() => api.addToCart(product('c1'), 'gold'));
    expect(cartNames()).toEqual(['Collar Elena', 'Anillo Elegante Solitario', 'Aretes Diamante', 'Pulsera Baby Premium']);
    expect(api.cart[0].quantity).toBe(2);
    expect(api.cart).toHaveLength(4);
    // Otra talla del anillo es otra línea: entra como nueva, arriba.
    act(() => api.addToCart(product('r1'), 'gold', '6'));
    expect(api.cart.map((i) => `${i.productId}:${i.selectedSize ?? ''}`)).toEqual(['r1:6', 'c1:', 'r1:7', 'a1:', 'b1:']);
  });

  it('«+» y «−» dentro del carrito cambian la cantidad sin mover la línea; con 0 se elimina y el resto sigue en orden', async () => {
    mount();
    await ready();
    await addInOrder();
    const dialog = await openCart();
    const user = userEvent.setup();
    const row = (name: string) => within(dialog.getByRole('heading', { level: 3, name }).closest('li')!);

    // «−» sobre Aretes (material oro): antes no encontraba la línea porque no recibía las opciones.
    act(() => api.addToCart(product('a1'), 'gold', undefined, undefined, { keepPosition: true }));
    expect(cartNames()).toEqual(['Anillo Elegante Solitario', 'Aretes Diamante', 'Pulsera Baby Premium', 'Collar Elena']);
    expect(row('Aretes Diamante').getByLabelText('Cantidad: 2')).toBeInTheDocument();

    await user.click(row('Aretes Diamante').getByRole('button', { name: 'Quitar una unidad' }));
    expect(row('Aretes Diamante').getByLabelText('Cantidad: 1')).toBeInTheDocument();
    expect(visibleNames(dialog)).toEqual(['Anillo Elegante Solitario', 'Aretes Diamante', 'Pulsera Baby Premium', 'Collar Elena']);

    await user.click(row('Aretes Diamante').getByRole('button', { name: 'Quitar una unidad' }));
    expect(visibleNames(dialog)).toEqual(['Anillo Elegante Solitario', 'Pulsera Baby Premium', 'Collar Elena']);

    // «+» del carrito con el selector de opciones: suma sin cambiar el orden.
    await user.click(row('Collar Elena').getByRole('button', { name: 'Añadir una unidad' }));
    await user.click(await screen.findByRole('button', { name: 'Agregar al carrito' }));
    expect(visibleNames(dialog)).toEqual(['Anillo Elegante Solitario', 'Pulsera Baby Premium', 'Collar Elena']);
    expect(row('Collar Elena').getByLabelText('Cantidad: 2')).toBeInTheDocument();

    await user.click(row('Pulsera Baby Premium').getByRole('button', { name: /Eliminar/ }));
    expect(visibleNames(dialog)).toEqual(['Anillo Elegante Solitario', 'Collar Elena']);
  });

  it('un carrito guardado en el formato anterior (v2, sin fecha) se abre con el más reciente primero', async () => {
    localStorage.setItem(
      'joyasMeliaCart',
      JSON.stringify({
        v: 2,
        lines: [
          { productId: 'c1', quantity: 1, selectedMaterial: 'gold' },
          { productId: 'b1', quantity: 3, selectedMaterial: 'gold' },
          { productId: 'r1', quantity: 1, selectedMaterial: 'gold', selectedSize: '7' },
        ],
      })
    );
    mount();
    await ready();
    expect(cartNames()).toEqual(['Anillo Elegante Solitario', 'Pulsera Baby Premium', 'Collar Elena']);
    expect(api.cart.map((i) => i.quantity)).toEqual([1, 3, 1]);
    // Al añadir algo nuevo queda por encima de los antiguos.
    act(() => api.addToCart(product('a1'), 'gold'));
    expect(cartNames()[0]).toBe('Aretes Diamante');
  });

  it('el orden no altera precios, subtotal, envío ni total', async () => {
    mount();
    await ready();
    await addInOrder();
    act(() => api.addToCart(product('b1'), 'gold'));
    const expected =
      salePen(product('c1'), RATE) + 2 * salePen(product('b1'), RATE) + salePen(product('a1'), RATE) + salePen(product('r1'), RATE);
    const pickup = computeTotals(api.cart, RATE, 'pickup')!;
    const reversed = computeTotals([...api.cart].reverse(), RATE, 'pickup')!;
    expect(pickup.subtotalPen).toBeCloseTo(expected, 2);
    expect(reversed.subtotalPen).toBe(pickup.subtotalPen);
    expect(computeTotals([...api.cart].reverse(), RATE, 'delivery')!.totalPen).toBe(computeTotals(api.cart, RATE, 'delivery')!.totalPen);

    const dialog = await openCart();
    const footer = dialog.getByText('Total').parentElement!;
    expect(footer.textContent!.replace(/\u00a0/g, ' ')).toContain(formatPEN(pickup.subtotalPen).replace(/\u00a0/g, ' '));
  });
});
