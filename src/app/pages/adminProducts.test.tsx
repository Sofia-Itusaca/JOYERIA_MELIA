import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { FxTestProvider } from '../../test/fx';
import { createProductsBackend, imageFile, sampleRow, STORAGE_BASE } from '../../test/fakeProductsBackend';

// Backend SIMULADO: estos tests no contactan con Supabase ni escriben en producción.
const backend = vi.hoisted(() => ({ current: null as ReturnType<typeof createProductsBackend> | null }));
vi.mock('../../lib/supabase', () => ({
  get supabase() {
    return backend.current!.client;
  },
}));
vi.mock('sonner', () => ({
  toast: Object.assign(vi.fn(), { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() }),
}));

import { toast } from 'sonner';
import { AdminCreateProduct } from './AdminCreateProduct';
import { AdminProductDetail } from './AdminProductDetail';
import { AdminDashboard } from './AdminDashboard';
import { resetProductSchemaCache } from '../../lib/productApi';

function renderAt(path: string, fx: { fail?: boolean } = {}) {
  const router = createMemoryRouter(
    [
      { path: '/admin', element: <AdminDashboard /> },
      { path: '/admin/crear-producto', element: <AdminCreateProduct /> },
      { path: '/admin/producto/:id', element: <AdminProductDetail /> },
    ],
    { initialEntries: [path] }
  );
  // Cotización de referencia (3.497): precios y compras habilitados, sin red.
  render(
    <FxTestProvider fail={fx.fail}>
      <RouterProvider router={router} />
    </FxTestProvider>
  );
  return router;
}

const st = () => backend.current!.state;
const writes = () => st().log.filter((l) => l.op === 'insert' || l.op === 'update');

async function fillValidForm() {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Nombre del producto *'), 'Anillo Aurora');
  await user.type(screen.getByLabelText('Descripción *'), 'Oro 18k');
  await user.type(screen.getByLabelText('Precio base (US$) *'), '57.1633'); // = S/ 199.90 de referencia
  await user.type(screen.getByLabelText('Stock *'), '7');
  return user;
}

beforeEach(() => {
  backend.current = createProductsBackend();
  resetProductSchemaCache();
  vi.mocked(toast.error).mockClear();
  vi.mocked(toast.success).mockClear();
});

describe('Crear producto (simulado)', () => {
  it('1. crea un producto válido con tallas e imagen, solo con columnas existentes', async () => {
    const router = renderAt('/admin/crear-producto');
    const user = await fillValidForm();
    await user.type(screen.getByLabelText('Nueva talla'), '6');
    await user.click(screen.getByRole('button', { name: 'Añadir talla' }));
    await user.type(screen.getByLabelText('Nueva talla'), '7');
    await user.click(screen.getByRole('button', { name: 'Añadir talla' }));
    await user.upload(screen.getByLabelText('Añadir imágenes de Oro'), imageFile('foto.png', 'image/png'));
    await screen.findByText('Nueva');

    await user.click(screen.getByRole('button', { name: 'Crear Producto' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/admin'));
    expect(st().rows).toHaveLength(1);
    const row = st().rows[0];
    expect(row).toMatchObject({ name: 'Anillo Aurora', price: 199.9, stock: 7, size: '6, 7', active: true, category: 'rings' });
    expect(row.product_code).toBe('PROD001'); // lo asigna la BD, no el formulario
    const insert = writes()[0].payload as Record<string, unknown>;
    expect(insert).not.toHaveProperty('product_code');
    expect(insert).not.toHaveProperty('sizes');
    const [obj] = [...st().objects];
    expect(obj).toMatch(/^[0-9a-f-]{36}\.webp$/); // se sube la versión optimizada, nunca el PNG original
    expect(row.image).toBe(STORAGE_BASE + obj);
  });

  it('2. rechaza datos incompletos sin llamar a Supabase', async () => {
    renderAt('/admin/crear-producto');
    await userEvent.setup().click(screen.getByRole('button', { name: 'Crear Producto' }));
    expect(await screen.findByText('El nombre es obligatorio.')).toBeInTheDocument();
    expect(screen.getByText('El precio base en US$ es obligatorio.')).toBeInTheDocument();
    expect(writes()).toHaveLength(0);
    expect(st().log.filter((l) => l.op === 'upload')).toHaveLength(0);
  });

  it('evita envíos duplicados (doble clic = un solo INSERT)', async () => {
    renderAt('/admin/crear-producto');
    await fillValidForm();
    const button = screen.getByRole('button', { name: 'Crear Producto' });
    fireEvent.click(button);
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(st().rows).toHaveLength(1));
    expect(writes().filter((w) => w.op === 'insert')).toHaveLength(1);
  });

  it('8. rechaza imágenes no válidas en el formulario', async () => {
    renderAt('/admin/crear-producto');
    const input = screen.getByLabelText('Añadir imágenes de Oro');
    fireEvent.change(input, { target: { files: [imageFile('doc.gif', 'image/gif')] } });
    expect(await screen.findByText(/formato no permitido/)).toBeInTheDocument();
    expect(screen.queryByText('Nueva')).not.toBeInTheDocument();
  });

  it('7. muestra errores de Supabase comprensibles y borra las imágenes subidas si el INSERT falla', async () => {
    renderAt('/admin/crear-producto');
    const user = await fillValidForm();
    await user.upload(screen.getByLabelText('Añadir imágenes de Oro'), imageFile('foto.png', 'image/png'));
    await screen.findByText('Nueva');
    st().nextError.insert = { code: '23514', message: 'violates check constraint' };
    await user.click(screen.getByRole('button', { name: 'Crear Producto' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/no cumple las reglas/)));
    expect(st().rows).toHaveLength(0);
    expect(st().objects.size).toBe(0); // sin huérfanos
  });

  it('7b. error de red al crear: mensaje de conexión', async () => {
    renderAt('/admin/crear-producto');
    const user = await fillValidForm();
    st().nextError.insert = 'network';
    await user.click(screen.getByRole('button', { name: 'Crear Producto' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/No se pudo conectar/)));
  });

  it('9. sin políticas de Storage (estado actual), la subida falla con un mensaje claro y no se crea nada', async () => {
    st().storagePolicies = false;
    renderAt('/admin/crear-producto');
    const user = await fillValidForm();
    await user.upload(screen.getByLabelText('Añadir imágenes de Oro'), imageFile('foto.png', 'image/png'));
    await screen.findByText('Nueva');
    await user.click(screen.getByRole('button', { name: 'Crear Producto' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/políticas de Storage/)));
    expect(st().rows).toHaveLength(0);
  });
});

describe('Editar producto (simulado)', () => {
  beforeEach(() => {
    st().rows = [sampleRow({ id: 'p-1', size: '3, 2, 1', length: null })];
    st().objects = new Set(['old-1.jpg']);
  });

  it('3. edita precio y stock: el UPDATE solo lleva esas columnas', async () => {
    renderAt('/admin/producto/p-1');
    const user = userEvent.setup();
    const price = await screen.findByLabelText('Precio base (US$) *');
    expect(screen.getByTestId('product-sku')).toHaveTextContent('PROD001');
    await user.clear(price);
    await user.type(price, '150.50'); // US$ → S/ 526.30 de referencia
    await user.clear(screen.getByLabelText('Stock *'));
    await user.type(screen.getByLabelText('Stock *'), '4');
    await user.click(screen.getByRole('button', { name: 'Guardar Cambios' }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Producto actualizado'));
    expect(writes()).toHaveLength(1);
    expect(writes()[0].payload).toEqual({ price: 526.3, stock: 4 });
    expect(st().rows[0]).toMatchObject({ price: 526.3, stock: 4, size: '3, 2, 1', product_code: 'PROD001' });
  });

  it('4/5. muestra las tallas existentes y las conserva al editar otro campo', async () => {
    renderAt('/admin/producto/p-1');
    const list = await screen.findByRole('list', { name: 'Tallas del producto' });
    expect(within(list).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Talla 3', 'Talla 2', 'Talla 1']);
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Nombre del producto *'), ' Plus');
    await user.click(screen.getByRole('button', { name: 'Guardar Cambios' }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0].payload).toEqual({ name: 'Anillo Solitario Plus' });
    expect(st().rows[0].size).toBe('3, 2, 1');
  });

  it('5b. añadir una talla conserva las anteriores', async () => {
    renderAt('/admin/producto/p-1');
    const user = userEvent.setup();
    await user.type(await screen.findByLabelText('Nueva talla'), '4');
    await user.click(screen.getByRole('button', { name: 'Añadir talla' }));
    await user.click(screen.getByRole('button', { name: 'Guardar Cambios' }));
    await waitFor(() => expect(st().rows[0].size).toBe('3, 2, 1, 4'));
  });

  it('sin cambios no envía nada', async () => {
    renderAt('/admin/producto/p-1');
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Guardar Cambios' }));
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith('No hay cambios que guardar'));
    expect(writes()).toHaveLength(0);
  });

  it('reemplazar una imagen borra la antigua solo si nadie más la usa', async () => {
    renderAt('/admin/producto/p-1');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Quitar imagen' }));
    await user.upload(screen.getByLabelText('Añadir imágenes de Oro'), imageFile('nueva.png', 'image/png'));
    await screen.findByText('Nueva');
    await user.click(screen.getByRole('button', { name: 'Guardar Cambios' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Producto actualizado'));
    const objects = [...st().objects];
    expect(objects).toHaveLength(1);
    expect(objects[0]).toMatch(/\.webp$/);
    expect(st().rows[0].image).toBe(STORAGE_BASE + objects[0]);
  });

  it('una imagen compartida con otro producto no se borra', async () => {
    st().rows.push(sampleRow({ id: 'p-2', product_code: 'PROD002' })); // usa old-1.jpg
    renderAt('/admin/producto/p-1');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Quitar imagen' }));
    await user.click(screen.getByRole('button', { name: 'Guardar Cambios' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Producto actualizado'));
    expect(st().objects.has('old-1.jpg')).toBe(true);
  });

  it('6. desactivar y activar (eliminación lógica, sin DELETE)', async () => {
    renderAt('/admin/producto/p-1');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Desactivar' }));
    await waitFor(() => expect(st().rows[0].active).toBe(false));
    expect(await screen.findByText('Inactivo')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Activar' }));
    await waitFor(() => expect(st().rows[0].active).toBe(true));
    expect(writes().map((w) => w.payload)).toEqual([{ active: false }, { active: true }]);
    expect(st().rows).toHaveLength(1);
  });

  it('desactivar y luego guardar el formulario no revierte el estado', async () => {
    renderAt('/admin/producto/p-1');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Desactivar' }));
    await screen.findByText('Inactivo');
    await user.type(screen.getByLabelText('Nombre del producto *'), '!');
    await user.click(screen.getByRole('button', { name: 'Guardar Cambios' }));
    await waitFor(() => expect(writes()).toHaveLength(2));
    expect(writes()[1].payload).toEqual({ name: 'Anillo Solitario!' });
    expect(st().rows[0].active).toBe(false);
  });

  it('10. una cuenta no administradora no puede modificar productos (RLS simulada)', async () => {
    st().role = 'client';
    st().rows[0].active = true;
    renderAt('/admin/producto/p-1');
    const user = userEvent.setup();
    const price = await screen.findByLabelText('Precio base (US$) *');
    await user.clear(price);
    await user.type(price, '1');
    await user.click(screen.getByRole('button', { name: 'Guardar Cambios' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/no tienes permisos/i)));
    expect(st().rows[0].price).toBe(120);

    await user.click(screen.getByRole('button', { name: 'Desactivar' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledTimes(2));
    expect(st().rows[0].active).toBe(true);
  });

  it('10b. sin sesión (anon) tampoco: error de permisos', async () => {
    st().role = 'anon';
    renderAt('/admin/producto/p-1');
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Desactivar' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/permisos/)));
    expect(st().rows[0].active).toBe(true);
  });

  it('producto inexistente: mensaje claro', async () => {
    renderAt('/admin/producto/no-existe');
    expect(await screen.findByText('Producto no encontrado')).toBeInTheDocument();
  });
});

describe('Flujo tras guardar (simulado)', () => {
  it('crear: espera al INSERT confirmado, vuelve a Productos y muestra el nuevo resaltado en la lista', async () => {
    st().rows = [sampleRow({ id: 'p-0', name: 'Collar Previo', product_code: 'PROD001' })];
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const original = backend.current!.client.from;
    backend.current!.client.from = ((table: string) => {
      const q = original(table);
      const single = q.single;
      q.single = async () => {
        await gate; // el INSERT queda pendiente hasta liberar la puerta
        return single();
      };
      return q;
    }) as typeof original;
    const router = renderAt('/admin/crear-producto');
    const user = await fillValidForm();
    await user.click(screen.getByRole('button', { name: 'Crear Producto' }));
    expect(await screen.findByRole('button', { name: 'Creando…' })).toBeDisabled();
    expect(router.state.location.pathname).toBe('/admin/crear-producto'); // nunca antes de confirmar
    release();
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin'));
    const created = st().rows.find((r) => r.name === 'Anillo Aurora')!;
    expect(router.state.location.state).toEqual({ highlightId: created.id });
    const row = (await screen.findByText('Anillo Aurora')).closest('tr')!;
    expect(row).toHaveAttribute('data-highlighted', 'true');
    expect(within(row).getByText(created.product_code!)).toBeInTheDocument();
    expect(screen.getByText('Collar Previo').closest('tr')).not.toHaveAttribute('data-highlighted');
  });

  it('crear con error: se queda en el formulario con lo escrito y muestra el mensaje', async () => {
    st().nextError.insert = { code: '23505', message: 'duplicate key value violates unique constraint' };
    const router = renderAt('/admin/crear-producto');
    const user = await fillValidForm();
    await user.click(screen.getByRole('button', { name: 'Crear Producto' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(router.state.location.pathname).toBe('/admin/crear-producto');
    expect(screen.getByLabelText('Nombre del producto *')).toHaveValue('Anillo Aurora');
    expect(screen.getByRole('button', { name: 'Crear Producto' })).toBeEnabled();
  });

  it('editar: tras el UPDATE confirmado vuelve a Productos con los datos nuevos y el producto resaltado', async () => {
    st().rows = [sampleRow({ id: 'p-1', name: 'Anillo Luna', product_code: 'PROD001', stock: 3 }), sampleRow({ id: 'p-2', name: 'Otro', product_code: 'PROD002' })];
    const router = renderAt('/admin/producto/p-1');
    const user = userEvent.setup();
    const stock = await screen.findByLabelText('Stock *');
    await user.clear(stock);
    await user.type(stock, '42');
    await user.click(screen.getByRole('button', { name: 'Guardar Cambios' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin'));
    expect(toast.success).toHaveBeenCalledWith('Producto actualizado');
    const row = (await screen.findByText('Anillo Luna')).closest('tr')!;
    expect(row).toHaveAttribute('data-highlighted', 'true');
    expect(within(row).getByText('42')).toBeInTheDocument();
  });

  it('editar con error: se queda en el formulario con lo escrito', async () => {
    st().rows = [sampleRow({ id: 'p-1', name: 'Anillo Luna', stock: 3 })];
    const router = renderAt('/admin/producto/p-1');
    const user = userEvent.setup();
    const stock = await screen.findByLabelText('Stock *');
    await user.clear(stock);
    await user.type(stock, '42');
    st().nextError.update = 'network';
    await user.click(screen.getByRole('button', { name: 'Guardar Cambios' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringMatching(/No se pudo conectar/)));
    expect(router.state.location.pathname).toBe('/admin/producto/p-1');
    expect(screen.getByLabelText('Stock *')).toHaveValue('42');
    expect(st().rows[0].stock).toBe(3);
  });

  it('editar sin cambios: no guarda nada y se queda en el formulario', async () => {
    st().rows = [sampleRow({ id: 'p-1', name: 'Anillo Luna' })];
    const router = renderAt('/admin/producto/p-1');
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Guardar Cambios' }));
    await waitFor(() => expect(toast.info).toHaveBeenCalledWith('No hay cambios que guardar'));
    expect(router.state.location.pathname).toBe('/admin/producto/p-1');
  });
});

describe('Panel (simulado)', () => {
  it('lista productos reales, incluidos inactivos, con SKU y precio en S/', async () => {
    st().rows = [
      sampleRow({ id: 'a', name: 'Activo', product_code: 'PROD001', price: 120 }),
      sampleRow({ id: 'b', name: 'Oculto', product_code: 'PROD002', active: false }),
    ];
    renderAt('/admin');
    expect(await screen.findByText('Oculto')).toBeInTheDocument();
    expect(screen.getByText('PROD002')).toBeInTheDocument();
    expect(screen.getAllByText(/S\/\s?120\.00/).length).toBeGreaterThan(0);
    expect(screen.getByText('Inactivo')).toBeInTheDocument();
  });

  it('desactiva desde la tabla', async () => {
    st().rows = [sampleRow({ id: 'a', name: 'Activo' })];
    renderAt('/admin');
    await userEvent.setup().click(await screen.findByRole('button', { name: 'Desactivar Activo' }));
    await waitFor(() => expect(st().rows[0].active).toBe(false));
    expect(await screen.findByText('Inactivo')).toBeInTheDocument();
  });

  it('error al cargar: mensaje y reintento', async () => {
    st().nextError.select = 'network';
    renderAt('/admin');
    expect(await screen.findByRole('alert')).toHaveTextContent(/No se pudo conectar/);
    await userEvent.setup().click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(await screen.findByText('No se encontraron productos')).toBeInTheDocument();
  });
});

describe('H7 · Precio base en US$ (simulado)', () => {
  it('muestra el precio de venta en soles con la cotización oficial vigente', async () => {
    renderAt('/admin/crear-producto');
    await userEvent.setup().type(await screen.findByLabelText('Precio base (US$) *'), '100');
    expect(await screen.findByTestId('sale-pen')).toHaveTextContent(/Precio de venta hoy: S\/\s?349\.70 \(TC BCRP 23\/12\/2026: 3\.497\)/);
  });

  it('sin cotización vigente indica que no hay precio de venta en soles', async () => {
    renderAt('/admin/crear-producto', { fail: true });
    await userEvent.setup().type(await screen.findByLabelText('Precio base (US$) *'), '100');
    expect(await screen.findByTestId('sale-pen')).toHaveTextContent('Precio de venta en soles no disponible');
  });

  it('valida decimales, signos y límites antes de llamar a Supabase', async () => {
    renderAt('/admin/crear-producto');
    const user = await fillValidForm();
    const price = screen.getByLabelText('Precio base (US$) *');
    for (const [text, msg] of [['12.34567', /4 decimales/], ['-3', /solo números/], ['0', /mayor que 0/], ['2000000', /máximo/]] as const) {
      await user.clear(price);
      await user.type(price, text);
      await user.click(screen.getByRole('button', { name: 'Crear Producto' }));
      await waitFor(() => expect(document.getElementById('priceUsd-error')).toHaveTextContent(msg));
    }
    expect(writes()).toHaveLength(0);
  });

  it('sin G1, avisa cuando el US$ escrito se guardará como el equivalente más cercano', async () => {
    renderAt('/admin/crear-producto');
    await userEvent.setup().type(await screen.findByLabelText('Precio base (US$) *'), '500.0001');
    expect(await screen.findByText(/se guardará como US\$ 500 \(precio de referencia S\/\s?1,748\.50 a 3\.497\)/)).toBeInTheDocument();
  });

  it('con G1 (columna price_usd): crear guarda price_usd exacto y price de referencia; sin aviso', async () => {
    st().columns.add('price_usd');
    const router = renderAt('/admin/crear-producto');
    const user = await fillValidForm();
    const price = screen.getByLabelText('Precio base (US$) *');
    await user.clear(price);
    await user.type(price, '500.0001');
    await waitFor(() => expect(screen.queryByText(/se guardará como/)).not.toBeInTheDocument());
    await user.click(screen.getByRole('button', { name: 'Crear Producto' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin'));
    expect(writes()[0].payload).toMatchObject({ price_usd: 500.0001, price: 1748.5 });
  });

  it('con G1: editar solo el stock no envía ninguna columna de precio', async () => {
    st().columns.add('price_usd');
    st().rows = [sampleRow({ id: 'p-1', price: 2499, price_usd: 714.6125 })];
    renderAt('/admin/producto/p-1');
    const user = userEvent.setup();
    expect(await screen.findByLabelText('Precio base (US$) *')).toHaveValue('714.6125');
    await user.clear(screen.getByLabelText('Stock *'));
    await user.type(screen.getByLabelText('Stock *'), '3');
    await user.click(screen.getByRole('button', { name: 'Guardar Cambios' }));
    await waitFor(() => expect(writes()).toHaveLength(1));
    expect(writes()[0].payload).toEqual({ stock: 3 });
    expect(st().rows[0]).toMatchObject({ price: 2499, price_usd: 714.6125 });
  });
});
