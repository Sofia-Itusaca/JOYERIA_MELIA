import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { FavoritesProvider } from '../context/FavoritesContext';
import { FxTestProvider, testQuote } from '../../test/fx';
import { createProductsBackend, sampleRow } from '../../test/fakeProductsBackend';
import { formatPEN, normalizeProduct } from '../../lib/products';
import { salePen } from '../../lib/pricing';
import type { CartItem } from '../types';

/**
 * Coherencia de precios: el mismo producto con la misma cotización muestra el MISMO
 * importe en soles en catálogo, ficha, carrito y checkout; y el checkout envía al
 * servidor solo productos, cantidades y opciones (sin precios).
 * Todo simulado: sin Supabase ni BCRP reales.
 */
const backend = vi.hoisted(() => ({ current: null as ReturnType<typeof createProductsBackend> | null }));
const rpc = vi.hoisted(() => vi.fn());
vi.mock('../../lib/supabase', () => ({
  get supabase() {
    return { ...backend.current!.client, rpc };
  },
}));

const app = vi.hoisted(() => ({
  cart: [] as CartItem[],
  clearCart: vi.fn(),
  refreshCartProducts: vi.fn(async () => undefined),
}));
vi.mock('../context/AppContext', () => ({
  useApp: () => ({
    addToCart: vi.fn(),
    currentUser: { id: 'u1', name: 'Cliente Demo', phone: '999 000 000', address: 'Dirección demo', role: 'customer' },
    cart: app.cart,
    cartStatus: 'ready',
    refreshCartProducts: app.refreshCartProducts,
    clearCart: app.clearCart,
    isCartOpen: true,
    closeCart: vi.fn(),
    toggleCart: vi.fn(),
    updateCartQuantity: vi.fn(),
    removeFromCart: vi.fn(),
  }),
}));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() } }));
// Número de prueba (ficticio) del dueño; en el proyecto sigue PENDIENTE (vacío).
const cfg = vi.hoisted(() => ({ number: '987 654 321' }));
vi.mock('../config/storeContact', () => ({
  get STORE_WHATSAPP() {
    return cfg.number;
  },
}));

import { CatalogPage } from './CatalogPage';
import { ProductPage } from './ProductPage';
import { CheckoutPage } from './CheckoutPage';
import { CartSidebar } from '../components/CartSidebar';
import { registerOrder } from '../../lib/orderApi';
import { toast } from 'sonner';

// Producto real del catálogo (PROD002, S/ 3,299 en la instantánea del 22-12-2026).
const ROW = sampleRow({ id: 'prod-002', name: 'Pieza de prueba', price: 3299, product_code: 'PROD002', size: null });
const CHEAP = sampleRow({ id: 'prod-007', name: 'Pieza económica', price: 899, product_code: 'PROD007', size: null });
const PRODUCT = normalizeProduct(ROW);
const CHEAP_PRODUCT = normalizeProduct(CHEAP);

const norm = (s: string) => s.replace(/\s+/g, ' ').trim();
const cartLine = (product = PRODUCT, quantity = 1): CartItem => ({ productId: product.id, product, quantity, selectedMaterial: 'gold' });

function renderAt(path: string, rate: number) {
  const router = createMemoryRouter(
    [
      { path: '/catalogo', element: <CatalogPage /> },
      { path: '/producto/:id', element: <ProductPage /> },
      { path: '/carrito', element: <CartSidebar /> },
      { path: '/checkout', element: <CheckoutPage /> },
      { path: '/', element: <p>Inicio</p> },
    ],
    { initialEntries: [path] }
  );
  return render(
    <FxTestProvider quote={testQuote(rate, '2026-12-23')}><FavoritesProvider userId={null}>
      <RouterProvider router={router} />
    </FavoritesProvider></FxTestProvider>
  );
}

beforeEach(() => {
  backend.current = createProductsBackend();
  backend.current.state.role = 'anon';
  backend.current.state.rows = [ROW, CHEAP];
  app.cart = [];
  rpc.mockReset();
  app.clearCart.mockClear();
  cfg.number = '987 654 321';
  vi.mocked(toast.info).mockClear();
});

describe.each([3.497, 3.6, 3.4])('Coherencia con cotización %s', (rate) => {
  const expected = norm(formatPEN(salePen(PRODUCT, rate)));

  it('catálogo, ficha, carrito y checkout muestran el mismo precio en soles', async () => {
    const seen: string[] = [];

    const catalog = renderAt('/catalogo', rate);
    expect(await screen.findAllByText(expected)).not.toHaveLength(0);
    seen.push('catálogo');
    catalog.unmount();

    const detail = renderAt('/producto/prod-002', rate);
    expect(await screen.findAllByText(expected)).not.toHaveLength(0);
    seen.push('ficha');
    detail.unmount();

    app.cart = [cartLine()];
    const cart = renderAt('/carrito', rate);
    // Línea y subtotal del panel del carrito.
    await waitFor(() => expect(screen.getAllByText(expected).length).toBeGreaterThanOrEqual(2));
    seen.push('carrito');
    cart.unmount();

    const checkout = renderAt('/checkout', rate);
    await waitFor(() => expect(screen.getAllByText(expected).length).toBeGreaterThanOrEqual(2));
    seen.push('checkout');
    checkout.unmount();

    expect(seen).toEqual(['catálogo', 'ficha', 'carrito', 'checkout']);
  });
});

function mockWindowOpen() {
  const win = { opener: {} as unknown };
  return vi.spyOn(window, 'open').mockImplementation(() => win as unknown as Window);
}
const sentText = (spy: ReturnType<typeof mockWindowOpen>, call = 0) => {
  const url = new URL(String(spy.mock.calls[call][0]));
  return { url, text: url.searchParams.get('text') ?? '' };
};

describe('Checkout → pedido por WhatsApp', () => {
  it('orden: resumen, forma de entrega y confirmación; sin métodos de pago', async () => {
    app.cart = [cartLine()];
    renderAt('/checkout', 3.497);
    const headings = (await screen.findAllByRole('heading', { level: 2 })).map((h) => h.textContent);
    expect(headings).toEqual(['Resumen del pedido', 'Forma de entrega', 'Confirmación del pedido']);
    expect(screen.queryByText(/Método de Pago/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/al momento de la entrega/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/efectivo|tarjetas/i)).not.toBeInTheDocument();
  });

  it('abre wa.me con el número del dueño y el resumen calculado por la app; no registra ni vacía el carrito', async () => {
    const open = mockWindowOpen();
    app.cart = [cartLine(PRODUCT, 2), cartLine(CHEAP_PRODUCT, 1)];
    const unit = Math.round(salePen(PRODUCT, 3.6) * 100) / 100;
    const cheap = Math.round(salePen(CHEAP_PRODUCT, 3.6) * 100) / 100;
    const subtotal = (Math.round(unit * 100) * 2 + Math.round(cheap * 100)) / 100;
    renderAt('/checkout', 3.6);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('radio', { name: /Recojo en tienda/ }));
    const send = await screen.findByRole('button', { name: 'Enviar pedido por WhatsApp' });
    await waitFor(() => expect(send).toBeEnabled());
    await user.click(send);
    expect(open).not.toHaveBeenCalled(); // primero se confirman los datos
    await user.click(await screen.findByRole('button', { name: 'Abrir WhatsApp' }));

    expect(open).toHaveBeenCalledTimes(1);
    const { url, text } = sentText(open);
    expect(url.origin + url.pathname).toBe('https://wa.me/51987654321');
    const pen = (n: number) => norm(formatPEN(n));
    expect(norm(text)).toContain('Hola, Joyas Meliá. Quiero realizar el siguiente pedido:');
    expect(norm(text)).toContain(`- Pieza de prueba Material: Oro Cantidad: 2 Precio unitario: ${pen(unit)} Subtotal: ${pen(unit * 2)}`);
    expect(norm(text)).toContain(`- Pieza económica Material: Oro Cantidad: 1 Precio: ${pen(cheap)}`);
    expect(norm(text)).toContain(`Subtotal: ${pen(subtotal)} TOTAL: ${pen(subtotal)}`);
    expect(norm(text)).toContain('ENTREGA: Recojo en tienda');
    expect(text).not.toContain('Dirección');
    expect(norm(text)).toContain('Quedo atento/a a las indicaciones para realizar el pago. Gracias.');
    expect(rpc).not.toHaveBeenCalled();
    expect(app.clearCart).not.toHaveBeenCalled();
    expect(vi.mocked(toast.info)).toHaveBeenCalledWith(expect.stringContaining('Envía el mensaje para que la tienda lo confirme'));
    expect(vi.mocked(toast.info).mock.calls[0][0]).not.toMatch(/confirmado|pagado|realizado/i);
    open.mockRestore();
  });

  it('delivery: el total son solo los productos y el costo queda por coordinar', async () => {
    const open = mockWindowOpen();
    app.cart = [cartLine(CHEAP_PRODUCT, 1)];
    renderAt('/checkout', 3.4);
    const user = userEvent.setup();
    await user.click((await screen.findByText('Delivery')).closest('button')!);
    const summary = screen.getByRole('region', { name: 'Resumen del pedido' });
    await waitFor(() => expect(within(summary).getAllByText(norm(formatPEN(874.06)))).toHaveLength(3));
    expect(within(summary).queryByText(/envío/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Enviar pedido por WhatsApp' }));
    await user.click(await screen.findByRole('button', { name: 'Abrir WhatsApp' }));
    const { text } = sentText(open);
    expect(norm(text)).toContain(`Subtotal: ${norm(formatPEN(874.06))} TOTAL: ${norm(formatPEN(874.06))}`);
    expect(norm(text)).toContain('ENTREGA: Delivery Dirección: Dirección demo Costo del delivery: por coordinar por WhatsApp');
    open.mockRestore();
  });

  it('un segundo toque inmediato no abre otra conversación', async () => {
    const open = mockWindowOpen();
    app.cart = [cartLine()];
    renderAt('/checkout', 3.497);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('radio', { name: /Recojo en tienda/ }));
    const send = await screen.findByRole('button', { name: 'Enviar pedido por WhatsApp' });
    await waitFor(() => expect(send).toBeEnabled());
    await user.click(send);
    await user.click(await screen.findByRole('button', { name: 'Abrir WhatsApp' }));
    await user.click(send);
    await user.click(await screen.findByRole('button', { name: 'Abrir WhatsApp' }));
    expect(open).toHaveBeenCalledTimes(1);
    open.mockRestore();
  });

  it('sin número configurado (estado actual del proyecto) el botón queda deshabilitado y lo explica', async () => {
    cfg.number = '';
    const open = mockWindowOpen();
    app.cart = [cartLine()];
    renderAt('/checkout', 3.497);
    expect(await screen.findByText(/número de WhatsApp de la tienda aún no está configurado/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enviar pedido por WhatsApp' })).toBeDisabled();
    expect(open).not.toHaveBeenCalled();
    open.mockRestore();
  });

  it('sin cotización vigente el checkout no permite enviar ni muestra importes', async () => {
    app.cart = [cartLine()];
    const router = createMemoryRouter([{ path: '/checkout', element: <CheckoutPage /> }], { initialEntries: ['/checkout'] });
    render(
      <FxTestProvider fail><FavoritesProvider userId={null}>
        <RouterProvider router={router} />
      </FavoritesProvider></FxTestProvider>
    );
    expect(await screen.findByText(/compras están pausadas/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enviar pedido por WhatsApp' })).toBeDisabled();
    expect(screen.queryByText(/S\/\s?3,299/)).not.toBeInTheDocument();
  });
});

describe('registerOrder → create_order (conservado; el checkout no lo usa hasta aplicar G2)', () => {
  it('envía solo productos, cantidades y opciones, más el total esperado y la fecha de la cotización', async () => {
    rpc.mockResolvedValue({ data: [{ order_total: 100 }], error: null });
    const res = await registerOrder({
      items: [cartLine(PRODUCT, 2), cartLine(CHEAP_PRODUCT, 1)],
      deliveryMethod: 'pickup',
      idempotencyKey: 'k-1',
      expectedTotal: 100,
      expectedRateDate: '2026-12-23',
    });
    expect(res).toEqual({ ok: true, total: 100 });
    const [fn, args] = rpc.mock.calls[0];
    expect(fn).toBe('create_order');
    expect(args).toMatchObject({ p_delivery_method: 'pickup', p_expected_total: 100, p_expected_rate_date: '2026-12-23', p_idempotency_key: 'k-1' });
    expect(args.p_items).toEqual([
      { product_id: 'prod-002', quantity: 2, material: 'gold', size: null, length: null },
      { product_id: 'prod-007', quantity: 1, material: 'gold', size: null, length: null },
    ]);
    expect(JSON.stringify(args.p_items)).not.toMatch(/price|unit|total|pen|usd/i);
  });

  it('traduce los errores del servidor (función inexistente, precio cambiado, sin stock)', async () => {
    const base = { items: [cartLine()], deliveryMethod: 'pickup' as const, idempotencyKey: 'k', expectedTotal: 1, expectedRateDate: '2026-12-23' };
    for (const [error, reason] of [
      [{ code: 'PGRST202', message: 'Could not find the function public.create_order' }, 'not_enabled'],
      [{ code: 'P0001', message: 'PRICE_CHANGED' }, 'price_changed'],
      [{ code: 'P0001', message: 'OUT_OF_STOCK' }, 'unavailable'],
      [{ code: 'XX000', message: 'otro' }, 'error'],
    ] as const) {
      rpc.mockResolvedValueOnce({ data: null, error });
      expect(await registerOrder(base)).toMatchObject({ ok: false, reason });
    }
  });
});
