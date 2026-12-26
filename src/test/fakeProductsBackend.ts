/**
 * Backend SIMULADO de public.products y del bucket `products` para los tests.
 * NO contacta con Supabase. Emula lo que está en producción (E1/E2.2):
 *  - anon y clientes: SELECT solo de filas activas; sin escritura.
 *    · anon: sin GRANT → 42501 en INSERT/UPDATE.
 *    · cliente autenticado: GRANT sí, RLS admin-only → INSERT 42501; UPDATE afecta 0 filas.
 *  - admin: SELECT de todo, INSERT/UPDATE permitidos (products_*_admin).
 *  - Columnas inexistentes: SELECT → 42703; INSERT/UPDATE → PGRST204.
 *  - Trigger simulado que asigna product_code.
 *  - Storage: sin políticas (estado actual tras E1b) nadie puede subir/borrar;
 *    con `storagePolicies = true` (propuesta F1) solo el admin.
 *  - RPC admin_delete_product con las mismas reglas que el SQL:
 *    · deleteRpcVersion 'F2' (por defecto, propuesta F2): admin, confirmación ELIMINAR,
 *      generador de SKU seguro; copia nombre y SKU en las líneas de venta, las desvincula
 *      (product_id = null) sin tocar cantidad, precio ni pedidos, y borra el producto;
 *    · 'F1.2' (propuesta anterior): igual, pero se niega si hay líneas de pedido.
 *    Devuelve las imágenes del bucket que ya no usa ningún otro producto.
 */
import type { ProductRow } from '../lib/products';

export type Role = 'anon' | 'client' | 'admin';

const LEGACY_COLUMNS = [
  'id', 'name', 'price', 'image', 'category', 'material', 'sixe', 'length', 'stock', 'created_at',
  'product_code', 'active', 'targetGender', 'description', 'size', 'materials',
];

export const STORAGE_BASE = 'https://proyecto-ficticio.supabase.co/storage/v1/object/public/products/';

type DbError = { code: string; message: string };

export type OrderLine = {
  id: string;
  order_id: string;
  product_id: string | null;
  quantity: number;
  price: number;
  product_name: string | null;
  product_code: string | null;
};

export function createProductsBackend() {
  const state = {
    role: 'admin' as Role,
    columns: new Set(LEGACY_COLUMNS),
    rows: [] as ProductRow[],
    storagePolicies: true,
    objects: new Set<string>(),
    /** Errores programados para la próxima operación de BD de ese tipo. */
    nextError: {} as Partial<Record<'select' | 'insert' | 'update', DbError | 'network'>>,
    nextUploadError: null as null | { statusCode: string; message: string },
    /** F1.2 */
    deleteRpcAvailable: true,
    skuGeneratorSafe: true,
    orderProductIds: new Set<string>(),
    /** F2: qué propuesta tiene el servidor y las ventas simuladas (pedidos + líneas). */
    deleteRpcVersion: 'F2' as 'F2' | 'F1.2',
    orders: [] as Array<{ id: string; total: number; status: string }>,
    orderLines: [] as OrderLine[],
    nextRpcError: null as null | DbError | 'network' | 'throw',
    nextRemoveError: null as null | 'error' | 'throw' | 'silent',
    log: [] as Array<{ op: string; payload?: unknown; filters?: unknown }>,
    seq: 0,
  };

  const visible = (row: ProductRow) => state.role === 'admin' || row.active !== false;

  const unknownColumns = (cols: string[]) => cols.filter((c) => !state.columns.has(c));

  function takeError(op: 'select' | 'insert' | 'update') {
    const e = state.nextError[op];
    delete state.nextError[op];
    // supabase-js no lanza: devuelve el fallo de fetch como error.
    if (e === 'network') return { code: '', message: 'TypeError: Failed to fetch' };
    return e ?? null;
  }

  function project(row: ProductRow, cols: string) {
    if (cols.trim() === '*') return { ...row };
    const out: Record<string, unknown> = {};
    cols.split(',').map((c) => c.trim()).forEach((c) => (out[c] = (row as Record<string, unknown>)[c]));
    return out;
  }

/** Filtro .in(col, valores) de PostgREST. */
  class InFilter { constructor(readonly values: unknown[]) {} }
  const matches = (cell: unknown, v: unknown) => (v instanceof InFilter ? v.values.includes(cell) : cell === v);

  function from(table: string) {
    if (table !== 'products') throw new Error(`tabla no simulada: ${table}`);
    let op: 'select' | 'insert' | 'update' = 'select';
    let selectCols = '*';
    let returning = false;
    let payload: Record<string, unknown> | null = null;
    const filters: Array<[string, unknown]> = [];
    let limit: number | null = null;

    const run = async (mode: 'many' | 'single' | 'maybe') => {
      try {
        const injected = takeError(op);
        if (injected) return { data: null, error: injected };
      } catch (e) {
        throw e;
      }
      const cols = selectCols === '*' ? [] : selectCols.split(',').map((c) => c.trim());
      const badSelect = unknownColumns(cols);
      if ((op === 'select' || returning) && badSelect.length) {
        return { data: null, error: { code: '42703', message: `column products.${badSelect[0]} does not exist` } };
      }

      let result: ProductRow[] = [];
      if (op === 'select') {
        result = state.rows.filter(visible).filter((r) => filters.every(([k, v]) => matches((r as Record<string, unknown>)[k], v)));
        if (limit !== null) result = result.slice(0, limit);
      } else {
        const bad = unknownColumns(Object.keys(payload ?? {}));
        if (bad.length) return { data: null, error: { code: 'PGRST204', message: `Could not find the '${bad[0]}' column` } };
        if (state.role === 'anon') return { data: null, error: { code: '42501', message: 'permission denied for table products' } };
        if (op === 'insert') {
          if (state.role !== 'admin') {
            return { data: null, error: { code: '42501', message: 'new row violates row-level security policy for table "products"' } };
          }
          state.seq += 1;
          const row = {
            id: `00000000-0000-4000-8000-${String(state.seq).padStart(12, '0')}`,
            created_at: new Date().toISOString(),
            sixe: null, size: null, length: null, image: null, material: null, materials: null,
            ...payload,
            product_code: `PROD${String(state.rows.length + 1).padStart(3, '0')}`,
          } as ProductRow;
          state.rows.push(row);
          result = [row];
        } else {
          // UPDATE: RLS hace invisibles las filas para quien no es admin → 0 filas, sin error.
          const targets = state.role === 'admin'
            ? state.rows.filter((r) => filters.every(([k, v]) => matches((r as Record<string, unknown>)[k], v)))
            : [];
          targets.forEach((r) => Object.assign(r, payload));
          result = targets;
        }
        state.log.push({ op, payload, filters: [...filters] });
        if (!returning) return { data: null, error: null };
      }

      const data = result.map((r) => project(r, selectCols));
      if (mode === 'many') return { data, error: null };
      if (mode === 'single' && data.length !== 1) {
        return { data: null, error: { code: 'PGRST116', message: 'JSON object requested, multiple (or no) rows returned' } };
      }
      return { data: data[0] ?? null, error: null };
    };

    const builder = {
      select(cols = '*') {
        selectCols = cols;
        if (op !== 'select') returning = true;
        return builder;
      },
      insert(p: Record<string, unknown> | Record<string, unknown>[]) {
        op = 'insert';
        payload = Array.isArray(p) ? p[0] : p;
        return builder;
      },
      update(p: Record<string, unknown>) {
        op = 'update';
        payload = p;
        return builder;
      },
      delete() {
        throw new Error('El frontend no debe usar DELETE en products (D-4).');
      },
      in(col: string, values: unknown[]) {
        filters.push([col, new InFilter(values)]);
        return builder;
      },
      eq(col: string, value: unknown) {
        filters.push([col, value]);
        return builder;
      },
      order() {
        return builder;
      },
      limit(n: number) {
        limit = n;
        return builder;
      },
      single: () => run('single'),
      maybeSingle: () => run('maybe'),
      then(resolve: (v: unknown) => unknown, reject?: (e: unknown) => unknown) {
        return run('many').then(resolve, reject);
      },
    };
    return builder;
  }

  const canWriteStorage = () => state.role === 'admin' && state.storagePolicies;

  const urlsOf = (row: ProductRow) => {
    const urls = new Set<string>();
    if (row.image) urls.add(row.image);
    if (Array.isArray(row.materials)) {
      for (const m of row.materials as Array<{ images?: unknown }>) {
        if (m && Array.isArray(m.images)) m.images.forEach((u) => typeof u === 'string' && u && urls.add(u));
      }
    }
    return [...urls];
  };

  async function rpc(fn: string, args: { p_product_id?: string; p_confirmation?: string } = {}) {
    state.log.push({ op: 'rpc:' + fn, payload: args });
    if (fn !== 'admin_delete_product' || !state.deleteRpcAvailable) {
      return { data: null, error: { code: 'PGRST202', message: `Could not find the function public.${fn}` } };
    }
    const injected = state.nextRpcError;
    state.nextRpcError = null;
    if (injected === 'throw') throw new TypeError('Failed to fetch');
    if (injected === 'network') return { data: null, error: { code: '', message: 'TypeError: Failed to fetch' } };
    if (injected) return { data: null, error: injected };
    if (state.role === 'anon') return { data: null, error: { code: '42501', message: 'permission denied for function admin_delete_product' } };
    if (state.role !== 'admin') return { data: null, error: { code: '42501', message: 'NOT_ADMIN: solo un administrador puede eliminar productos' } };
    if (args.p_confirmation !== 'ELIMINAR') return { data: null, error: { code: '22023', message: 'CONFIRMATION_REQUIRED: falta la confirmación ELIMINAR' } };
    if (!state.skuGeneratorSafe) return { data: null, error: { code: '55000', message: 'SKU_GENERATOR_UNSAFE: el generador de SKU no usa la secuencia' } };
    const idx = state.rows.findIndex((r) => r.id === args.p_product_id);
    if (idx < 0) return { data: null, error: { code: 'P0002', message: 'PRODUCT_NOT_FOUND: el producto no existe' } };
    const linked = state.orderLines.filter((l) => l.product_id === args.p_product_id);
    if (state.deleteRpcVersion === 'F1.2' && (state.orderProductIds.has(args.p_product_id!) || linked.length > 0)) {
      return { data: null, error: { code: '23503', message: 'PRODUCT_HAS_ORDERS: el producto aparece en 1 línea(s) de pedido' } };
    }
    if (state.deleteRpcVersion === 'F2' && state.orderProductIds.has(args.p_product_id!)) {
      // Otra tabla (no simulada) depende del producto: la transacción se deshace entera.
      return { data: null, error: { code: '23503', message: 'PRODUCT_REFERENCED: otra tabla depende de este producto' } };
    }
    const [row] = state.rows.splice(idx, 1);
    for (const l of linked) {
      l.product_name = l.product_name ?? row.name ?? null;
      l.product_code = l.product_code ?? row.product_code ?? null;
      l.product_id = null;
    }
    const remaining = new Set(state.rows.flatMap(urlsOf));
    const candidates = urlsOf(row).filter((u) => !u.startsWith('blob:') && !u.startsWith('data:') && u.includes('/storage/v1/object/public/products/'));
    return {
      data: {
        id: row.id,
        product_code: row.product_code,
        name: row.name,
        ...(state.deleteRpcVersion === 'F2' ? { preserved_order_lines: linked.length } : {}),
        exclusive_image_urls: candidates.filter((u) => !remaining.has(u)),
        shared_image_urls: candidates.filter((u) => remaining.has(u)),
      },
      error: null,
    };
  }

  const storage = {
    from(bucket: string) {
      if (bucket !== 'products') throw new Error(`bucket no simulado: ${bucket}`);
      return {
        upload: async (path: string, _file: Blob, _opts?: unknown) => {
          state.log.push({ op: 'upload', payload: path });
          if (state.nextUploadError) {
            const e = state.nextUploadError;
            state.nextUploadError = null;
            return { data: null, error: e };
          }
          if (!canWriteStorage()) {
            return { data: null, error: { statusCode: '403', message: 'new row violates row-level security policy' } };
          }
          if (state.objects.has(path)) return { data: null, error: { statusCode: '409', message: 'The resource already exists' } };
          state.objects.add(path);
          return { data: { path }, error: null };
        },
        remove: async (paths: string[]) => {
          state.log.push({ op: 'remove', payload: paths });
          const injected = state.nextRemoveError;
          state.nextRemoveError = null;
          if (injected === 'throw') throw new TypeError('Failed to fetch');
          if (injected === 'error') return { data: null, error: { statusCode: '500', message: 'Internal error' } };
          if (injected === 'silent') return { data: [], error: null };
          // Sin permiso, Storage no borra nada y devuelve lista vacía.
          if (!canWriteStorage()) return { data: [], error: null };
          const removed = paths.filter((p) => state.objects.delete(p));
          return { data: removed.map((name) => ({ name })), error: null };
        },
        getPublicUrl: (path: string) => ({ data: { publicUrl: STORAGE_BASE + path } }),
      };
    },
  };

  return { client: { from, storage, rpc }, state };
}

/** Fila de ejemplo con el esquema real. */
export function sampleRow(overrides: Partial<ProductRow> = {}): ProductRow {
  return {
    id: 'p-1',
    name: 'Anillo Solitario',
    price: 120,
    image: STORAGE_BASE + 'old-1.jpg',
    category: 'rings',
    material: 'gold',
    sixe: null,
    length: null,
    stock: 10,
    created_at: '2026-01-01T00:00:00',
    product_code: 'PROD001',
    active: true,
    targetGender: 'ella',
    description: 'Descripción',
    size: '3, 2, 1',
    materials: [{ type: 'gold', images: [STORAGE_BASE + 'old-1.jpg'] }],
    ...overrides,
  };
}

/** Archivos de imagen con firma real (bytes mágicos). */
export const PNG_BYTES = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0];
export const JPEG_BYTES = [0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0];

export function imageFile(name: string, type: string, bytes = PNG_BYTES, size?: number): File {
  const content = new Uint8Array(size ?? bytes.length);
  content.set(bytes.slice(0, content.length));
  return new File([content], name, { type });
}
