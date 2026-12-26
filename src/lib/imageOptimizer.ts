import { validateImageFile } from './productImages';
import { imageEngineOverride, registerOptimizedFile } from './optimizedImageRegistry';

/**
 * Optimización de fotografías de producto ANTES de subirlas a Storage.
 *
 * Proceso: validar → leer dimensiones (con orientación EXIF aplicada) → redimensionar
 * sin deformar ni ampliar → codificar en WebP → elegir la calidad → registrar el archivo
 * resultante (solo esos archivos se pueden subir, ver optimizedImageRegistry).
 *
 * Calidad: se parte de 82 y se mide la fidelidad (PSNR frente a la imagen redimensionada).
 *  - Si no alcanza el mínimo (detalles finos, reflejos), se SUBE la calidad.
 *  - Si la alcanza pero pesa más que el objetivo, se prueba a bajarla solo mientras la
 *    fidelidad siga por encima del mínimo. El peso es un objetivo, nunca se degrada la foto
 *    por debajo del mínimo para cumplirlo.
 *  - Si queda por debajo del peso objetivo mínimo, ese margen se aprovecha para subir la
 *    calidad (hasta `detailQuality`) mientras no lo supere: más detalle en reflejos y texturas.
 *
 * Si el navegador no sabe codificar WebP (p. ej. Safari antiguo), se usa JPEG redimensionado
 * con la misma política y se informa. Nunca se sube el original sin optimizar en silencio.
 */

export const IMAGE_OPTIMIZATION = {
  outputType: 'image/webp',
  fallbackType: 'image/jpeg',
  maxWidth: 1200,
  maxHeight: 1200,
  /** Calidad inicial (0–1). */
  quality: 0.82,
  /** Calidad mínima a la que se baja para acercarse al peso objetivo. */
  minQuality: 0.74,
  /** Calidad máxima a la que se sube para conservar detalles. */
  maxQuality: 0.94,
  qualityStep: 0.04,
  /** Techo al que se sube la calidad cuando sobra margen bajo el peso objetivo mínimo. */
  detailQuality: 0.9,
  /** Peso objetivo (orientativo): 100–200 KB. */
  targetMinBytes: 100 * 1024,
  targetMaxBytes: 200 * 1024,
  /** Fidelidad mínima aceptada (dB). Calibrada con las fotos reales: ver informe. */
  minPsnr: 40,
} as const;

export type OptimizationConfig = typeof IMAGE_OPTIMIZATION;

/** Imagen ya renderizada al tamaño final: se puede codificar y comparar con lo codificado. */
export interface RenderedImage {
  readonly width: number;
  readonly height: number;
  encode(type: string, quality: number): Promise<Blob>;
  /** PSNR en dB entre esta imagen y `encoded` decodificado (null si no se puede medir). */
  psnr(encoded: Blob): Promise<number | null>;
  release(): void;
}

export interface DecodedImage {
  /** Dimensiones tal como se ven (orientación EXIF ya aplicada). */
  readonly width: number;
  readonly height: number;
  render(width: number, height: number, opaqueBackground: boolean): Promise<RenderedImage>;
  release(): void;
}

export interface ImageEngine {
  decode(file: Blob): Promise<DecodedImage>;
}

export class ImageOptimizationError extends Error {
  constructor(message: string, readonly cause?: unknown) {
    super(message);
    this.name = 'ImageOptimizationError';
  }
}

export type OptimizedImage = {
  /** Archivo a subir (registrado como optimizado). */
  file: File;
  originalName: string;
  originalType: string;
  originalBytes: number;
  originalWidth: number;
  originalHeight: number;
  width: number;
  height: number;
  bytes: number;
  type: string;
  /** Calidad usada (0–1); null si se conservó el archivo original. */
  quality: number | null;
  psnr: number | null;
  /** 0–1: fracción de peso ahorrada (negativa si creció). */
  reduction: number;
  /** El navegador no codifica WebP: se usó JPEG. */
  usedFallback: boolean;
  /** El original ya era WebP, no necesitaba redimensionarse y pesaba menos: se conserva tal cual. */
  keptOriginal: boolean;
};

/** Ajusta dentro del máximo conservando la proporción. Nunca amplía. */
export function fitWithin(width: number, height: number, maxWidth: number, maxHeight: number): { width: number; height: number } {
  if (width <= 0 || height <= 0) throw new ImageOptimizationError('La imagen no tiene dimensiones válidas.');
  const scale = Math.min(1, maxWidth / width, maxHeight / height);
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

type Attempt = { quality: number; blob: Blob; psnr: number | null };

const round2 = (q: number) => Math.round(q * 100) / 100;

/**
 * Elige la calidad según la política descrita arriba. `encodeAt` codifica y mide.
 * Exportada para probarla sin canvas.
 */
export async function chooseQuality(
  encodeAt: (quality: number) => Promise<Attempt>,
  config: Pick<OptimizationConfig, 'quality' | 'minQuality' | 'maxQuality' | 'qualityStep' | 'detailQuality' | 'targetMinBytes' | 'targetMaxBytes' | 'minPsnr'> = IMAGE_OPTIMIZATION
): Promise<Attempt & { tried: number[] }> {
  const tried: number[] = [];
  const run = async (q: number) => {
    tried.push(round2(q));
    return encodeAt(round2(q));
  };
  const meets = (a: Attempt) => a.psnr === null || a.psnr >= config.minPsnr;

  let best = await run(config.quality);
  if (!meets(best)) {
    // Detalle fino: subir calidad hasta alcanzar el mínimo (o el techo).
    for (let q = config.quality + config.qualityStep; q <= config.maxQuality + 1e-9; q += config.qualityStep) {
      best = await run(q);
      if (meets(best)) break;
    }
    return { ...best, tried };
  }
  // Fiel: si pesa más del objetivo, probar calidades menores mientras siga siendo fiel.
  for (let q = config.quality - config.qualityStep; best.blob.size > config.targetMaxBytes && q >= config.minQuality - 1e-9; q -= config.qualityStep) {
    const next = await run(q);
    if (!meets(next)) break;
    best = next;
  }
  // Ligera: aprovechar el margen hasta el peso objetivo mínimo para conservar más detalle.
  for (let q = best.quality + config.qualityStep; best.blob.size < config.targetMinBytes && q <= config.detailQuality + 1e-9; q += config.qualityStep) {
    const next = await run(q);
    if (next.blob.size > config.targetMinBytes) break;
    best = next;
  }
  return { ...best, tried };
}

function outputName(original: string, type: string): string {
  const base = original.replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N}_-]+/gu, '-').replace(/^-+|-+$/g, '') || 'foto';
  return `${base}.${type === 'image/webp' ? 'webp' : 'jpg'}`;
}

const abortIfNeeded = (signal?: AbortSignal) => {
  if (signal?.aborted) throw new DOMException('Optimización cancelada', 'AbortError');
};

export async function optimizeImage(
  file: File,
  options: { signal?: AbortSignal; engine?: ImageEngine; config?: OptimizationConfig } = {}
): Promise<OptimizedImage> {
  const config = options.config ?? IMAGE_OPTIMIZATION;
  const engine = options.engine ?? imageEngineOverride() ?? browserImageEngine;
  const check = await validateImageFile(file);
  if (!check.ok) throw new ImageOptimizationError(check.error);
  abortIfNeeded(options.signal);

  let decoded: DecodedImage;
  try {
    decoded = await engine.decode(file);
  } catch (e) {
    throw new ImageOptimizationError(`${file.name}: no se pudo leer la imagen (archivo dañado o formato no compatible con este navegador).`, e);
  }
  let rendered: RenderedImage | null = null;
  try {
    abortIfNeeded(options.signal);
    const target = fitWithin(decoded.width, decoded.height, config.maxWidth, config.maxHeight);
    const resized = target.width !== decoded.width || target.height !== decoded.height;

    // ¿Codifica WebP este navegador? (canvas devuelve PNG si no sabe).
    const probe = await (rendered = await decoded.render(target.width, target.height, false)).encode(config.outputType, config.quality);
    let type: string = config.outputType;
    if (probe.type !== config.outputType) {
      type = config.fallbackType;
      rendered.release();
      rendered = await decoded.render(target.width, target.height, true); // JPEG no tiene transparencia
    }
    abortIfNeeded(options.signal);

    const r = rendered;
    const chosen = await chooseQuality(async (quality) => {
      abortIfNeeded(options.signal);
      const blob = quality === config.quality && type === config.outputType ? probe : await r.encode(type, quality);
      if (blob.type !== type) throw new ImageOptimizationError(`${file.name}: el navegador no pudo generar la imagen optimizada.`);
      return { quality, blob, psnr: await r.psnr(blob) };
    }, config);

    const keepOriginal = !resized && file.type === type && file.size <= chosen.blob.size;
    const output = keepOriginal ? file : new File([chosen.blob], outputName(file.name, type), { type, lastModified: Date.now() });
    registerOptimizedFile(output);
    return {
      file: output,
      originalName: file.name,
      originalType: file.type,
      originalBytes: file.size,
      originalWidth: decoded.width,
      originalHeight: decoded.height,
      width: target.width,
      height: target.height,
      bytes: output.size,
      type,
      quality: keepOriginal ? null : chosen.quality,
      psnr: keepOriginal ? null : chosen.psnr,
      reduction: file.size > 0 ? 1 - output.size / file.size : 0,
      usedFallback: type !== config.outputType,
      keptOriginal: keepOriginal,
    };
  } catch (e) {
    if (e instanceof ImageOptimizationError || (e instanceof DOMException && e.name === 'AbortError')) throw e;
    throw new ImageOptimizationError(`${file.name}: no se pudo optimizar la imagen. Inténtalo de nuevo.`, e);
  } finally {
    rendered?.release();
    decoded.release();
  }
}

// ---------------------------------------------------------------------------
// Motor del navegador (canvas)
// ---------------------------------------------------------------------------

type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;
type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

function makeCanvas(width: number, height: number): AnyCanvas {
  if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(width, height);
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  return c;
}

function context(canvas: AnyCanvas): Ctx2D {
  const ctx = canvas.getContext('2d', { willReadFrequently: true } as CanvasRenderingContext2DSettings) as Ctx2D | null;
  if (!ctx) throw new Error('Canvas 2D no disponible');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  return ctx;
}

function canvasToBlob(canvas: AnyCanvas, type: string, quality: number): Promise<Blob> {
  if ('convertToBlob' in canvas) return canvas.convertToBlob({ type, quality });
  return new Promise((resolve, reject) =>
    (canvas as HTMLCanvasElement).toBlob((b) => (b ? resolve(b) : reject(new Error('toBlob devolvió null'))), type, quality)
  );
}

async function loadBitmap(blob: Blob): Promise<{ source: CanvasImageSource; width: number; height: number; close: () => void }> {
  if (typeof createImageBitmap === 'function') {
    // 'from-image' aplica la orientación EXIF (fotos de móvil giradas).
    const bmp = await createImageBitmap(blob, { imageOrientation: 'from-image' });
    return { source: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close() };
  }
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return { source: img, width: img.naturalWidth, height: img.naturalHeight, close: () => {} };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Reduce a la mitad mientras convenga y termina en el tamaño exacto: menos aliasing que un solo paso. */
function drawResized(source: CanvasImageSource, sw: number, sh: number, width: number, height: number, opaque: boolean): AnyCanvas {
  let current: CanvasImageSource = source;
  let cw = sw;
  let ch = sh;
  while (cw / 2 >= width && ch / 2 >= height) {
    const nw = Math.round(cw / 2);
    const nh = Math.round(ch / 2);
    const step = makeCanvas(nw, nh);
    context(step).drawImage(current, 0, 0, nw, nh);
    current = step;
    cw = nw;
    ch = nh;
  }
  const out = makeCanvas(width, height);
  const ctx = context(out);
  if (opaque) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
  }
  ctx.drawImage(current, 0, 0, width, height);
  return out;
}

/** PSNR sobre RGB; ignora píxeles transparentes en ambas imágenes. */
export function psnrRgb(a: Uint8ClampedArray, b: Uint8ClampedArray): number | null {
  if (a.length !== b.length || a.length === 0) return null;
  let sum = 0;
  let n = 0;
  for (let i = 0; i < a.length; i += 4) {
    if (a[i + 3] === 0 && b[i + 3] === 0) continue;
    const dr = a[i] - b[i];
    const dg = a[i + 1] - b[i + 1];
    const db = a[i + 2] - b[i + 2];
    sum += dr * dr + dg * dg + db * db;
    n += 3;
  }
  if (n === 0) return null;
  const mse = sum / n;
  return mse === 0 ? 99 : 10 * Math.log10((255 * 255) / mse);
}

export const browserImageEngine: ImageEngine = {
  async decode(file) {
    const bmp = await loadBitmap(file);
    return {
      width: bmp.width,
      height: bmp.height,
      async render(width, height, opaque) {
        const canvas = drawResized(bmp.source, bmp.width, bmp.height, width, height, opaque);
        const reference = context(canvas).getImageData(0, 0, width, height).data;
        return {
          width,
          height,
          encode: (type, quality) => canvasToBlob(canvas, type, quality),
          async psnr(encoded) {
            try {
              const dec = await loadBitmap(encoded);
              const c = makeCanvas(width, height);
              const ctx = context(c);
              ctx.drawImage(dec.source, 0, 0, width, height);
              dec.close();
              return psnrRgb(reference, ctx.getImageData(0, 0, width, height).data);
            } catch {
              return null;
            }
          },
          release() {
            canvas.width = canvas.height = 0;
          },
        };
      },
      release: () => bmp.close(),
    };
  },
};

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}
