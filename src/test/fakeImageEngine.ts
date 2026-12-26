import type { DecodedImage, ImageEngine } from '../lib/imageOptimizer';

/**
 * Motor de imagen SIMULADO para jsdom (no hay canvas). Produce blobs con la firma real
 * de cada formato y un tamaño proporcional a píxeles × calidad, y una fidelidad (PSNR)
 * que crece con la calidad. La conversión real se prueba en Chromium (ver informe).
 */
const WEBP_HEADER = [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50];
const JPEG_HEADER = [0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0];
const PNG_HEADER = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0];

type FakeSpec = { width: number; height: number; corrupt?: boolean; detail?: number };

export type FakeEngineOptions = {
  /** Simula un navegador que no codifica WebP (canvas devuelve PNG). */
  noWebp?: boolean;
  /** Bytes por píxel a calidad 1 (controla el peso simulado). */
  bytesPerPixel?: number;
  /** Retardo de cada codificación (ms), para probar estados intermedios. */
  delayMs?: number;
  /** Fallo forzado al codificar. */
  failEncode?: boolean;
};

const specs = new WeakMap<Blob, FakeSpec>();

/** Asigna dimensiones (o un fallo de lectura) a un archivo de prueba. */
export function fakeImageSpec<T extends Blob>(file: T, spec: FakeSpec): T {
  specs.set(file, spec);
  return file;
}

export function createFakeImageEngine(options: FakeEngineOptions = {}): ImageEngine {
  const bpp = options.bytesPerPixel ?? 0.15;
  const wait = () => (options.delayMs ? new Promise((r) => setTimeout(r, options.delayMs)) : Promise.resolve());
  return {
    async decode(file): Promise<DecodedImage> {
      const spec = specs.get(file) ?? { width: 1600, height: 1200 };
      if (spec.corrupt) throw new Error('imagen dañada (simulado)');
      return {
        width: spec.width,
        height: spec.height,
        async render(width, height) {
          return {
            width,
            height,
            async encode(type, quality) {
              await wait();
              if (options.failEncode) throw new Error('fallo de codificación (simulado)');
              const realType = type === 'image/webp' && options.noWebp ? 'image/png' : type;
              const header = realType === 'image/webp' ? WEBP_HEADER : realType === 'image/jpeg' ? JPEG_HEADER : PNG_HEADER;
              const size = Math.max(header.length, Math.round(width * height * bpp * quality));
              const bytes = new Uint8Array(size);
              bytes.set(header);
              return new Blob([bytes], { type: realType });
            },
            async psnr(encoded) {
              // Fidelidad simulada: 30 dB + 13 × calidad estimada por el tamaño, menos el «detalle» de la foto.
              const q = encoded.size / (width * height * bpp);
              return 30 + 13 * q - (spec.detail ?? 0);
            },
            release() {},
          };
        },
        release() {},
      };
    },
  };
}
