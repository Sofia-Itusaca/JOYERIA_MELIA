import type { Product } from '../app/types';
import { formatUsdInput, parseUsdInput, penToBaseUsd, referencePen, usdUnits } from './pricing';
import type { OptimizedImage } from './imageOptimizer';

/**
 * Modelo de datos de public.products y reglas de conversión.
 *
 * Esquema REAL (documentado en D1–D12 y comprobado con select=*):
 *   id uuid, name text, price numeric, image text, category text, material text,
 *   sixe text (sin uso), length text, stock bigint, created_at timestamp,
 *   product_code text (SKU, lo genera el trigger), active boolean,
 *   "targetGender" text, description text, size text, materials jsonb.
 * Las columnas `sizes` y `lengths` NO existen hoy (PostgREST responde 42703).
 * Solo existirán si se aplica la propuesta SQL F1 (ver supabase/propuestas/).
 */

export type ProductRow = {
  id: string;
  name: string | null;
  price: number | string | null;
  /** Solo tras aplicar la propuesta SQL G1 (precio base en USD, 4 decimales). */
  price_usd?: number | string | null;
  image: string | null;
  category: string | null;
  material: string | null;
  sixe?: string | null;
  length: string | null;
  stock: number | string | null;
  created_at?: string | null;
  /** Solo tras aplicar la propuesta SQL N1 (inicio del periodo de novedad, hora del servidor). */
  novelty_started_at?: string | null;
  product_code: string | null;
  active: boolean | null;
  targetGender: string | null;
  description: string | null;
  size: string | null;
  materials: unknown;
  /** Solo tras aplicar la propuesta SQL F1. */
  sizes?: string[] | null;
  lengths?: Array<number | string> | null;
};

/**
 * Capacidades del esquema detectadas en tiempo de ejecución.
 * - hasOptionArrays: columnas `sizes`/`lengths` (propuesta F1).
 * - hasPriceUsd: columna `price_usd` (propuesta G1, precio base en USD).
 * - hasNoveltyStart: columna `novelty_started_at` (propuesta N1, productos nuevos).
 */
export type ProductSchema = { hasOptionArrays: boolean; hasPriceUsd: boolean; hasNoveltyStart?: boolean };

export const LEGACY_SCHEMA: ProductSchema = { hasOptionArrays: false, hasPriceUsd: false, hasNoveltyStart: false };

/**
 * Columnas que el frontend puede escribir. Nunca: id, created_at, product_code
 * (SKU permanente, lo asigna la BD) ni sixe.
 */
const BASE_WRITABLE = [
  'name',
  'description',
  'price',
  'image',
  'category',
  'material',
  'materials',
  'size',
  'length',
  'stock',
  'active',
  'targetGender',
] as const;

export function writableColumns(schema: ProductSchema): string[] {
  const cols: string[] = [...BASE_WRITABLE];
  if (schema.hasOptionArrays) cols.push('sizes', 'lengths');
  if (schema.hasPriceUsd) cols.push('price_usd');
  if (schema.hasNoveltyStart) cols.push('novelty_started_at');
  return cols;
}

/**
 * Precio base en USD de una fila: `price_usd` si existe (G1); si no, se deriva del precio
 * en soles guardado con la cotización de referencia (misma fórmula que la migración G1).
 * Devuelve null si la fila no tiene precio.
 */
export function rowBaseUsd(row: Pick<ProductRow, 'price' | 'price_usd'>): number | null {
  const usd = toNumber(row.price_usd);
  if (row.price_usd !== null && row.price_usd !== undefined && row.price_usd !== '' && usd > 0) return usd;
  const pen = toNumber(row.price);
  if (row.price === null || row.price === undefined || row.price === '' || !(pen > 0)) return null;
  return penToBaseUsd(pen);
}

export const CATEGORY_OPTIONS = [
  { value: 'rings', label: 'Anillos' },
  { value: 'necklaces', label: 'Collares' },
  { value: 'bracelets', label: 'Pulseras' },
  { value: 'earrings', label: 'Aretes' },
  { value: 'watches', label: 'Relojes' },
] as const;

export const GENDER_OPTIONS = [
  { value: 'ella', label: 'Ella' },
  { value: 'ellos', label: 'Ellos' },
  { value: 'babys', label: 'Babys' },
  { value: 'unisex', label: 'Unisex' },
] as const;

export const MATERIAL_OPTIONS = [
  { value: 'gold', label: 'Oro' },
  { value: 'silver', label: 'Plata' },
  { value: 'stainless-steel', label: 'Acero Inoxidable' },
  { value: 'copper', label: 'Cobre' },
  { value: 'bronze', label: 'Bronce' },
  { value: 'rose-gold', label: 'Oro Rosa' },
  { value: 'gems', label: 'Gemas' },
] as const;

export function materialLabel(value: string): string {
  return MATERIAL_OPTIONS.find((m) => m.value === value)?.label ?? value;
}

// ---------------------------------------------------------------------------
// Tallas y largos
// ---------------------------------------------------------------------------

/**
 * Separador de varias opciones dentro de las columnas de texto `size`/`length`.
 * Es la convención que YA existe en los datos (un producto tiene size = "3, 2, 1").
 * Se usa coma + espacio para no partir valores con coma decimal como "6,5".
 */
export const OPTION_SEPARATOR = ', ';
const SPLIT_REGEX = /,\s+/;

/** Convierte el texto de `size`/`length` en una lista de opciones (sin duplicados). */
export function parseOptionList(text: string | null | undefined): string[] {
  if (!text) return [];
  const seen = new Set<string>();
  for (const part of text.split(SPLIT_REGEX)) {
    const value = part.trim();
    if (value) seen.add(value);
  }
  return [...seen];
}

export function joinOptionList(values: string[]): string | null {
  return values.length > 0 ? values.join(OPTION_SEPARATOR) : null;
}

/** Interpreta un largo en cm: "45", "45.5", "45,5", "45 cm". */
export function parseLength(value: string | number): number | null {
  if (typeof value === 'number') return Number.isFinite(value) && value > 0 ? value : null;
  const cleaned = value.trim().replace(/\s*cm$/i, '').replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
  const n = Number(cleaned);
  return n > 0 ? n : null;
}

export type ParsedOptions = {
  sizes: string[];
  lengths: number[];
  /** Valores de largo que no se pudieron interpretar (se conservan intactos en la BD). */
  invalidLengths: string[];
};

export function readOptions(row: ProductRow): ParsedOptions {
  // Con la propuesta SQL aplicada, la columna `sizes` es la fuente; si no, `size`.
  const sizes =
    Array.isArray(row.sizes) && row.sizes.length > 0
      ? [...new Set(row.sizes.map((s) => String(s).trim()).filter(Boolean))]
      : parseOptionList(row.size);

  const rawLengths: Array<string | number> =
    Array.isArray(row.lengths) && row.lengths.length > 0 ? row.lengths : parseOptionList(row.length);

  const lengths: number[] = [];
  const invalidLengths: string[] = [];
  for (const raw of rawLengths) {
    const n = parseLength(raw);
    if (n === null) invalidLengths.push(String(raw));
    else if (!lengths.includes(n)) lengths.push(n);
  }
  return { sizes, lengths, invalidLengths };
}

// ---------------------------------------------------------------------------
// Fila de BD -> Product (catálogo, detalle, panel)
// ---------------------------------------------------------------------------

type MaterialEntry = { type: string; images: string[] };

export function readMaterials(row: Pick<ProductRow, 'materials' | 'material' | 'image'>): MaterialEntry[] {
  if (Array.isArray(row.materials) && row.materials.length > 0) {
    return row.materials
      .filter((m): m is { type: unknown; images?: unknown } => !!m && typeof m === 'object')
      .map((m) => ({
        type: String(m.type ?? ''),
        images: Array.isArray(m.images) ? m.images.filter((u): u is string => typeof u === 'string' && u !== '') : [],
      }));
  }
  // Productos antiguos sin `materials`: se deriva de `material` + `image`
  // (mismo criterio que ya usaban el catálogo y el detalle).
  return [{ type: row.material || 'gold', images: row.image ? [row.image] : [] }];
}

export function toNumber(value: number | string | null | undefined): number {
  if (value === null || value === undefined || value === '') return 0;
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

export function normalizeProduct(row: ProductRow): Product {
  const { sizes, lengths } = readOptions(row);
  return {
    id: row.id,
    name: row.name ?? '',
    description: row.description ?? '',
    price: toNumber(row.price),
    priceUsd: row.price_usd === null || row.price_usd === undefined || row.price_usd === '' ? undefined : toNumber(row.price_usd) || undefined,
    image: row.image ?? undefined,
    category: (row.category ?? 'rings') as Product['category'],
    materials: readMaterials(row),
    sizes: sizes.length > 0 ? sizes : undefined,
    lengths: lengths.length > 0 ? lengths : undefined,
    stock: toNumber(row.stock),
    active: row.active !== false,
    targetGender: (row.targetGender ?? 'unisex') as Product['targetGender'],
    sku: row.product_code ?? null,
    createdAt: row.created_at ?? null,
    noveltyStartedAt: row.novelty_started_at ?? null,
  };
}

/** Todas las URL de imagen referenciadas por una fila (image + materials). */
export function collectImageUrls(row: Pick<ProductRow, 'image' | 'materials' | 'material'>): string[] {
  const urls = new Set<string>();
  if (row.image) urls.add(row.image);
  if (Array.isArray(row.materials)) {
    for (const m of row.materials as Array<{ images?: unknown }>) {
      if (m && Array.isArray(m.images)) m.images.forEach((u) => typeof u === 'string' && u && urls.add(u));
    }
  }
  return [...urls];
}

/** URL temporal del navegador guardada por error en la BD (no es una imagen real). */
export function isBrokenImageUrl(url: string): boolean {
  return url.startsWith('blob:') || url.startsWith('data:');
}

// ---------------------------------------------------------------------------
// Formulario
// ---------------------------------------------------------------------------

export type FormImage =
  | { kind: 'existing'; key: string; url: string }
  /** Imagen nueva: `file` es SIEMPRE la versión optimizada (WebP); `previewUrl` la muestra. */
  | { kind: 'new'; key: string; file: File; previewUrl: string; optimization: OptimizedImage };

export type FormMaterial = { type: string; images: FormImage[] };

export type ProductFormValues = {
  name: string;
  description: string;
  /** Precio base en US$ (texto del input, hasta 4 decimales); se valida y convierte al guardar. */
  priceUsd: string;
  stock: string;
  category: string;
  targetGender: string;
  active: boolean;
  materials: FormMaterial[];
  sizes: string[];
  lengths: number[];
};

let keySeq = 0;
export const nextImageKey = () => `img-${++keySeq}`;

export function emptyFormValues(): ProductFormValues {
  return {
    name: '',
    description: '',
    priceUsd: '',
    stock: '',
    category: 'rings',
    targetGender: 'ella',
    active: true,
    materials: [{ type: 'gold', images: [] }],
    sizes: [],
    lengths: [],
  };
}

export function rowToFormValues(row: ProductRow): ProductFormValues {
  const { sizes, lengths } = readOptions(row);
  return {
    name: row.name ?? '',
    description: row.description ?? '',
    priceUsd: (() => {
      const usd = rowBaseUsd(row);
      return usd === null ? '' : formatUsdInput(usd);
    })(),
    stock: row.stock === null || row.stock === undefined ? '' : String(row.stock),
    category: row.category ?? '',
    targetGender: row.targetGender ?? '',
    active: row.active !== false,
    materials: readMaterials(row).map((m) => ({
      type: m.type,
      images: m.images.map((url) => ({ kind: 'existing' as const, key: nextImageKey(), url })),
    })),
    sizes,
    lengths,
  };
}

export type FieldErrors = Partial<Record<'name' | 'description' | 'priceUsd' | 'stock' | 'category' | 'targetGender' | 'materials' | 'sizes' | 'lengths', string>>;

export const MAX_NAME_LENGTH = 200;
export const MAX_DESCRIPTION_LENGTH = 5000;
export const MAX_OPTION_LENGTH = 20;

/** Valida una talla individual antes de añadirla a la lista. */
export function validateSizeValue(value: string): string | null {
  const v = value.trim();
  if (!v) return 'Escribe una talla.';
  if (v.length > MAX_OPTION_LENGTH) return `La talla no puede superar ${MAX_OPTION_LENGTH} caracteres.`;
  if (SPLIT_REGEX.test(v)) return 'Añade cada talla por separado (no uses ", " dentro de una talla).';
  return null;
}

export function validateProductForm(values: ProductFormValues): FieldErrors {
  const errors: FieldErrors = {};
  const name = values.name.trim();
  if (!name) errors.name = 'El nombre es obligatorio.';
  else if (name.length > MAX_NAME_LENGTH) errors.name = `Máximo ${MAX_NAME_LENGTH} caracteres.`;

  const description = values.description.trim();
  if (!description) errors.description = 'La descripción es obligatoria.';
  else if (description.length > MAX_DESCRIPTION_LENGTH) errors.description = `Máximo ${MAX_DESCRIPTION_LENGTH} caracteres.`;

  // Precio base en USD (G1): > 0, entre los límites aprobados y como máximo 4 decimales.
  const usd = parseUsdInput(values.priceUsd);
  if (!usd.ok) errors.priceUsd = usd.error;

  // Stock: entero >= 0.
  const stockText = values.stock.trim();
  if (!stockText) errors.stock = 'El stock es obligatorio.';
  else if (!/^\d+$/.test(stockText)) errors.stock = 'El stock debe ser un número entero mayor o igual que 0.';

  if (!CATEGORY_OPTIONS.some((c) => c.value === values.category)) errors.category = 'Selecciona una categoría.';
  if (!GENDER_OPTIONS.some((g) => g.value === values.targetGender)) errors.targetGender = 'Selecciona para quién es.';

  if (values.materials.length === 0) errors.materials = 'Selecciona al menos un material.';
  else if (values.materials.some((m) => !m.type.trim())) errors.materials = 'Hay un material sin nombre.';

  const badSize = values.sizes.map(validateSizeValue).find((e) => e !== null);
  if (badSize) errors.sizes = badSize;
  if (values.lengths.some((l) => !(Number.isFinite(l) && l > 0))) errors.lengths = 'Los largos deben ser números mayores que 0.';

  return errors;
}

// ---------------------------------------------------------------------------
// Payloads (solo columnas existentes y escribibles)
// ---------------------------------------------------------------------------

export type ResolvedMaterial = { type: string; images: string[] };

function optionColumns(sizes: string[], lengths: number[], schema: ProductSchema): Record<string, unknown> {
  const cols: Record<string, unknown> = {
    size: joinOptionList(sizes),
    length: joinOptionList(lengths.map(String)),
  };
  if (schema.hasOptionArrays) {
    cols.sizes = sizes.length > 0 ? sizes : null;
    cols.lengths = lengths.length > 0 ? lengths : null;
  }
  return cols;
}

/**
 * Columnas de precio a partir del precio base en USD del formulario.
 * - Con G1 (`price_usd`): se guardan `price_usd` (fuente de verdad) y `price` = US$ × 3.497,
 *   el mismo valor que calcula el trigger de G1 (la fila queda coherente aunque el trigger no exista).
 * - Sin G1: solo existe `price`; se guarda US$ × 3.497 en soles de referencia.
 */
function priceColumns(values: ProductFormValues, schema: ProductSchema): Record<string, unknown> {
  const parsed = parseUsdInput(values.priceUsd);
  if (!parsed.ok) return {};
  const cols: Record<string, unknown> = { price: referencePen(parsed.value) };
  if (schema.hasPriceUsd) cols.price_usd = parsed.value;
  return cols;
}

function pick(payload: Record<string, unknown>, schema: ProductSchema): Record<string, unknown> {
  const allowed = new Set(writableColumns(schema));
  return Object.fromEntries(Object.entries(payload).filter(([k]) => allowed.has(k)));
}

export function buildInsertPayload(
  values: ProductFormValues,
  materials: ResolvedMaterial[],
  schema: ProductSchema
): Record<string, unknown> {
  return pick(
    {
      name: values.name.trim(),
      description: values.description.trim(),
      ...priceColumns(values, schema),
      stock: Number(values.stock.trim()),
      category: values.category,
      targetGender: values.targetGender,
      active: values.active,
      material: materials[0]?.type ?? null,
      materials,
      image: materials.flatMap((m) => m.images)[0] ?? null,
      ...optionColumns(values.sizes, values.lengths, schema),
    },
    schema
  );
}

const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const sameList = <T,>(a: T[], b: T[]) => a.length === b.length && a.every((v, i) => v === b[i]);

/**
 * Solo incluye las columnas que cambiaron respecto a la fila original. Así,
 * lo que el administrador no toca (por ejemplo, tallas guardadas en un formato
 * que no se puede interpretar, o `materials` nulo) se conserva tal cual.
 */
export function buildUpdatePayload(
  original: ProductRow,
  values: ProductFormValues,
  materials: ResolvedMaterial[],
  schema: ProductSchema
): Record<string, unknown> {
  const next = buildInsertPayload(values, materials, schema);
  const changes: Record<string, unknown> = {};

  if (next.name !== (original.name ?? '')) changes.name = next.name;
  if (next.description !== (original.description ?? '')) changes.description = next.description;
  // Precio: solo si el precio base en USD cambió (comparado en diezmilésimas, sin error binario).
  // Editar otros datos nunca reescribe el precio: no hay conversiones acumulativas.
  const parsedUsd = parseUsdInput(values.priceUsd);
  const originalUsd = rowBaseUsd(original);
  if (parsedUsd.ok && (originalUsd === null || usdUnits(parsedUsd.value) !== usdUnits(originalUsd))) {
    changes.price = next.price;
    if (schema.hasPriceUsd) changes.price_usd = next.price_usd;
  }
  if (next.stock !== toNumber(original.stock) || original.stock === null) changes.stock = next.stock;
  if (next.category !== original.category) changes.category = next.category;
  if (next.targetGender !== original.targetGender) changes.targetGender = next.targetGender;
  if (next.active !== (original.active !== false)) changes.active = next.active;

  // Materiales e imágenes: se comparan con la vista normalizada de la fila.
  if (!sameJson(materials, readMaterials(original))) {
    changes.materials = next.materials;
    if (next.material !== original.material) changes.material = next.material;
    if (next.image !== original.image) changes.image = next.image;
  }

  // Tallas/largos: solo si la lista cambió.
  const before = readOptions(original);
  if (!sameList(values.sizes, before.sizes)) {
    changes.size = next.size;
    if (schema.hasOptionArrays) changes.sizes = next.sizes;
  }
  if (!sameList(values.lengths, before.lengths)) {
    changes.length = next.length;
    if (schema.hasOptionArrays) changes.lengths = next.lengths;
  }

  // Productos nuevos (N1): guardar una modificación reinicia el periodo de novedad de 45 días.
  // El valor enviado solo señala el reinicio: el trigger de N1 lo sustituye por now() del servidor.
  // Activar o desactivar no es una modificación del producto y no reinicia el periodo.
  const contentChanges = Object.keys(pick(changes, schema)).filter((k) => k !== 'active');
  if (schema.hasNoveltyStart && contentChanges.length > 0) changes.novelty_started_at = new Date().toISOString();

  return pick(changes, schema);
}

// ---------------------------------------------------------------------------
// Presentación
// ---------------------------------------------------------------------------

const penFormatter = new Intl.NumberFormat('es-PE', { style: 'currency', currency: 'PEN' });

/** Importes en PEN con símbolo S/ (D-7). */
export function formatPEN(amount: number): string {
  return penFormatter.format(amount);
}
