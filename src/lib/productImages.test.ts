import { describe, it, expect, vi, beforeEach } from 'vitest';
import { createProductsBackend, imageFile, JPEG_BYTES, PNG_BYTES, sampleRow, STORAGE_BASE } from '../test/fakeProductsBackend';

const backend = vi.hoisted(() => ({ current: null as ReturnType<typeof createProductsBackend> | null }));
vi.mock('./supabase', () => ({
  get supabase() {
    return backend.current!.client;
  },
}));

import { cleanupUnusedImages, MAX_IMAGE_BYTES, objectPathFromUrl, uploadProductImages, validateImageFile } from './productImages';
import { optimizeImage } from './imageOptimizer';
import { setPublicImageVerifier } from './optimizedImageRegistry';

/** Archivo tal como lo deja el optimizador (motor simulado de los tests). */
const optimized = async (name: string) => (await optimizeImage(imageFile(name, 'image/png'))).file;

beforeEach(() => {
  backend.current = createProductsBackend();
});

describe('Validación de imágenes (simulada, sin Supabase)', () => {
  it('acepta PNG y JPEG reales', async () => {
    expect(await validateImageFile(imageFile('a.png', 'image/png'))).toMatchObject({ ok: true, extension: 'png' });
    expect(await validateImageFile(imageFile('b.jpeg', 'image/jpeg', JPEG_BYTES))).toMatchObject({ ok: true, extension: 'jpg' });
  });

  it('rechaza tipos no permitidos', async () => {
    const r = await validateImageFile(imageFile('a.gif', 'image/gif'));
    expect(r).toMatchObject({ ok: false });
    expect(await validateImageFile(imageFile('a.svg', 'image/svg+xml'))).toMatchObject({ ok: false });
  });

  it('rechaza extensión que no coincide con el tipo', async () => {
    expect(await validateImageFile(imageFile('a.exe', 'image/png'))).toMatchObject({ ok: false });
  });

  it('rechaza archivos demasiado grandes o vacíos', async () => {
    expect(await validateImageFile(imageFile('big.png', 'image/png', PNG_BYTES, MAX_IMAGE_BYTES + 1))).toMatchObject({ ok: false });
    expect(await validateImageFile(new File([], 'v.png', { type: 'image/png' }))).toMatchObject({ ok: false });
  });

  it('rechaza contenido que no es la imagen declarada (firma)', async () => {
    const fake = new File([new TextEncoder().encode('<script>alert(1)</script>')], 'x.png', { type: 'image/png' });
    expect(await validateImageFile(fake)).toMatchObject({ ok: false });
    expect(await validateImageFile(imageFile('j.png', 'image/png', JPEG_BYTES))).toMatchObject({ ok: false });
  });
});

describe('Subida a Storage (simulada)', () => {
  it('el admin sube con nombre UUID + extensión, sin usar el nombre original', async () => {
    const [up] = await uploadProductImages([await optimized('mi foto ../../x.png')]);
    expect(up.path).toMatch(/^[0-9a-f-]{36}\.webp$/);
    expect(up.url).toBe(STORAGE_BASE + up.path);
    expect(backend.current!.state.objects.has(up.path)).toBe(true);
  });

  it('9. un usuario no administrador no puede subir (rechazo del servidor simulado)', async () => {
    backend.current!.state.role = 'client';
    await expect(uploadProductImages([await optimized('a.png')])).rejects.toThrow(/No tienes permiso para subir imágenes/);
    expect(backend.current!.state.objects.size).toBe(0);
  });

  it('sin políticas de Storage (estado actual de producción) también el admin es rechazado, con mensaje claro', async () => {
    backend.current!.state.storagePolicies = false;
    await expect(uploadProductImages([await optimized('a.png')])).rejects.toThrow(/políticas de Storage/);
  });

  it('si falla una subida, borra las ya subidas en el mismo lote', async () => {
    const files = [await optimized('a.png'), await optimized('b.png')];
    const original = backend.current!.client.storage.from('products').upload;
    let calls = 0;
    backend.current!.client.storage.from = ((bucket: string) => {
      const api = createProductsBackend().client.storage.from(bucket);
      return {
        ...api,
        upload: async (path: string, f: Blob) => {
          calls++;
          if (calls === 2) return { data: null, error: { statusCode: '413', message: 'too large' } };
          backend.current!.state.objects.add(path);
          return { data: { path }, error: null };
        },
        remove: async (paths: string[]) => {
          paths.forEach((p) => backend.current!.state.objects.delete(p));
          return { data: [], error: null };
        },
      };
    }) as never;
    void original;
    await expect(uploadProductImages(files)).rejects.toThrow(/tamaño máximo/);
    expect(backend.current!.state.objects.size).toBe(0);
  });
});

describe('Subida solo de imágenes optimizadas', () => {
  it('rechaza un archivo que no pasó por el optimizador y no sube nada', async () => {
    await expect(uploadProductImages([imageFile('original.png', 'image/png')])).rejects.toThrow(/no se ha optimizado/);
    expect(backend.current!.state.objects.size).toBe(0);
    expect(backend.current!.state.log.filter((l) => l.op === 'upload')).toHaveLength(0);
  });

  it('sube con MIME image/webp', async () => {
    const seen: unknown[] = [];
    const from = backend.current!.client.storage.from.bind(backend.current!.client.storage);
    backend.current!.client.storage.from = ((bucket: string) => {
      const api = from(bucket);
      return { ...api, upload: (path: string, f: Blob, opts?: unknown) => (seen.push(opts), api.upload(path, f, opts)) };
    }) as never;
    await uploadProductImages([await optimized('a.png')]);
    expect(seen[0]).toMatchObject({ contentType: 'image/webp', upsert: false });
  });

  it('si la imagen subida no se puede visualizar, la borra y no devuelve referencias', async () => {
    setPublicImageVerifier(async () => false);
    await expect(uploadProductImages([await optimized('a.png'), await optimized('b.png')])).rejects.toThrow(/no se pudo comprobar/);
    expect(backend.current!.state.objects.size).toBe(0);
  });
});

describe('Limpieza de imágenes reemplazadas (simulada)', () => {
  it('borra solo objetos del bucket que ya no usa ningún producto', async () => {
    const st = backend.current!.state;
    st.objects = new Set(['unused.jpg', 'shared.jpg']);
    st.rows = [sampleRow({ id: 'otro', image: STORAGE_BASE + 'shared.jpg', materials: null })];
    const r = await cleanupUnusedImages([
      STORAGE_BASE + 'unused.jpg',
      STORAGE_BASE + 'shared.jpg', // la usa otro producto
      'https://images.example.com/externa.jpg', // externa: nunca se borra
      'blob:http://localhost:5174/abc', // temporal: nunca se borra
    ]);
    expect(r.removed).toEqual([STORAGE_BASE + 'unused.jpg']);
    expect([...st.objects]).toEqual(['shared.jpg']);
  });

  it('también considera productos inactivos (solo visibles para el admin)', async () => {
    const st = backend.current!.state;
    st.objects = new Set(['inactiva.jpg']);
    st.rows = [sampleRow({ id: 'off', active: false, image: STORAGE_BASE + 'inactiva.jpg' })];
    const r = await cleanupUnusedImages([STORAGE_BASE + 'inactiva.jpg']);
    expect(r.removed).toEqual([]);
    expect(st.objects.has('inactiva.jpg')).toBe(true);
  });

  it('si no puede comprobar el uso, no borra nada', async () => {
    const st = backend.current!.state;
    st.objects = new Set(['x.jpg']);
    st.nextError.select = { code: '42501', message: 'denied' };
    const r = await cleanupUnusedImages([STORAGE_BASE + 'x.jpg']);
    expect(r.skipped).toBe(true);
    expect(st.objects.has('x.jpg')).toBe(true);
  });

  it('objectPathFromUrl solo reconoce URL de este bucket', () => {
    expect(objectPathFromUrl(STORAGE_BASE + 'a%20b.jpg', STORAGE_BASE)).toBe('a b.jpg');
    expect(objectPathFromUrl('https://otro/a.jpg', STORAGE_BASE)).toBeNull();
    expect(objectPathFromUrl(STORAGE_BASE + '../x', STORAGE_BASE)).toBeNull();
  });
});
