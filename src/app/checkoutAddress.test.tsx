import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createSupabaseMock } from '../test/mockSupabase';
import { createProductsBackend, sampleRow } from '../test/fakeProductsBackend';
import { testQuote, TEST_NOW } from '../test/fx';

/**
 * Dirección del cliente (perfil y checkout) y orden del checkout, con la aplicación COMPLETA.
 * Supabase, el tipo de cambio y el número de la tienda están simulados: no hay red.
 */
const h = vi.hoisted(() => ({ client: null as unknown, number: '987 654 321' }));
vi.mock('../lib/supabase', () => ({
  get supabase() {
    return h.client;
  },
}));
vi.mock('./config/storeContact', () => ({
  get STORE_WHATSAPP() {
    return h.number;
  },
}));

import App from './App';
import { router } from './routes';

const HELP = 'Te abriremos WhatsApp con el resumen de tu pedido para que lo envíes a la tienda. El pago se coordina directamente con la tienda por ese chat.';
const COST = 'El costo del delivery se coordinará por WhatsApp.';
/** Mensajes retirados de la tienda: cotización BCRP, pago contra entrega y envío gratis. */
const BANNED = /BCRP|venta SBS|al momento de (la entrega|recibir)|gratis|Método de pago/i;
const CLIENT = { id: 'cliente-1', email: 'cliente@example.test', password: 'clave-1', isAdmin: false };
const SAVED = { delivery_address: { line: 'Av. Primavera 120', district: 'Surco, Lima', reference: '' } };

let auth: ReturnType<typeof createSupabaseMock>;

function setup({ session = true, metadata = {} as Record<string, unknown> } = {}) {
  auth = createSupabaseMock();
  auth.state.accounts.push(CLIENT);
  if (session) auth.state.persisted = { access_token: 't', user: { id: CLIENT.id, email: CLIENT.email, user_metadata: metadata } };
  const products = createProductsBackend();
  products.state.role = 'client';
  products.state.rows = [sampleRow({ id: 'a1', name: 'Anillo Aurora', category: 'rings', price: 100, size: null })];
  h.client = {
    auth: auth.client.auth,
    storage: products.client.storage,
    rpc: auth.client.rpc,
    from: (table: string) => (table === 'products' ? products.client.from(table) : auth.client.from(table)),
  };
  localStorage.setItem('joyasMeliaCart', JSON.stringify({ v: 3, lines: [{ productId: 'a1', quantity: 3, selectedMaterial: 'gold', addedAt: 1 }] }));
}

async function open(path: string) {
  await act(() => router.navigate(path));
  render(<App />);
  return userEvent.setup();
}
/** Vuelve a montar la aplicación con lo que quedó guardado, como al recargar la página. */
async function reload(path: string) {
  cleanup();
  return open(path);
}

const pickup = () => screen.findByRole('radio', { name: /Recojo en tienda/ });
const delivery = () => screen.findByRole('radio', { name: /Delivery/ });
const send = () => screen.findByRole('button', { name: 'Enviar pedido por WhatsApp' });
const cartLines = () => JSON.parse(localStorage.getItem('joyasMeliaCart')!).lines;

async function fillAddress(user: ReturnType<typeof userEvent.setup>, values: Record<string, string>) {
  const dialog = await screen.findByRole('dialog', { name: /dirección/ });
  for (const [label, value] of Object.entries(values)) {
    const input = within(dialog).getByLabelText(new RegExp(label));
    await user.clear(input);
    await user.type(input, value);
  }
  return dialog;
}

beforeEach(() => {
  h.number = '987 654 321';
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(TEST_NOW);
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  vi.stubGlobal('ResizeObserver', class { observe() {} unobserve() {} disconnect() {} });
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ quote: testQuote() }), { status: 200 })));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  localStorage.clear();
});

describe('Perfil: dirección', () => {
  it('Información y Dirección abren cada una su propio formulario', async () => {
    setup({ metadata: SAVED });
    const user = await open('/perfil');
    const panel = async (name: string) => {
      await user.click(await screen.findByRole('tab', { name }));
      return screen.findByRole('tabpanel', { name });
    };

    await user.click(within(await panel('Información')).getByRole('button', { name: 'Editar' }));
    const personal = await screen.findByRole('dialog', { name: 'Editar Información' });
    expect(within(personal).getByLabelText(/Nombre/)).toBeInTheDocument();
    expect(within(personal).queryByLabelText(/calle|Distrito|Referencia/)).not.toBeInTheDocument();
    await user.click(within(personal).getByRole('button', { name: 'Cerrar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());

    await user.click(within(await panel('Dirección')).getByRole('button', { name: 'Editar' }));
    const address = await screen.findByRole('dialog', { name: 'Editar dirección' });
    expect(screen.queryByText('Editar Información')).not.toBeInTheDocument();
    expect(within(address).getByLabelText(/calle/)).toHaveValue('Av. Primavera 120');
    expect(within(address).queryByLabelText(/Nombre|Email/)).not.toBeInTheDocument();
  });

  it('se registra, persiste al recargar y se edita, siempre en la cuenta propia', async () => {
    setup();
    let user = await open('/perfil');
    await user.click(await screen.findByRole('tab', { name: 'Dirección' }));
    expect(screen.getByText('Aún no disponible')).toBeInTheDocument();
    expect(screen.getByText('Sin registrar')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Agregar dirección' }));
    await fillAddress(user, { calle: ' Av. Primavera 120 ', Distrito: 'Surco, Lima', Referencia: 'Frente al parque', Teléfono: '999 111 222' });
    await user.click(screen.getByRole('button', { name: 'Guardar dirección' }));

    expect(await screen.findByText('Av. Primavera 120, Surco, Lima (Ref.: Frente al parque)')).toBeInTheDocument();
    expect(screen.getByText('999 111 222')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    // Sin identificador de usuario en la escritura: la cuenta la determina la sesión.
    expect(auth.client.auth.updateUser.mock.calls).toEqual([
      [{ data: { delivery_address: { line: 'Av. Primavera 120', district: 'Surco, Lima', reference: 'Frente al parque' } } }],
    ]);
    // Del perfil solo cambia el teléfono, y solo en la fila propia.
    expect(auth.state.profileUpdates).toEqual([{ changes: { phone: '999 111 222' }, filter: ['id', CLIENT.id] }]);

    user = await reload('/perfil');
    await user.click(await screen.findByRole('tab', { name: 'Dirección' }));
    expect(await screen.findByText(/Av\. Primavera 120, Surco, Lima/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Editar' }));
    const dialog = await screen.findByRole('dialog', { name: 'Editar dirección' });
    expect(within(dialog).getByLabelText(/calle/)).toHaveValue('Av. Primavera 120');
    await fillAddress(user, { calle: 'Jr. Unión 45' });
    await user.click(screen.getByRole('button', { name: 'Guardar dirección' }));
    expect(await screen.findByText(/^Jr\. Unión 45, Surco, Lima/)).toBeInTheDocument();
    expect(screen.queryByText(/Primavera/)).not.toBeInTheDocument();
  });

  it('valida los obligatorios y, si el servidor falla, lo explica sin cerrar ni perder lo escrito', async () => {
    setup();
    const user = await open('/perfil');
    await user.click(await screen.findByRole('tab', { name: 'Dirección' }));
    await user.click(screen.getByRole('button', { name: 'Agregar dirección' }));
    await user.click(await screen.findByRole('button', { name: 'Guardar dirección' }));
    expect(screen.getByText('Escribe la calle y el número.')).toBeInTheDocument();
    expect(screen.getByText('Escribe el distrito y la ciudad.')).toBeInTheDocument();
    expect(auth.client.auth.updateUser).not.toHaveBeenCalled();

    auth.state.accountError = { status: 500, message: 'internal: relation auth.users' };
    await fillAddress(user, { calle: 'Av. Primavera 120', Distrito: 'Surco' });
    await user.click(screen.getByRole('button', { name: 'Guardar dirección' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('No se pudo guardar la dirección. Inténtalo de nuevo.');
    expect(alert).not.toHaveTextContent(/auth\.users/);
    expect(screen.getByLabelText(/calle/)).toHaveValue('Av. Primavera 120');
  });
});

describe('Checkout: orden y entrega', () => {
  it('resumen → entrega → confirmación, sin entrega preseleccionada y sin poder enviar', async () => {
    setup({ metadata: SAVED });
    await open('/checkout');
    await screen.findByText('Anillo Aurora');
    expect(screen.getAllByRole('heading', { level: 2 }).map((x) => x.textContent)).toEqual([
      'Resumen del pedido', 'Forma de entrega', 'Confirmación del pedido',
    ]);
    expect(await pickup()).not.toBeChecked();
    expect(await delivery()).not.toBeChecked();
    expect(screen.getByText('Elige una forma de entrega para continuar.')).toBeInTheDocument();
    expect(await send()).toBeDisabled();
  });

  it('el costo del delivery solo se avisa con Delivery elegido y nunca suma ni promete envío gratis', async () => {
    setup({ metadata: SAVED });
    // Compra por encima del antiguo umbral de S/ 5,000.
    localStorage.setItem('joyasMeliaCart', JSON.stringify({ v: 3, lines: [{ productId: 'a1', quantity: 80, selectedMaterial: 'gold', addedAt: 1 }] }));
    const user = await open('/checkout');
    await screen.findByText('Anillo Aurora');
    const total = () => within(screen.getByRole('region', { name: 'Resumen del pedido' })).getByText('Total').parentElement!.textContent;
    const before = total();
    expect(Number(before!.replace(/[^\d.]/g, ''))).toBeGreaterThan(5000);
    expect(screen.queryByText(COST)).not.toBeInTheDocument();

    await user.click(await delivery());
    expect(screen.getByText(COST)).toBeInTheDocument();
    expect(total()).toBe(before);
    expect(document.body).not.toHaveTextContent(BANNED);

    await user.click(await pickup());
    expect(screen.queryByText(COST)).not.toBeInTheDocument();
    expect(total()).toBe(before);
    expect(document.body).not.toHaveTextContent(BANNED);
  });

  it('Recojo en tienda no pide dirección', async () => {
    setup();
    const user = await open('/checkout');
    await user.click(await pickup());
    expect(await pickup()).toBeChecked();
    expect(screen.queryByRole('button', { name: 'Agregar dirección' })).not.toBeInTheDocument();
    await waitFor(async () => expect(await send()).toBeEnabled());
  });

  it('Delivery sin dirección: no se puede confirmar; al agregarla queda elegido y el carrito se conserva', async () => {
    setup();
    const openWindow = vi.spyOn(window, 'open').mockImplementation(() => ({ opener: null }) as unknown as Window);
    const user = await open('/checkout');
    await user.click(await delivery());
    expect(await delivery()).not.toBeChecked();
    expect(screen.getByText('Para Delivery necesitas una dirección.')).toBeInTheDocument();
    expect(await send()).toBeDisabled();

    // Cerrar sin guardar no cambia nada.
    await user.click(screen.getByRole('button', { name: 'Agregar dirección' }));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Cerrar' }));
    expect(await send()).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'Agregar dirección' }));
    await fillAddress(user, { calle: 'Av. Primavera 120', Distrito: 'Surco, Lima' });
    await user.click(screen.getByRole('button', { name: 'Guardar dirección' }));

    expect(await screen.findByText('Av. Primavera 120, Surco, Lima')).toBeInTheDocument();
    expect(await delivery()).toBeChecked();
    expect(router.state.location.pathname).toBe('/checkout');
    expect(cartLines()).toMatchObject([{ productId: 'a1', quantity: 3 }]);
    expect(screen.getByText(/Cantidad: 3/)).toBeInTheDocument();

    await waitFor(async () => expect(await send()).toBeEnabled());
    await user.click(await send());
    await user.click(await screen.findByRole('button', { name: 'Abrir WhatsApp' }));
    expect(openWindow).toHaveBeenCalledTimes(1);
    expect(new URL(String(openWindow.mock.calls[0][0])).searchParams.get('text')).toContain('Dirección: Av. Primavera 120, Surco, Lima');
    openWindow.mockRestore();

    // El perfil muestra la misma dirección sin recargar.
    await act(() => router.navigate('/perfil'));
    await user.click(await screen.findByRole('tab', { name: 'Dirección' }));
    expect(screen.getByText('Av. Primavera 120, Surco, Lima')).toBeInTheDocument();
  });

  it('con dirección guardada, Delivery se elige directamente y la dirección se puede editar', async () => {
    setup({ metadata: SAVED });
    const user = await open('/checkout');
    await screen.findByText('Anillo Aurora');
    await user.click(await delivery());
    expect(await delivery()).toBeChecked();
    expect(screen.getByText('Av. Primavera 120, Surco, Lima')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Editar dirección' }));
    await fillAddress(user, { calle: 'Jr. Unión 45' });
    await user.click(screen.getByRole('button', { name: 'Guardar dirección' }));
    expect(await screen.findByText('Jr. Unión 45, Surco, Lima')).toBeInTheDocument();
    expect(await delivery()).toBeChecked();
  });

  it('un doble toque en Guardar solo escribe una vez', async () => {
    setup();
    const user = await open('/checkout');
    await user.click(await delivery());
    await user.click(screen.getByRole('button', { name: 'Agregar dirección' }));
    await fillAddress(user, { calle: 'Av. Primavera 120', Distrito: 'Surco, Lima' });
    const form = screen.getByRole('button', { name: 'Guardar dirección' }).closest('form')!;
    act(() => { form.requestSubmit(); form.requestSubmit(); });
    expect(await screen.findByText('Av. Primavera 120, Surco, Lima')).toBeInTheDocument();
    expect(auth.client.auth.updateUser).toHaveBeenCalledTimes(1);
  });

  it('sin sesión, Delivery lleva al login y al entrar se vuelve al checkout con el carrito', async () => {
    setup({ session: false });
    const user = await open('/checkout');
    await user.click(await delivery());
    const section = screen.getByRole('region', { name: 'Forma de entrega' });
    await user.click(within(section).getByRole('button', { name: 'Iniciar sesión' }));
    expect(router.state.location.pathname).toBe('/login');
    await user.type(await screen.findByLabelText('Email'), CLIENT.email);
    await user.type(screen.getByLabelText('Contraseña'), CLIENT.password);
    await user.click(screen.getByRole('button', { name: 'Iniciar Sesión' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/checkout'));
    expect(await screen.findByText(/Cantidad: 3/)).toBeInTheDocument();
  });

  it('sin número de WhatsApp avisa y no permite enviar aunque todo lo demás esté completo', async () => {
    h.number = '';
    setup();
    const user = await open('/checkout');
    await user.click(await pickup());
    expect(await screen.findByText(/número de WhatsApp de la tienda aún no está configurado/)).toBeInTheDocument();
    expect(await send()).toBeDisabled();
  });
});

describe('Checkout: ayuda del foco', () => {
  it('el texto solo aparece al pulsarlo; tocar dentro no lo cierra y X, fuera y Escape sí', async () => {
    setup();
    const user = await open('/checkout');
    const bulb = await screen.findByRole('button', { name: 'Cómo se envía el pedido' });
    expect(screen.queryByText(HELP)).not.toBeInTheDocument();
    const closed = () => waitFor(() => expect(screen.queryByText(HELP)).not.toBeInTheDocument());

    await user.click(bulb);
    await user.click(await screen.findByText(HELP));
    expect(screen.getByText(HELP)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cerrar ayuda' }));
    await closed();

    await user.click(bulb);
    await screen.findByText(HELP);
    await user.click(screen.getByRole('heading', { level: 1 }));
    await closed();

    bulb.focus();
    await user.keyboard('{Enter}');
    await screen.findByText(HELP);
    await user.keyboard('{Escape}');
    await closed();
    expect(bulb).toHaveFocus();
  });
});
