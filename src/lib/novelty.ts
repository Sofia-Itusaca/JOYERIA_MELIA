import type { Product } from '../app/types';

/**
 * Productos nuevos.
 *
 * Un producto es «Nuevo» durante NOVELTY_DAYS días desde el inicio de su periodo de novedad:
 *   · `novelty_started_at` (propuesta SQL N1): la BD lo fija con now() al crear el producto y
 *     lo reinicia con now() cada vez que el panel guarda una modificación. La hora es la del
 *     servidor, nunca la del navegador.
 *   · Mientras N1 no esté aplicada: `created_at` (también fijado por la BD al crear).
 * Las fechas vienen siempre de la base de datos; nada se guarda en el navegador.
 */
export const NOVELTY_DAYS = 45;
export const DAY_MS = 86_400_000;
export const NOVELTY_MS = NOVELTY_DAYS * DAY_MS;

/**
 * Convierte una marca de tiempo de PostgreSQL en milisegundos.
 * `created_at` es `timestamp` sin zona: Supabase lo guarda en UTC, así que se interpreta como UTC
 * (sin esto, cada navegador lo leería en su zona local y el plazo variaría hasta 14 horas).
 */
export function parseDbTimestamp(value: string | null | undefined): number | null {
  if (!value) return null;
  let text = value.trim().replace(' ', 'T');
  if (!/^\d{4}-\d{2}-\d{2}/.test(text)) return null;
  if (!/T/.test(text)) text += 'T00:00:00';
  if (!/(Z|[+-]\d{2}(:?\d{2})?)$/i.test(text)) text += 'Z';
  // Los milisegundos de JS admiten 3 decimales; PostgreSQL envía hasta 6.
  text = text.replace(/(\.\d{3})\d+/, '$1');
  const ms = Date.parse(text);
  return Number.isNaN(ms) ? null : ms;
}

type Dated = Pick<Product, 'createdAt' | 'noveltyStartedAt'>;

/** Inicio del periodo de novedad (ms) o null si el producto no tiene fechas. */
export function noveltyStart(product: Dated): number | null {
  return parseDbTimestamp(product.noveltyStartedAt) ?? parseDbTimestamp(product.createdAt);
}

/**
 * ¿Está dentro de su periodo de novedad? Vence exactamente a los 45 días (45 × 24 h).
 * Una fecha ligeramente futura (reloj del dispositivo atrasado) cuenta como recién creada.
 */
export function isNewProduct(product: Dated, now: number = Date.now()): boolean {
  const start = noveltyStart(product);
  return start !== null && now - start < NOVELTY_MS;
}

const byNewest = (a: Product, b: Product) =>
  (noveltyStart(b) ?? -Infinity) - (noveltyStart(a) ?? -Infinity) || (b.sku ?? '').localeCompare(a.sku ?? '');

/** Imagen principal que muestran el catálogo y el banner. */
export function productImage(product: Pick<Product, 'image' | 'materials'>): string {
  return product.image || product.materials?.[0]?.images?.[0] || '';
}

/**
 * Producto activo creado o modificado más recientemente que tiene fotografía (para el banner).
 * Con fechas iguales, gana el SKU mayor (el último asignado).
 */
export function latestProduct(products: Product[]): Product | null {
  return [...products].filter((p) => p.active !== false && productImage(p) && noveltyStart(p) !== null).sort(byNewest)[0] ?? null;
}

/** Productos activos dentro de su periodo de novedad, del más reciente al más antiguo. */
export function newProducts(products: Product[], now: number = Date.now()): Product[] {
  return products.filter((p) => p.active !== false && isNewProduct(p, now)).sort(byNewest);
}

/** Mezcla aleatoria (Fisher–Yates) sin modificar la lista original. */
export function shuffle<T>(items: readonly T[], random: () => number = Math.random): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
