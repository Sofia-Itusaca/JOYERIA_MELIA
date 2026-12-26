import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { FxTestProvider } from '../../test/fx';
import { createProductsBackend, imageFile, JPEG_BYTES, sampleRow, STORAGE_BASE } from '../../test/fakeProductsBackend';
import { createFakeImageEngine, fakeImageSpec } from '../../test/fakeImageEngine';

// Backend y motor de imagen SIMULADOS: no se contacta con Supabase ni se sube nada real.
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
import { setImageEngine } from '../../lib/optimizedImageRegistry';

function renderAt(path: string) {
  const router = createMemoryRouter(
    [
      { path: '/admin', element: <AdminDashboard /> },
      { path: '/admin/crear-producto', element: <AdminCreateProduct /> },
      { path: '/admin/producto/:id', element: <AdminProductDetail /> },
    ],
    { initialEntries: [path] }
  );
  render(
    <FxTestProvider>
      <RouterProvider router={router} />
    </FxTestProvider>
  );
  return router;
}

const st = () => backend.current!.state;
const uploads = () => st().log.filter((l) => l.op === 'upload');

async function fillValidForm() {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Nombre del producto *'), 'Anillo Aurora');
  await user.type(screen.getByLabelText('Descripción *'), 'Oro 18k');
  await user.type(screen.getByLabelText('Precio base (US$) *'), '57.1633');
  await user.type(screen.getByLabelText('Stock *'), '7');
  return user;
}

const bigJpeg = () => fakeImageSpec(imageFile('anillo.jpg', 'image/jpeg', JPEG_BYTES, 446_000), { width: 1696, height: 603 });

beforeEach(() => {
  backend.current = createProductsBackend();
  resetProductSchemaCache();
  vi.mocked(toast.error).mockClear();
  vi.mocked(toast.success).mockClear();
});

describe('Optimización de fotos en el formulario (simulado)', () => {
  it('muestra «Optimizando…», luego la vista previa optimizada con peso original, peso final y reducción', async () => {
    setImageEngine(createFakeImageEngine({ delayMs: 30 }));
    renderAt('/admin/crear-producto');
    const user = userEvent.setup();
    await user.upload(screen.getByLabelText('Añadir imágenes de Oro'), bigJpeg());
    expect(await screen.findByText('Optimizando…')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Optimizando imágenes…' })).toBeDisabled();

    const caption = await screen.findByTestId('image-optimization');
    expect(caption).toHaveTextContent('436 KB');
    expect(caption).toHaveTextContent(/WebP · 1200×427/);
    expect(caption).toHaveTextContent(/−\d+ %/);
    expect(caption).toHaveTextContent('Optimizada · se sube al guardar');
    expect(screen.queryByText('Optimizando…')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Crear Producto' })).toBeEnabled();
  });

  it('crea el producto subiendo SOLO la versión WebP y guarda su URL tras la subida', async () => {
    const router = renderAt('/admin/crear-producto');
    const user = await fillValidForm();
    await user.upload(screen.getByLabelText('Añadir imágenes de Oro'), bigJpeg());
    await screen.findByTestId('image-optimization');
    await user.click(screen.getByRole('button', { name: 'Crear Producto' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/admin'));
    expect(uploads()).toHaveLength(1);
    const [obj] = [...st().objects];
    expect(obj).toMatch(/^[0-9a-f-]{36}\.webp$/);
    expect(st().rows[0].image).toBe(STORAGE_BASE + obj);
  });

  it('si la optimización falla: error claro, no se sube el original y se puede reintentar', async () => {
    setImageEngine(createFakeImageEngine({ failEncode: true }));
    renderAt('/admin/crear-producto');
    const user = await fillValidForm();
    await user.upload(screen.getByLabelText('Añadir imágenes de Oro'), bigJpeg());
    expect(await screen.findByText('Error al optimizar')).toBeInTheDocument();
    expect(screen.getByText(/no se pudo optimizar la imagen/)).toBeInTheDocument();

    // Guardar con una foto en error: bloqueado, sin subidas ni escrituras.
    await user.click(screen.getByRole('button', { name: 'Crear Producto' }));
    expect(await screen.findByText(/reinténtalo o quítalas antes de guardar/)).toBeInTheDocument();
    expect(uploads()).toHaveLength(0);
    expect(st().rows).toHaveLength(0);

    setImageEngine(createFakeImageEngine());
    await user.click(screen.getByRole('button', { name: /Reintentar/ }));
    expect(await screen.findByTestId('image-optimization')).toBeInTheDocument();
    expect(screen.queryByText('Error al optimizar')).not.toBeInTheDocument();
  });

  it('archivo dañado: error de lectura, nada que subir', async () => {
    renderAt('/admin/crear-producto');
    const user = userEvent.setup();
    const corrupt = fakeImageSpec(imageFile('roto.jpg', 'image/jpeg', JPEG_BYTES, 5000), { width: 1, height: 1, corrupt: true });
    await user.upload(screen.getByLabelText('Añadir imágenes de Oro'), corrupt);
    expect(await screen.findByText(/no se pudo leer la imagen/)).toBeInTheDocument();
    expect(uploads()).toHaveLength(0);
  });

  it('cancelar la optimización quita la foto y no se sube nada', async () => {
    setImageEngine(createFakeImageEngine({ delayMs: 200 }));
    renderAt('/admin/crear-producto');
    const user = userEvent.setup();
    await user.upload(screen.getByLabelText('Añadir imágenes de Oro'), bigJpeg());
    await user.click(await screen.findByRole('button', { name: 'Cancelar optimización' }));
    expect(screen.queryByTestId('pending-image')).not.toBeInTheDocument();
    await new Promise((r) => setTimeout(r, 450));
    expect(screen.queryByTestId('image-optimization')).not.toBeInTheDocument();
    expect(uploads()).toHaveLength(0);
  });

  it('muestra «Subiendo…» mientras se guarda', async () => {
    renderAt('/admin/crear-producto');
    const user = await fillValidForm();
    await user.upload(screen.getByLabelText('Añadir imágenes de Oro'), bigJpeg());
    await screen.findByTestId('image-optimization');
    // Subida lenta para observar el estado intermedio.
    const from = backend.current!.client.storage.from.bind(backend.current!.client.storage);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    backend.current!.client.storage.from = ((b: string) => {
      const api = from(b);
      return { ...api, upload: async (p: string, f: Blob, o?: unknown) => (await gate, api.upload(p, f, o)) };
    }) as never;
    await user.click(screen.getByRole('button', { name: 'Crear Producto' }));
    expect(await screen.findByText('Subiendo…')).toBeInTheDocument();
    release();
    await waitFor(() => expect(st().rows).toHaveLength(1));
  });

  it('editar sin cambiar la foto: no optimiza ni sube nada y conserva la URL', async () => {
    st().rows = [sampleRow()];
    st().objects = new Set(['old-1.jpg']);
    renderAt('/admin/producto/p-1');
    const user = userEvent.setup();
    await screen.findByRole('button', { name: 'Quitar imagen' });
    await user.clear(screen.getByLabelText('Stock *'));
    await user.type(screen.getByLabelText('Stock *'), '3');
    await user.click(screen.getByRole('button', { name: 'Guardar Cambios' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Producto actualizado'));
    expect(uploads()).toHaveLength(0);
    expect(st().rows[0].image).toBe(STORAGE_BASE + 'old-1.jpg');
  });

  it('reemplazar una foto compartida: sube la WebP, actualiza la referencia y NO borra la antigua (otro producto la usa)', async () => {
    st().rows = [sampleRow(), sampleRow({ id: 'p-2', product_code: 'PROD002' })]; // ambos usan old-1.jpg
    st().objects = new Set(['old-1.jpg']);
    renderAt('/admin/producto/p-1');
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Quitar imagen' }));
    await user.upload(screen.getByLabelText('Añadir imágenes de Oro'), bigJpeg());
    await screen.findByTestId('image-optimization');
    await user.click(screen.getByRole('button', { name: 'Guardar Cambios' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Producto actualizado'));
    const p1 = st().rows.find((r) => r.id === 'p-1')!;
    expect(p1.image).toMatch(/\.webp$/);
    expect(st().objects.has('old-1.jpg')).toBe(true);
    expect(st().rows.find((r) => r.id === 'p-2')!.image).toBe(STORAGE_BASE + 'old-1.jpg');
  });

  it('error de Storage al subir: no se guarda ninguna referencia y la foto optimizada sigue en el formulario', async () => {
    st().storagePolicies = false;
    const router = renderAt('/admin/crear-producto');
    const user = await fillValidForm();
    await user.upload(screen.getByLabelText('Añadir imágenes de Oro'), bigJpeg());
    await screen.findByTestId('image-optimization');
    await user.click(screen.getByRole('button', { name: 'Crear Producto' }));
    await waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(st().rows).toHaveLength(0);
    expect(st().objects.size).toBe(0);
    expect(router.state.location.pathname).toBe('/admin/crear-producto');
    expect(within(screen.getByTestId('image-optimization')).getByText('Optimizada · se sube al guardar')).toBeInTheDocument();
  });
});
