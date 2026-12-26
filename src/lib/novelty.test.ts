import { describe, expect, it } from 'vitest';

import {
  DAY_MS,
  isNewProduct,
  latestProduct,
  newProducts,
  NOVELTY_DAYS,
  noveltyStart,
  parseDbTimestamp,
  shuffle,
} from './novelty';
import { normalizeProduct, type ProductRow } from './products';
import type { Product } from '../app/types';

const product = (over: Partial<Product> = {}): Product => ({
  id: over.id ?? 'p',
  name: 'Pieza',
  description: '',
  price: 100,
  image: 'https://ejemplo.test/a.jpg',
  category: 'rings',
  materials: [{ type: 'gold', images: [] }],
  stock: 1,
  active: true,
  targetGender: 'ella',
  sku: 'PROD001',
  ...over,
});

const T = Date.parse('2026-12-25T12:00:00Z');

describe('parseDbTimestamp', () => {
  it('interpreta created_at (timestamp sin zona) como UTC, con 6 decimales', () => {
    expect(parseDbTimestamp('2026-09-18T04:17:04.613305')).toBe(Date.parse('2026-09-18T04:17:04.613Z'));
    expect(parseDbTimestamp('2026-09-18 04:17:04')).toBe(Date.parse('2026-09-18T04:17:04Z'));
  });
  it('respeta la zona de un timestamptz', () => {
    expect(parseDbTimestamp('2026-12-20T10:00:00+00:00')).toBe(Date.parse('2026-12-20T10:00:00Z'));
    expect(parseDbTimestamp('2026-12-20T05:00:00-05:00')).toBe(Date.parse('2026-12-20T10:00:00Z'));
  });
  it('valores vacíos o no válidos → null', () => {
    for (const v of [null, undefined, '', 'ayer', '20-12-2026']) expect(parseDbTimestamp(v)).toBeNull();
  });
});

describe(`Periodo de novedad (${NOVELTY_DAYS} días)`, () => {
  const created = '2026-11-10T12:00:00';
  const start = Date.parse('2026-11-10T12:00:00Z');

  it('es nuevo desde su creación hasta justo antes de los 45 días; vence exactamente a los 45 días', () => {
    const p = product({ createdAt: created });
    expect(isNewProduct(p, start)).toBe(true);
    expect(isNewProduct(p, start + 44 * DAY_MS)).toBe(true);
    expect(isNewProduct(p, start + 45 * DAY_MS - 1)).toBe(true);
    expect(isNewProduct(p, start + 45 * DAY_MS)).toBe(false);
    expect(isNewProduct(p, start + 90 * DAY_MS)).toBe(false);
  });

  it('una modificación guardada (novelty_started_at) reinicia el periodo aunque created_at sea antiguo', () => {
    const old = product({ createdAt: '2026-05-16T07:23:04.89773' });
    expect(isNewProduct(old, T)).toBe(false);
    const edited = { ...old, noveltyStartedAt: '2026-12-20T09:00:00+00:00' };
    expect(noveltyStart(edited)).toBe(Date.parse('2026-12-20T09:00:00Z'));
    expect(isNewProduct(edited, T)).toBe(true);
    // Y vuelve a vencer 45 días después de esa modificación.
    expect(isNewProduct(edited, Date.parse('2026-12-20T09:00:00Z') + 45 * DAY_MS)).toBe(false);
  });

  it('sin fechas nunca es nuevo; una fecha ligeramente futura (reloj atrasado) sí', () => {
    expect(isNewProduct(product({ createdAt: null }), T)).toBe(false);
    expect(isNewProduct(product({ createdAt: '2026-12-25T12:05:00' }), T)).toBe(true);
  });
});

describe('Banner y sección de novedades', () => {
  const rows = [
    product({ id: 'a', sku: 'PROD001', createdAt: '2026-12-01T00:00:00' }),
    product({ id: 'b', sku: 'PROD002', createdAt: '2026-12-10T00:00:00' }),
    product({ id: 'c', sku: 'PROD003', createdAt: '2026-12-20T00:00:00', active: false }), // inactivo
    product({ id: 'd', sku: 'PROD004', createdAt: '2026-12-22T00:00:00', image: undefined }), // sin foto
    product({ id: 'e', sku: 'PROD005', createdAt: '2026-06-01T00:00:00', noveltyStartedAt: '2026-12-15T00:00:00Z' }),
    product({ id: 'f', sku: 'PROD006', createdAt: '2026-06-01T00:00:00' }), // vencido
  ];

  it('el banner usa el producto activo con foto creado o modificado más recientemente', () => {
    expect(latestProduct(rows)?.id).toBe('e');
  });

  it('con fechas iguales gana el último SKU asignado', () => {
    const same = '2026-05-16T07:31:10.198234';
    expect(latestProduct([product({ id: 'x', sku: 'PROD009', createdAt: same }), product({ id: 'y', sku: 'PROD012', createdAt: same })])?.id).toBe('y');
  });

  it('la sección muestra todos los activos vigentes, del más reciente al más antiguo', () => {
    expect(newProducts(rows, T).map((p) => p.id)).toEqual(['d', 'e', 'b', 'a']);
  });

  it('sin productos con fecha, no hay producto para el banner', () => {
    expect(latestProduct([product({ createdAt: null })])).toBeNull();
    expect(latestProduct([])).toBeNull();
  });
});

describe('Mezcla del catálogo principal', () => {
  it('es una permutación: no pierde, no duplica y no modifica la lista original', () => {
    const items = Array.from({ length: 30 }, (_, i) => i);
    const copy = [...items];
    const mixed = shuffle(items);
    expect(items).toEqual(copy);
    expect([...mixed].sort((x, y) => x - y)).toEqual(items);
  });

  it('con una fuente aleatoria fija el orden es reproducible y distinto del original', () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const out = shuffle(['n1', 'v1', 'v2', 'n2', 'v3', 'v4'], rnd);
    expect(out).not.toEqual(['n1', 'v1', 'v2', 'n2', 'v3', 'v4']);
    expect(out).toHaveLength(6);
  });

  it('cada posición recibe elementos distintos a lo largo de muchas mezclas (sin sesgo evidente)', () => {
    const seen = new Set<string>();
    for (let i = 0; i < 200; i++) seen.add(shuffle(['a', 'b', 'c', 'd'])[0]);
    expect(seen).toEqual(new Set(['a', 'b', 'c', 'd']));
  });
});

/**
 * Fila de public.products tal como la devuelve Supabase (esquema previo a F1, G1 y N1).
 * Datos ficticios: no se lee ninguna copia de seguridad, para que la prueba funcione en un clon limpio.
 */
const dbRow = (sku: string, createdAt: string, over: Partial<ProductRow> = {}): ProductRow => ({
  id: `id-${sku}`,
  name: `Pieza ${sku}`,
  price: 100,
  image: `https://ejemplo.test/${sku}.jpg`,
  category: 'rings',
  material: 'gold',
  sixe: null,
  length: null,
  stock: 1,
  created_at: createdAt,
  product_code: sku,
  active: true,
  targetGender: 'ella',
  description: '',
  size: null,
  materials: null, // productos antiguos: el material se deriva de `material` + `image`
  ...over,
});

describe('Catálogo de 13 filas de la BD (mismos SKU, fechas y orden que la instantánea S0)', () => {
  const SEED = '2026-05-16T07:31:10.198234'; // 9 productos insertados a la vez: misma fecha
  const STORAGE_IMAGE = 'https://proyecto-ejemplo.supabase.co/storage/v1/object/public/products/prod013.webp';
  const materials = [{ type: 'gold', images: ['https://ejemplo.test/material.jpg'] }];
  const real = [
    dbRow('PROD001', '2026-05-16T07:23:04.89773', { materials }),
    dbRow('PROD002', '2026-05-16T07:24:00.820913', { materials }),
    dbRow('PROD003', '2026-05-16T07:27:58.855034', { materials }),
    ...['PROD011', 'PROD007', 'PROD005', 'PROD009', 'PROD008', 'PROD004', 'PROD006', 'PROD012', 'PROD010'].map((sku) => dbRow(sku, SEED)),
    dbRow('PROD013', '2026-09-18T04:17:04.613305', { image: STORAGE_IMAGE, materials }),
  ].map(normalizeProduct);

  it('hoy (25-12-2026) ninguno está dentro de sus 45 días: todos se crearon entre mayo y septiembre', () => {
    expect(real).toHaveLength(13);
    expect(newProducts(real, T)).toEqual([]);
  });

  it('el banner muestra PROD013, el creado más recientemente (18-09-2026)', () => {
    const latest = latestProduct(real);
    expect(latest?.sku).toBe('PROD013');
    expect(latest?.image).toMatch(/supabase\.co\/storage/);
    expect(latest?.image).toBe(STORAGE_IMAGE);
  });

  it('PROD013 fue nuevo hasta el 02-11-2026 (45 días después de su alta)', () => {
    const p13 = real.find((p) => p.sku === 'PROD013')!;
    expect(isNewProduct(p13, Date.parse('2026-11-02T04:17:04Z'))).toBe(true);
    expect(isNewProduct(p13, Date.parse('2026-11-02T04:17:05Z'))).toBe(false);
  });
});
