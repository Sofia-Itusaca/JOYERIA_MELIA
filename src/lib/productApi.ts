import { supabase } from './supabase';
import {
  buildInsertPayload,
  buildUpdatePayload,
  collectImageUrls,
  LEGACY_SCHEMA,
  type ProductFormValues,
  type ProductRow,
  type ProductSchema,
  type ResolvedMaterial,
} from './products';
import {
  cleanupUnusedImages,
  objectPathFromUrl,
  publicUrlPrefix,
  removeObjects,
  removeObjectsReport,
  uploadProductImages,
  type CleanupResult,
} from './productImages';
import { describeDatabaseError, describeDeleteError, ProductOperationError } from './supabaseErrors';

/**
 * Operaciones de productos para el panel de administración.
 * La autorización la impone el servidor (RLS de E2.2 con current_user_is_admin());
 * aquí solo se traducen los errores. El borrado físico nunca usa DELETE directo:
 * solo la RPC admin_delete_product (propuesta F1.2), que comprueba todo en el servidor.
 */

let schemaPromise: Promise<ProductSchema> | null = null;

/**
 * Detecta si existen las columnas `sizes`/`lengths` (propuesta SQL F1) con una
 * consulta de solo lectura que no devuelve filas. Ante cualquier duda se usa el
 * esquema actual, cuyas columnas siempre existen.
 */
export function detectProductSchema(): Promise<ProductSchema> {
  if (!schemaPromise) {
    // Cada capacidad se detecta por separado con una consulta sin filas: `price_usd` solo existe
    // tras la migración G1. Ante cualquier error se asume que la columna no existe.
    const probe = async (cols: string): Promise<boolean> => {
      try {
        const { error } = await supabase.from('products').select(cols).limit(0);
        return !error;
      } catch {
        return false;
      }
    };
    schemaPromise = (async () => {
      const [hasOptionArrays, hasPriceUsd, hasNoveltyStart] = await Promise.all([
        probe('sizes, lengths'),
        probe('price_usd'),
        probe('novelty_started_at'),
      ]);
      return { ...LEGACY_SCHEMA, hasOptionArrays, hasPriceUsd, hasNoveltyStart };
    })();
  }
  return schemaPromise;
}

/** Solo para tests. */
export function resetProductSchemaCache() {
  schemaPromise = null;
}

/** Traduce también las excepciones (p. ej. fallos de red) a errores comprensibles. */
async function guard<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ProductOperationError) throw e;
    throw new ProductOperationError(describeDatabaseError(e), e);
  }
}

export function fetchAdminProducts(): Promise<ProductRow[]> {
  return guard(() => fetchAdminProductsRaw());
}

async function fetchAdminProductsRaw(): Promise<ProductRow[]> {
  const { data, error } = await supabase.from('products').select('*').order('created_at', { ascending: false });
  if (error) throw new ProductOperationError(describeDatabaseError(error), error);
  return (data ?? []) as ProductRow[];
}

export function fetchAdminProduct(id: string): Promise<ProductRow | null> {
  return guard(() => fetchAdminProductRaw(id));
}

async function fetchAdminProductRaw(id: string): Promise<ProductRow | null> {
  const { data, error } = await supabase.from('products').select('*').eq('id', id).maybeSingle();
  if (error) throw new ProductOperationError(describeDatabaseError(error), error);
  return (data as ProductRow | null) ?? null;
}

/** Sube las imágenes nuevas del formulario y devuelve materiales con URL definitivas. */
async function resolveMaterials(values: ProductFormValues): Promise<{ materials: ResolvedMaterial[]; uploadedPaths: string[] }> {
  const newFiles = values.materials.flatMap((m) => m.images.filter((i) => i.kind === 'new').map((i) => (i as { file: File }).file));
  const uploaded = await uploadProductImages(newFiles);
  let cursor = 0;
  const materials = values.materials.map((m) => ({
    type: m.type,
    images: m.images.map((img) => (img.kind === 'existing' ? img.url : uploaded[cursor++].url)),
  }));
  return { materials, uploadedPaths: uploaded.map((u) => u.path) };
}

export function createProduct(values: ProductFormValues): Promise<ProductRow> {
  return guard(() => createProductRaw(values));
}

async function createProductRaw(values: ProductFormValues): Promise<ProductRow> {
  const schema = await detectProductSchema();
  const { materials, uploadedPaths } = await resolveMaterials(values);
  const payload = buildInsertPayload(values, materials, schema);

  let result: { data: unknown; error: unknown };
  try {
    result = await supabase.from('products').insert(payload).select('*').single();
  } catch (e) {
    result = { data: null, error: e };
  }
  const { data, error } = result;
  if (error || !data) {
    await removeObjects(uploadedPaths); // las imágenes no llegaron a usarse
    throw new ProductOperationError(describeDatabaseError(error), error);
  }
  return data as ProductRow;
}

export type UpdateResult = { row: ProductRow; changed: boolean; cleanup: CleanupResult | null };

export function updateProduct(original: ProductRow, values: ProductFormValues): Promise<UpdateResult> {
  return guard(() => updateProductRaw(original, values));
}

async function updateProductRaw(original: ProductRow, values: ProductFormValues): Promise<UpdateResult> {
  const schema = await detectProductSchema();
  const { materials, uploadedPaths } = await resolveMaterials(values);
  const payload = buildUpdatePayload(original, values, materials, schema);

  if (Object.keys(payload).length === 0) {
    return { row: original, changed: false, cleanup: null };
  }

  // .select() devuelve la fila solo si RLS permitió el UPDATE: si no hay fila,
  // no se modificó nada (sin permisos o producto inexistente).
  let result: { data: unknown; error: unknown };
  try {
    result = await supabase.from('products').update(payload).eq('id', original.id).select('*').maybeSingle();
  } catch (e) {
    result = { data: null, error: e };
  }
  const { data, error } = result;
  if (error || !data) {
    await removeObjects(uploadedPaths);
    throw new ProductOperationError(describeDatabaseError(error ?? { code: 'PGRST116' }), error);
  }

  const row = data as ProductRow;
  const stillUsed = new Set(collectImageUrls(row));
  const dropped = collectImageUrls(original).filter((u) => !stillUsed.has(u));
  const cleanup = dropped.length > 0 ? await cleanupUnusedImages(dropped) : null;
  return { row, changed: true, cleanup };
}

/** Palabra que el administrador debe escribir; el servidor la vuelve a exigir. */
export const DELETE_CONFIRMATION_WORD = 'ELIMINAR';

export type DeleteResult = {
  sku: string | null;
  name: string | null;
  /** Imágenes exclusivas borradas del bucket. */
  removedImages: string[];
  /** Imágenes que otro producto sigue usando: no se tocan. */
  keptSharedImages: string[];
  /** Imágenes exclusivas que Storage no borró: quedan sin uso (se avisa). */
  orphanedImages: string[];
  /**
   * Líneas de venta que conservan nombre, SKU, cantidad y precio tras borrar el producto
   * (propuesta F2). null si el servidor no lo informa (F1.2, que bloquea con pedidos).
   */
  preservedOrderLines: number | null;
};

type DeleteRpcResult = {
  id: string;
  product_code: string | null;
  name: string | null;
  preserved_order_lines?: number;
  exclusive_image_urls?: string[];
  shared_image_urls?: string[];
};

/**
 * Eliminación permanente. Orden seguro:
 *  1. RPC transaccional en el servidor (admin, confirmación; con F2 copia nombre y SKU
 *     en las líneas de venta y las desvincula sin tocar cantidades, precios ni pedidos;
 *     borra la fila y calcula qué imágenes del bucket ya no usa nadie). Si falla, no
 *     cambia nada.
 *  2. Solo tras el éxito, borra esas imágenes por la API de Storage. Si este paso
 *     falla, el producto ya no existe y los archivos quedan sin uso (se informa).
 * Nunca intenta borrar URL externas ni blob:/data: (objectPathFromUrl devuelve null).
 */
export function deleteProductPermanently(id: string, confirmation: string): Promise<DeleteResult> {
  return guardDelete(() => deleteProductPermanentlyRaw(id, confirmation));
}

async function guardDelete<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof ProductOperationError) throw e;
    throw new ProductOperationError(describeDeleteError(e), e);
  }
}

async function deleteProductPermanentlyRaw(id: string, confirmation: string): Promise<DeleteResult> {
  if (confirmation !== DELETE_CONFIRMATION_WORD) {
    throw new ProductOperationError(describeDeleteError({ message: 'CONFIRMATION_REQUIRED' }));
  }
  const { data, error } = await supabase.rpc('admin_delete_product', { p_product_id: id, p_confirmation: confirmation });
  if (error || !data) throw new ProductOperationError(describeDeleteError(error), error);

  const res = data as DeleteRpcResult;
  const prefix = publicUrlPrefix();
  const targets = (res.exclusive_image_urls ?? [])
    .map((url) => ({ url, path: objectPathFromUrl(url, prefix) }))
    .filter((t): t is { url: string; path: string } => t.path !== null);
  const { removed, failed } = await removeObjectsReport(targets.map((t) => t.path));
  const failedSet = new Set(failed);
  return {
    sku: res.product_code ?? null,
    name: res.name ?? null,
    removedImages: targets.filter((t) => removed.includes(t.path)).map((t) => t.url),
    keptSharedImages: res.shared_image_urls ?? [],
    orphanedImages: targets.filter((t) => failedSet.has(t.path)).map((t) => t.url),
    preservedOrderLines: typeof res.preserved_order_lines === 'number' ? res.preserved_order_lines : null,
  };
}

/** Activar / desactivar (eliminación lógica, D-4). */
export function setProductActive(id: string, active: boolean): Promise<ProductRow> {
  return guard(() => setProductActiveRaw(id, active));
}

async function setProductActiveRaw(id: string, active: boolean): Promise<ProductRow> {
  const { data, error } = await supabase.from('products').update({ active }).eq('id', id).select('*').maybeSingle();
  if (error || !data) throw new ProductOperationError(describeDatabaseError(error ?? { code: 'PGRST116' }), error);
  return data as ProductRow;
}
