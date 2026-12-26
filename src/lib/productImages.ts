import { supabase } from './supabase';
import { collectImageUrls, type ProductRow } from './products';
import { describeStorageError, ProductOperationError } from './supabaseErrors';
import { isOptimizedFile, verifyPublicImage } from './optimizedImageRegistry';

/**
 * Imágenes de productos en el bucket público `products`.
 *
 * - La lectura es pública porque el bucket es público (las URL /object/public/
 *   no pasan por RLS). Subir, reemplazar y borrar requieren las políticas de
 *   Storage para administradores (propuesta SQL F1, pendiente de aplicar).
 * - Estas validaciones son de interfaz: la garantía real debe darla el servidor
 *   (políticas + límites del bucket, ver propuestas SQL).
 */

export const PRODUCT_BUCKET = 'products';

/** Tipos aceptados y su extensión canónica. */
export const ALLOWED_IMAGE_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

/** 5 MB. Límite técnico configurable (no es una regla comercial). */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const EXTENSIONS_BY_TYPE: Record<string, string[]> = {
  'image/jpeg': ['jpg', 'jpeg'],
  'image/png': ['png'],
  'image/webp': ['webp'],
};

function readHeader(file: Blob, bytes = 12): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(new Uint8Array(reader.result as ArrayBuffer));
    reader.onerror = () => reject(reader.error);
    reader.readAsArrayBuffer(file.slice(0, bytes));
  });
}

/** Detecta el formato real por la firma del archivo (no por la extensión). */
export async function sniffImageType(file: Blob): Promise<string | null> {
  const b = await readHeader(file);
  if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.length >= 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47 && b[4] === 0x0d && b[5] === 0x0a && b[6] === 0x1a && b[7] === 0x0a) return 'image/png';
  if (
    b.length >= 12 &&
    String.fromCharCode(b[0], b[1], b[2], b[3]) === 'RIFF' &&
    String.fromCharCode(b[8], b[9], b[10], b[11]) === 'WEBP'
  )
    return 'image/webp';
  return null;
}

export type ImageValidation = { ok: true; contentType: string; extension: string } | { ok: false; error: string };

export async function validateImageFile(file: File): Promise<ImageValidation> {
  const label = file.name || 'archivo';
  if (!(file.type in ALLOWED_IMAGE_TYPES)) {
    return { ok: false, error: `${label}: formato no permitido. Usa JPG, PNG o WebP.` };
  }
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  if (!EXTENSIONS_BY_TYPE[file.type].includes(ext)) {
    return { ok: false, error: `${label}: la extensión no coincide con el tipo de imagen.` };
  }
  if (file.size === 0) return { ok: false, error: `${label}: el archivo está vacío.` };
  if (file.size > MAX_IMAGE_BYTES) {
    return { ok: false, error: `${label}: supera el tamaño máximo de ${MAX_IMAGE_BYTES / (1024 * 1024)} MB.` };
  }
  let sniffed: string | null = null;
  try {
    sniffed = await sniffImageType(file);
  } catch {
    return { ok: false, error: `${label}: no se pudo leer el archivo.` };
  }
  if (sniffed !== file.type) {
    return { ok: false, error: `${label}: el contenido no corresponde a una imagen ${ALLOWED_IMAGE_TYPES[file.type].toUpperCase()} válida.` };
  }
  return { ok: true, contentType: file.type, extension: ALLOWED_IMAGE_TYPES[file.type] };
}

/** Nombre de objeto: UUID aleatorio + extensión canónica. No usa el nombre original del archivo. */
export function buildObjectPath(extension: string): string {
  return `${crypto.randomUUID()}.${extension}`;
}

/** Prefijo de las URL públicas de este bucket (p. ej. https://x.supabase.co/storage/v1/object/public/products/). */
export function publicUrlPrefix(): string {
  const { data } = supabase.storage.from(PRODUCT_BUCKET).getPublicUrl('__prefix__');
  return data.publicUrl.replace(/__prefix__$/, '');
}

/** Ruta del objeto si la URL pertenece a este bucket; null para URL externas o temporales. */
export function objectPathFromUrl(url: string, prefix = publicUrlPrefix()): string | null {
  if (!url.startsWith(prefix)) return null;
  const path = decodeURIComponent(url.slice(prefix.length).split('?')[0]);
  return path && !path.includes('..') ? path : null;
}

export type UploadedImage = { path: string; url: string };

/**
 * Sube varios archivos YA OPTIMIZADOS (imageOptimizer). Garantías:
 *  - Un archivo que no salió del optimizador se rechaza: ninguna ruta puede subir originales.
 *  - Nombre único (UUID) y upsert: false: nunca sobrescribe la foto de otro producto.
 *  - Tras subir, comprueba que cada URL pública se puede visualizar. Si algo falla, borra
 *    lo subido en esta llamada (no deja huérfanos) y lanza un error comprensible, de modo
 *    que el producto nunca llegue a apuntar a una imagen inexistente.
 */
export async function uploadProductImages(files: File[]): Promise<UploadedImage[]> {
  const uploaded: UploadedImage[] = [];
  try {
    for (const file of files) {
      if (!isOptimizedFile(file)) {
        throw new ProductOperationError(`${file.name || 'Imagen'}: no se ha optimizado. Vuelve a seleccionarla para optimizarla antes de guardar.`);
      }
      const check = await validateImageFile(file);
      if (!check.ok) throw new ProductOperationError(check.error);
      const path = buildObjectPath(check.extension);
      const { error } = await supabase.storage.from(PRODUCT_BUCKET).upload(path, file, {
        contentType: check.contentType,
        cacheControl: '31536000',
        upsert: false,
      });
      if (error) throw new ProductOperationError(describeStorageError(error), error);
      const { data } = supabase.storage.from(PRODUCT_BUCKET).getPublicUrl(path);
      uploaded.push({ path, url: data.publicUrl });
    }
    for (const u of uploaded) {
      if (!(await verifyPublicImage(u.url))) {
        throw new ProductOperationError('La imagen se subió pero no se pudo comprobar que se vea correctamente. No se ha guardado ningún cambio; inténtalo de nuevo.');
      }
    }
    return uploaded;
  } catch (e) {
    await removeObjects(uploaded.map((u) => u.path));
    if (e instanceof ProductOperationError) throw e;
    throw new ProductOperationError(describeStorageError(e), e);
  }
}

/** Borrado de objetos que nunca llegaron a referenciarse (rollback). Errores silenciosos. */
export async function removeObjects(paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  try {
    await supabase.storage.from(PRODUCT_BUCKET).remove(paths);
  } catch {
    // Un fallo aquí solo deja un archivo huérfano; no afecta a los datos.
  }
}

/**
 * Borra objetos e informa de cuáles se borraron de verdad. Storage no devuelve
 * error cuando la RLS impide borrar: simplemente no incluye ese objeto en la
 * respuesta, así que se compara lo pedido con lo devuelto.
 */
export async function removeObjectsReport(paths: string[]): Promise<{ removed: string[]; failed: string[] }> {
  const unique = [...new Set(paths)];
  if (unique.length === 0) return { removed: [], failed: [] };
  try {
    const { data, error } = await supabase.storage.from(PRODUCT_BUCKET).remove(unique);
    if (error || !Array.isArray(data)) return { removed: [], failed: unique };
    const done = new Set((data as Array<{ name?: string }>).map((o) => o.name));
    return { removed: unique.filter((p) => done.has(p)), failed: unique.filter((p) => !done.has(p)) };
  } catch {
    return { removed: [], failed: unique };
  }
}

export type CleanupResult = { removed: string[]; kept: string[]; skipped: boolean };

/**
 * Tras reemplazar o quitar imágenes de un producto, borra del bucket las que ya
 * no use NINGÚN producto. Si no se puede comprobar el uso, no borra nada.
 * Nunca borra URL externas ni temporales (solo objetos de este bucket).
 */
export async function cleanupUnusedImages(candidateUrls: string[]): Promise<CleanupResult> {
  const prefix = publicUrlPrefix();
  const candidates = [...new Set(candidateUrls)]
    .map((url) => ({ url, path: objectPathFromUrl(url, prefix) }))
    .filter((c): c is { url: string; path: string } => c.path !== null);
  if (candidates.length === 0) return { removed: [], kept: [], skipped: false };

  // El administrador ve todos los productos, también los inactivos (products_select_admin).
  const { data, error } = await supabase.from('products').select('id, image, material, materials');
  if (error || !Array.isArray(data)) return { removed: [], kept: candidates.map((c) => c.url), skipped: true };

  const inUse = new Set<string>();
  for (const row of data as Array<Pick<ProductRow, 'image' | 'material' | 'materials'>>) {
    collectImageUrls(row).forEach((u) => inUse.add(u));
  }
  const toRemove = candidates.filter((c) => !inUse.has(c.url));
  const kept = candidates.filter((c) => inUse.has(c.url)).map((c) => c.url);
  if (toRemove.length === 0) return { removed: [], kept, skipped: false };

  const { error: removeError } = await supabase.storage.from(PRODUCT_BUCKET).remove(toRemove.map((c) => c.path));
  if (removeError) return { removed: [], kept: candidates.map((c) => c.url), skipped: true };
  return { removed: toRemove.map((c) => c.url), kept, skipped: false };
}
