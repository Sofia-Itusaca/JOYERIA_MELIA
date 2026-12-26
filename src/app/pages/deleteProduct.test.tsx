import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { createProductsBackend, sampleRow, STORAGE_BASE } from '../../test/fakeProductsBackend';
import type { ProductRow } from '../../lib/products';

// Backend SIMULADO (F1.2): no contacta con Supabase ni borra nada real.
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
import { AdminProductDetail } from './AdminProductDetail';
import { AdminDashboard } from './AdminDashboard';
import { deleteProductPermanently, resetProductSchemaCache } from '../../lib/productApi';

const st = () => backend.current!.state;
const rpcCalls = () => st().log.filter((l) => l.op === 'rpc:admin_delete_product');
const removeCalls = () => st().log.filter((l) => l.op === 'remove');

const EXCLUSIVE = STORAGE_BASE + '0d9f1c2e-3b4a-4c5d-8e6f-7a8b9c0d1e2f.png';
const SHARED = STORAGE_BASE + 'compartida.jpg';
const EXTERNAL = 'https://images.unsplash.com/photo-123';
const BLOB = 'blob:http://localhost:5174/abc';

/** 3 productos: el de prueba (inactivo) comparte una imagen con PROD001. */
function seed() {
  const target = sampleRow({
    id: 'p-test', name: 'PRUEBA TÉCNICA F1 - NO COMPRAR', product_code: 'PROD014', active: false, price: 2.5, stock: 0,
    image: EXCLUSIVE,
    materials: [{ type: 'gold', images: [EXCLUSIVE, SHARED, EXTERNAL, BLOB] }],
  });
  const other1 = sampleRow({ id: 'p-1', product_code: 'PROD001', image: SHARED, materials: [{ type: 'gold', images: [SHARED] }] });
  const other2 = sampleRow({ id: 'p-2', product_code: 'PROD002', name: 'Collar', image: EXTERNAL, materials: [{ type: 'silver', images: [EXTERNAL] }] });
  st().rows.push(target, other1, other2);
  st().objects.add('0d9f1c2e-3b4a-4c5d-8e6f-7a8b9c0d1e2f.png');
  st().objects.add('compartida.jpg');
  return { target, others: [structuredClone(other1), structuredClone(other2)] as ProductRow[] };
}

function renderAt(path: string) {
  const router = createMemoryRouter(
    [
      { path: '/admin', element: <AdminDashboard /> },
      { path: '/admin/producto/:id', element: <AdminProductDetail /> },
    ],
    { initialEntries: [path] }
  );
  render(<RouterProvider router={router} />);
  return router;
}

async function openDialog() {
  const user = userEvent.setup();
  await screen.findByRole('heading', { name: 'Editar Producto' });
  await user.click(screen.getByRole('button', { name: 'Eliminar permanentemente' }));
  const dialog = await screen.findByRole('dialog');
  return { user, dialog };
}

const counter = (label: string) => screen.getByText(label).nextElementSibling?.textContent;

beforeEach(() => {
  backend.current = createProductsBackend();
  resetProductSchemaCache();
  Object.values(toast).forEach((f) => typeof f === 'function' && 'mockClear' in f && (f as ReturnType<typeof vi.fn>).mockClear());
});

describe('Eliminar permanentemente (simulado; servidor con F2 salvo que se indique)', () => {
  it('1. el admin elimina un producto sin pedidos: borra solo su imagen exclusiva, vuelve al panel y actualiza contadores', async () => {
    const { others } = seed();
    const router = renderAt('/admin/producto/p-test');
    const { user, dialog } = await openDialog();

    expect(within(dialog).getByTestId('delete-product-name')).toHaveTextContent('PRUEBA TÉCNICA F1 - NO COMPRAR');
    expect(within(dialog).getByTestId('delete-product-sku')).toHaveTextContent('PROD014');
    expect(within(dialog).getByText('irreversible')).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText(/para confirmar/), 'ELIMINAR');
    await user.click(within(dialog).getByRole('button', { name: 'Eliminar permanentemente' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/admin'));
    expect(rpcCalls()).toHaveLength(1);
    expect(rpcCalls()[0].payload).toEqual({ p_product_id: 'p-test', p_confirmation: 'ELIMINAR' });
    expect(st().rows.map((r) => r.id)).toEqual(['p-1', 'p-2']);
    // Otros productos idénticos
    expect(st().rows).toEqual(others);
    // Storage: solo la exclusiva; la compartida sigue; externa y blob nunca se piden
    expect(removeCalls()).toHaveLength(1);
    expect(removeCalls()[0].payload).toEqual(['0d9f1c2e-3b4a-4c5d-8e6f-7a8b9c0d1e2f.png']);
    expect([...st().objects]).toEqual(['compartida.jpg']);
    expect(vi.mocked(toast.success)).toHaveBeenCalledWith(expect.stringContaining('PROD014'));
    expect(vi.mocked(toast.warning)).not.toHaveBeenCalled();
    // Panel recargado: 2 productos, 2 activos
    await waitFor(() => expect(counter('Total Productos')).toBe('2'));
    expect(counter('Productos Activos')).toBe('2');
  });

  it('2. la confirmación incorrecta no habilita el botón ni llama al servidor; cancelar cierra sin eliminar', async () => {
    seed();
    renderAt('/admin/producto/p-test');
    const { user, dialog } = await openDialog();
    const confirmBtn = within(dialog).getByRole('button', { name: 'Eliminar permanentemente' });
    const input = within(dialog).getByLabelText(/para confirmar/);

    for (const wrong of ['eliminar', 'ELIMINAR ', 'ELIMINA', 'BORRAR']) {
      await user.clear(input);
      await user.type(input, wrong);
      expect(confirmBtn).toBeDisabled();
      await user.click(confirmBtn);
    }
    await user.click(within(dialog).getByRole('button', { name: 'Cancelar' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(rpcCalls()).toHaveLength(0);
    expect(st().rows).toHaveLength(3);
  });

  it('3. el servidor también rechaza una confirmación incorrecta aunque se salte la interfaz', async () => {
    seed();
    const res = await backend.current!.client.rpc('admin_delete_product', { p_product_id: 'p-test', p_confirmation: 'eliminar' });
    expect(res.error).toMatchObject({ code: '22023' });
    await expect(deleteProductPermanently('p-test', 'eliminar')).rejects.toThrow('Debes escribir ELIMINAR');
    expect(st().rows).toHaveLength(3);
  });

  it('4. un usuario no administrador (cliente o anónimo) no puede eliminar', async () => {
    seed();
    for (const role of ['client', 'anon'] as const) {
      st().role = role;
      await expect(deleteProductPermanently('p-test', 'ELIMINAR')).rejects.toThrow('Solo un administrador puede eliminar productos');
    }
    st().role = 'admin';
    expect(st().rows).toHaveLength(3);
    expect(removeCalls()).toHaveLength(0);
  });

  it('5. con la propuesta anterior (F1.2) un producto con pedidos no se elimina: el diálogo explica el motivo y no se toca Storage', async () => {
    seed();
    st().deleteRpcVersion = 'F1.2';
    st().orderProductIds.add('p-test');
    renderAt('/admin/producto/p-test');
    const { user, dialog } = await openDialog();
    await user.type(within(dialog).getByLabelText(/para confirmar/), 'ELIMINAR');
    await user.click(within(dialog).getByRole('button', { name: 'Eliminar permanentemente' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('aparece en pedidos registrados');
    expect(st().rows).toHaveLength(3);
    expect(removeCalls()).toHaveLength(0);
    expect(within(dialog).getByRole('button', { name: 'Eliminar permanentemente' })).toBeEnabled(); // se puede cerrar o reintentar
  });

  it('6. si Storage falla, el producto queda eliminado y se avisa de las imágenes sin borrar (error, excepción o borrado silencioso)', async () => {
    for (const failure of ['error', 'throw', 'silent'] as const) {
      backend.current = createProductsBackend();
      seed();
      st().nextRemoveError = failure;
      const res = await deleteProductPermanently('p-test', 'ELIMINAR');
      expect(st().rows.map((r) => r.id)).toEqual(['p-1', 'p-2']);
      expect(res.orphanedImages).toEqual([EXCLUSIVE]);
      expect(res.removedImages).toEqual([]);
      expect(res.keptSharedImages).toEqual([SHARED]);
    }
    // Y en la interfaz se muestra el aviso
    backend.current = createProductsBackend();
    seed();
    st().nextRemoveError = 'error';
    const router = renderAt('/admin/producto/p-test');
    const { user, dialog } = await openDialog();
    await user.type(within(dialog).getByLabelText(/para confirmar/), 'ELIMINAR');
    await user.click(within(dialog).getByRole('button', { name: 'Eliminar permanentemente' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin'));
    expect(vi.mocked(toast.warning)).toHaveBeenCalledWith(expect.stringContaining('no se pudieron borrar del almacenamiento'));
  });

  it('7. errores de base de datos o red: no se elimina nada, el error es comprensible y se puede reintentar', async () => {
    const cases: Array<[NonNullable<ReturnType<typeof createProductsBackend>['state']['nextRpcError']>, string]> = [
      ['network', 'No se pudo conectar con el servidor'],
      ['throw', 'No se pudo conectar con el servidor'],
      [{ code: 'P0002', message: 'PRODUCT_NOT_FOUND: el producto no existe' }, 'ya no existe'],
      [{ code: '23503', message: 'PRODUCT_REFERENCED: otra tabla depende de este producto' }, 'otros datos dependen'],
      [{ code: '55000', message: 'SKU_GENERATOR_UNSAFE: x' }, 'generador de SKU seguro'],
      [{ code: 'XX000', message: 'algo interno' }, 'No se pudo completar la operación'],
    ];
    for (const [err, text] of cases) {
      backend.current = createProductsBackend();
      seed();
      st().nextRpcError = err;
      await expect(deleteProductPermanently('p-test', 'ELIMINAR')).rejects.toThrow(text);
      expect(st().rows).toHaveLength(3);
      expect(removeCalls()).toHaveLength(0);
    }
  });

  it('8. si la función aún no existe en el servidor (propuesta F1.2 sin aplicar) se informa sin borrar nada', async () => {
    seed();
    st().deleteRpcAvailable = false;
    renderAt('/admin/producto/p-test');
    const { user, dialog } = await openDialog();
    await user.type(within(dialog).getByLabelText(/para confirmar/), 'ELIMINAR');
    await user.click(within(dialog).getByRole('button', { name: 'Eliminar permanentemente' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('aún no está habilitada en el servidor');
    expect(st().rows).toHaveLength(3);
  });

  it('9. mientras se procesa, el botón queda deshabilitado y un doble clic no repite la operación', async () => {
    seed();
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const original = backend.current!.client.rpc;
    backend.current!.client.rpc = async (...args: Parameters<typeof original>) => {
      await gate;
      return original(...args);
    };
    const router = renderAt('/admin/producto/p-test');
    const { user, dialog } = await openDialog();
    await user.type(within(dialog).getByLabelText(/para confirmar/), 'ELIMINAR');
    const btn = within(dialog).getByRole('button', { name: 'Eliminar permanentemente' });
    await user.dblClick(btn);
    expect(await within(dialog).findByRole('button', { name: 'Eliminando…' })).toBeDisabled();
    expect(within(dialog).getByRole('button', { name: 'Cancelar' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Activar|Desactivar/, hidden: true })).toBeDisabled(); // fuera del modal (aria-hidden)
    release();
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin'));
    expect(rpcCalls()).toHaveLength(1);
  });

  it('10. la eliminación nunca usa DELETE directo sobre la tabla', async () => {
    seed();
    // El backend simulado lanza si alguien llama a .delete(); además no hay escrituras de tabla.
    await deleteProductPermanently('p-test', 'ELIMINAR');
    expect(st().log.filter((l) => l.op === 'insert' || l.op === 'update')).toHaveLength(0);
  });

  it('11. Activar/Desactivar sigue funcionando y es independiente de la eliminación', async () => {
    seed();
    renderAt('/admin/producto/p-test');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Activar' }));
    await waitFor(() => expect(st().rows[0].active).toBe(true));
    expect(rpcCalls()).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Eliminar permanentemente' })).toBeEnabled();
  });

  it('12. con ventas históricas (F2): se elimina y cada venta conserva nombre, SKU, cantidad y precio; pedidos y totales intactos', async () => {
    seed();
    st().orders = [{ id: 'o-1', total: 7.5, status: 'entregado' }, { id: 'o-2', total: 32.5, status: 'pendiente' }];
    st().orderLines = [
      { id: 'l-1', order_id: 'o-1', product_id: 'p-test', quantity: 3, price: 2.5, product_name: null, product_code: null },
      { id: 'l-2', order_id: 'o-2', product_id: 'p-test', quantity: 1, price: 2.5, product_name: 'Nombre en la venta', product_code: 'PROD014' },
      { id: 'l-3', order_id: 'o-2', product_id: 'p-1', quantity: 2, price: 15, product_name: null, product_code: null },
    ];
    const ordersBefore = structuredClone(st().orders);
    const otherLineBefore = structuredClone(st().orderLines[2]);
    const totals = () => st().orders.map((o) => [o.id, st().orderLines.filter((l) => l.order_id === o.id).reduce((t, l) => t + l.quantity * l.price, 0)]);
    const totalsBefore = totals();

    const router = renderAt('/admin/producto/p-test');
    const { user, dialog } = await openDialog();
    expect(within(dialog).getByTestId('delete-history-note')).toHaveTextContent('Las ventas registradas no se borran ni se modifican');
    await user.type(within(dialog).getByLabelText(/para confirmar/), 'ELIMINAR');
    await user.click(within(dialog).getByRole('button', { name: 'Eliminar permanentemente' }));

    await waitFor(() => expect(router.state.location.pathname).toBe('/admin'));
    expect(st().rows.map((r) => r.id)).toEqual(['p-1', 'p-2']);
    expect(st().orderLines).toHaveLength(3);
    expect(st().orderLines[0]).toEqual({ id: 'l-1', order_id: 'o-1', product_id: null, quantity: 3, price: 2.5, product_name: 'PRUEBA TÉCNICA F1 - NO COMPRAR', product_code: 'PROD014' });
    // Una copia ya guardada en la venta no se sobrescribe con el nombre actual
    expect(st().orderLines[1]).toMatchObject({ product_id: null, quantity: 1, price: 2.5, product_name: 'Nombre en la venta', product_code: 'PROD014' });
    expect(st().orderLines[2]).toEqual(otherLineBefore);
    expect(st().orders).toEqual(ordersBefore);
    expect(totals()).toEqual(totalsBefore);
    expect(vi.mocked(toast.info)).toHaveBeenCalledWith(expect.stringContaining('Se conservaron 2 línea(s) de venta'));
    // Imágenes: solo la exclusiva
    expect(removeCalls()[0].payload).toEqual(['0d9f1c2e-3b4a-4c5d-8e6f-7a8b9c0d1e2f.png']);
  });

  it('13. sin ventas (F2) no se anuncia ninguna línea conservada', async () => {
    seed();
    const res = await deleteProductPermanently('p-test', 'ELIMINAR');
    expect(res.preservedOrderLines).toBe(0);
    expect(res.keptSharedImages).toEqual([SHARED]);
  });

  it('14. una segunda petición repetida no borra nada más ni toca Storage', async () => {
    seed();
    await deleteProductPermanently('p-test', 'ELIMINAR');
    const removesAfterFirst = removeCalls().length;
    await expect(deleteProductPermanently('p-test', 'ELIMINAR')).rejects.toThrow('ya no existe');
    expect(st().rows.map((r) => r.id)).toEqual(['p-1', 'p-2']);
    expect(removeCalls()).toHaveLength(removesAfterFirst);
    expect([...st().objects]).toEqual(['compartida.jpg']);
  });

  it('15. si otra tabla depende del producto (F2), no se elimina nada y las ventas siguen vinculadas', async () => {
    seed();
    st().orderLines = [{ id: 'l-1', order_id: 'o-1', product_id: 'p-test', quantity: 1, price: 2.5, product_name: null, product_code: null }];
    st().orderProductIds.add('p-test');
    await expect(deleteProductPermanently('p-test', 'ELIMINAR')).rejects.toThrow('otros datos dependen');
    expect(st().rows).toHaveLength(3);
    expect(st().orderLines[0].product_id).toBe('p-test');
    expect(removeCalls()).toHaveLength(0);
  });
});
