import { describe, it, expect } from 'vitest';
import { imageFile, JPEG_BYTES } from '../test/fakeProductsBackend';
import { createFakeImageEngine, fakeImageSpec } from '../test/fakeImageEngine';
import { chooseQuality, fitWithin, IMAGE_OPTIMIZATION, ImageOptimizationError, optimizeImage, psnrRgb } from './imageOptimizer';
import { isOptimizedFile } from './optimizedImageRegistry';

const WEBP_BYTES = [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50];

describe('fitWithin: redimensionar sin deformar ni ampliar', () => {
  it('reduce al máximo conservando la proporción', () => {
    expect(fitWithin(1696, 603, 1200, 1200)).toEqual({ width: 1200, height: 427 });
    expect(fitWithin(900, 1800, 1200, 1200)).toEqual({ width: 600, height: 1200 }); // vertical
    expect(fitWithin(3000, 3000, 1200, 1200)).toEqual({ width: 1200, height: 1200 });
  });
  it('nunca amplía una imagen pequeña', () => {
    expect(fitWithin(640, 480, 1200, 1200)).toEqual({ width: 640, height: 480 });
  });
  it('rechaza dimensiones inválidas', () => {
    expect(() => fitWithin(0, 10, 1200, 1200)).toThrow(ImageOptimizationError);
  });
});

describe('chooseQuality: el peso es un objetivo, la fidelidad un mínimo', () => {
  const cfg = { ...IMAGE_OPTIMIZATION };
  // Modelo: tamaño = k × calidad; PSNR = base + 13 × calidad.
  const model = (k: number, base: number) => async (q: number) => ({ quality: q, blob: new Blob([new Uint8Array(Math.round(k * q))]), psnr: base + 13 * q });

  it('foto con detalle fino: sube la calidad hasta alcanzar la fidelidad mínima', async () => {
    const r = await chooseQuality(model(150_000, 28), cfg); // 82 → 38,7 dB
    expect(r.tried[0]).toBe(0.82);
    expect(r.psnr!).toBeGreaterThanOrEqual(cfg.minPsnr);
    expect(r.quality).toBe(0.94);
  });

  it('foto pesada pero fiel: baja calidad solo mientras siga siendo fiel', async () => {
    const r = await chooseQuality(model(400_000, 30.5), cfg); // 82 → 41,2 dB y 328 KB
    expect(r.quality).toBeLessThan(0.82);
    expect(r.psnr!).toBeGreaterThanOrEqual(cfg.minPsnr);
    expect(r.quality).toBeGreaterThanOrEqual(cfg.minQuality);
  });

  it('no degrada por debajo de la fidelidad mínima aunque siga pesando más del objetivo', async () => {
    const r = await chooseQuality(model(1_000_000, 29.8), cfg); // 82 → 40,46; 78 → 39,9 (no fiel)
    expect(r.quality).toBe(0.82);
    expect(r.blob.size).toBeGreaterThan(cfg.targetMaxBytes);
  });

  it('foto ligera: aprovecha el margen bajo el peso mínimo para subir hasta la calidad de detalle', async () => {
    const r = await chooseQuality(model(80_000, 30), cfg); // 82 → 65 KB
    expect(r.quality).toBe(cfg.detailQuality);
    expect(r.blob.size).toBeLessThanOrEqual(cfg.targetMinBytes);
  });

  it('dentro del objetivo: se queda en 82', async () => {
    const r = await chooseQuality(model(180_000, 30), cfg); // 82 → 147 KB, 40,7 dB
    expect(r.quality).toBe(0.82);
    expect(r.tried).toEqual([0.82]);
  });
});

describe('psnrRgb', () => {
  it('99 dB para imágenes idénticas; menor con diferencias; ignora transparentes', () => {
    const a = new Uint8ClampedArray([10, 20, 30, 255, 0, 0, 0, 0]);
    expect(psnrRgb(a, a.slice())).toBe(99);
    const b = new Uint8ClampedArray([12, 20, 30, 255, 200, 200, 200, 0]);
    expect(psnrRgb(a, b)!).toBeCloseTo(10 * Math.log10((255 * 255) / (4 / 3)), 5);
  });
});

describe('optimizeImage (motor simulado)', () => {
  it('JPG grande → WebP ≤ 1200 px, proporción conservada, registrado como optimizado', async () => {
    const file = fakeImageSpec(imageFile('anillo.jpg', 'image/jpeg', JPEG_BYTES, 400_000), { width: 1696, height: 603 });
    const r = await optimizeImage(file);
    expect(r.type).toBe('image/webp');
    expect(r.file.type).toBe('image/webp');
    expect(r.file.name).toBe('anillo.webp');
    expect([r.width, r.height]).toEqual([1200, 427]);
    expect([r.originalWidth, r.originalHeight]).toEqual([1696, 603]);
    expect(r.bytes).toBeLessThan(r.originalBytes);
    expect(r.reduction).toBeGreaterThan(0.5);
    expect(isOptimizedFile(r.file)).toBe(true);
    expect(isOptimizedFile(file)).toBe(false);
  });

  it('PNG → WebP', async () => {
    const r = await optimizeImage(fakeImageSpec(imageFile('collar.png', 'image/png', undefined, 900_000), { width: 2000, height: 1500 }));
    expect(r.file.type).toBe('image/webp');
    expect([r.width, r.height]).toEqual([1200, 900]);
  });

  it('imagen pequeña: no se amplía', async () => {
    const r = await optimizeImage(fakeImageSpec(imageFile('mini.jpg', 'image/jpeg', JPEG_BYTES, 60_000), { width: 500, height: 400 }));
    expect([r.width, r.height]).toEqual([500, 400]);
  });

  it('WebP ya ligero y sin redimensionar: se conserva el original (no se infla)', async () => {
    const small = fakeImageSpec(imageFile('ok.webp', 'image/webp', WEBP_BYTES, 2_000), { width: 600, height: 600 });
    const r = await optimizeImage(small);
    expect(r.keptOriginal).toBe(true);
    expect(r.file).toBe(small);
    expect(isOptimizedFile(small)).toBe(true);
  });

  it('navegador sin codificador WebP: JPEG redimensionado, avisado (nunca el original)', async () => {
    const file = fakeImageSpec(imageFile('a.png', 'image/png', undefined, 800_000), { width: 1600, height: 1200 });
    const r = await optimizeImage(file, { engine: createFakeImageEngine({ noWebp: true }) });
    expect(r.usedFallback).toBe(true);
    expect(r.file.type).toBe('image/jpeg');
    expect(r.file).not.toBe(file);
    expect([r.width, r.height]).toEqual([1200, 900]);
  });

  it('archivo no permitido o dañado: error claro, nada registrado', async () => {
    await expect(optimizeImage(imageFile('a.gif', 'image/gif'))).rejects.toThrow(/formato no permitido/);
    const corrupt = fakeImageSpec(imageFile('roto.jpg', 'image/jpeg', JPEG_BYTES), { width: 1, height: 1, corrupt: true });
    await expect(optimizeImage(corrupt)).rejects.toThrow(/no se pudo leer la imagen/);
  });

  it('fallo al codificar: error de optimización (no se devuelve el original)', async () => {
    const f = fakeImageSpec(imageFile('a.jpg', 'image/jpeg', JPEG_BYTES, 300_000), { width: 1600, height: 1200 });
    await expect(optimizeImage(f, { engine: createFakeImageEngine({ failEncode: true }) })).rejects.toThrow(ImageOptimizationError);
  });

  it('cancelación: AbortError y sin resultado', async () => {
    const c = new AbortController();
    const f = fakeImageSpec(imageFile('a.jpg', 'image/jpeg', JPEG_BYTES, 300_000), { width: 1600, height: 1200 });
    const p = optimizeImage(f, { signal: c.signal, engine: createFakeImageEngine({ delayMs: 20 }) });
    c.abort();
    await expect(p).rejects.toMatchObject({ name: 'AbortError' });
  });
});

describe('Migración propuesta: misma base de nombre + .webp conserva el encuadre individual', () => {
  it('photoKey y framingFor no cambian al pasar de .jpg a .webp', async () => {
    const { photoKey, framingFor } = await import('../app/components/shop/photoFraming');
    const base = 'https://x.supabase.co/storage/v1/object/public/products/';
    for (const name of ['e8a0a66b-df63-4557-910b-b8605d2c50dc', '2b75fb86-4c2f-4875-8204-08e6f6357b7e', '1789704548898-photo-1758995116142-c626a962a682']) {
      expect(photoKey(`${base}${name}.webp`)).toBe(photoKey(`${base}${name}.jpg`));
      expect(framingFor(`${base}${name}.webp`)).toEqual(framingFor(`${base}${name}.jpg`));
      expect(framingFor(`${base}${name}.webp`)).not.toBeNull();
    }
  });
});
