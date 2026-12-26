import { describe, it, expect } from 'vitest';
import {
  buildInsertPayload,
  buildUpdatePayload,
  emptyFormValues,
  formatPEN,
  normalizeProduct,
  parseLength,
  parseOptionList,
  readOptions,
  rowBaseUsd,
  rowToFormValues,
  validateProductForm,
  validateSizeValue,
  writableColumns,
  LEGACY_SCHEMA,
  type ProductFormValues,
} from './products';
import { sampleRow, STORAGE_BASE } from '../test/fakeProductsBackend';
import { penToBaseUsd, referencePen } from './pricing';
import type { ProductRow } from './products';

const ARRAYS = { ...LEGACY_SCHEMA, hasOptionArrays: true };
const validValues = (): ProductFormValues => ({
  ...emptyFormValues(),
  name: 'Collar Luna',
  description: 'Plata 925',
  priceUsd: '25.7077', // = S/ 89.90 de referencia (25.7077 × 3.497 = 89.8998…)
  stock: '5',
  category: 'necklaces',
  targetGender: 'ella',
  lengths: [40, 45],
});
const mats = [{ type: 'gold', images: [STORAGE_BASE + 'a.png'] }];

describe('Tallas y largos (unidad, sin Supabase)', () => {
  it('interpreta varias tallas guardadas en `size` con la convención existente ", "', () => {
    expect(parseOptionList('3, 2, 1')).toEqual(['3', '2', '1']);
    expect(parseOptionList('5')).toEqual(['5']);
    expect(parseOptionList('6,5')).toEqual(['6,5']); // coma decimal: una sola talla
    expect(parseOptionList(null)).toEqual([]);
  });

  it('interpreta largos en cm y separa los no interpretables sin perderlos', () => {
    expect(parseLength('45')).toBe(45);
    expect(parseLength('45,5')).toBe(45.5);
    expect(parseLength('45 cm')).toBe(45);
    expect(parseLength('largo')).toBeNull();
    expect(readOptions(sampleRow({ length: '45, raro' }))).toMatchObject({ lengths: [45], invalidLengths: ['raro'] });
  });

  it('prefiere las columnas sizes/lengths si existen (tras la propuesta SQL)', () => {
    const row = sampleRow({ size: '3, 2, 1', sizes: ['7', '8'], lengths: ['50'] });
    expect(readOptions(row)).toMatchObject({ sizes: ['7', '8'], lengths: [50] });
  });

  it('normalizeProduct expone sizes/lengths para el catálogo y el detalle', () => {
    const p = normalizeProduct(sampleRow({ size: '3, 2, 1', length: '45', price: '120.50' }));
    expect(p.sizes).toEqual(['3', '2', '1']);
    expect(p.lengths).toEqual([45]);
    expect(p.price).toBe(120.5);
    expect(p.sku).toBe('PROD001');
    expect(normalizeProduct(sampleRow({ size: null })).sizes).toBeUndefined();
  });

  it('productos sin `materials` usan material + image (como antes)', () => {
    const p = normalizeProduct(sampleRow({ materials: null, material: 'silver', image: 'https://x/y.jpg' }));
    expect(p.materials).toEqual([{ type: 'silver', images: ['https://x/y.jpg'] }]);
  });

  it('no acepta una talla que contenga el separador', () => {
    expect(validateSizeValue('6, 5')).toMatch(/por separado/);
    expect(validateSizeValue('6,5')).toBeNull();
    expect(validateSizeValue('  ')).toMatch(/Escribe/);
  });
});

describe('Validación del formulario', () => {
  it('rechaza datos incompletos', () => {
    const errors = validateProductForm({ ...emptyFormValues(), materials: [] });
    expect(Object.keys(errors).sort()).toEqual(['description', 'materials', 'name', 'priceUsd', 'stock'].sort());
  });

  it('precio base en US$ > 0 con máximo 4 decimales; stock entero >= 0', () => {
    expect(validateProductForm({ ...validValues(), priceUsd: '10.99999' }).priceUsd).toMatch(/4 decimales/);
    expect(validateProductForm({ ...validValues(), priceUsd: '0' }).priceUsd).toMatch(/mayor que 0/);
    expect(validateProductForm({ ...validValues(), priceUsd: '-5' }).priceUsd).toBeDefined();
    expect(validateProductForm({ ...validValues(), stock: '-1' }).stock).toBeDefined();
    expect(validateProductForm({ ...validValues(), stock: '1.5' }).stock).toBeDefined();
    expect(validateProductForm({ ...validValues(), priceUsd: '10,5' }).priceUsd).toBeUndefined();
    expect(validateProductForm({ ...validValues(), priceUsd: '10.9999' }).priceUsd).toBeUndefined();
    expect(validateProductForm(validValues())).toEqual({});
  });

  it('rechaza categoría o destinatario desconocidos', () => {
    const e = validateProductForm({ ...validValues(), category: 'zapatos', targetGender: '' });
    expect(e.category).toBeDefined();
    expect(e.targetGender).toBeDefined();
  });
});

describe('Payloads: solo columnas existentes', () => {
  it('INSERT con el esquema actual: nunca id, product_code, sixe, sizes ni lengths', () => {
    const p = buildInsertPayload(validValues(), mats, LEGACY_SCHEMA);
    expect(Object.keys(p).every((k) => writableColumns(LEGACY_SCHEMA).includes(k))).toBe(true);
    expect(p).not.toHaveProperty('product_code');
    expect(p).not.toHaveProperty('sizes');
    expect(p).not.toHaveProperty('lengths');
    expect(p).not.toHaveProperty('price_usd'); // sin G1 la columna no existe
    expect(p).toMatchObject({ price: 89.9, stock: 5, length: '40, 45', size: null, image: STORAGE_BASE + 'a.png', material: 'gold' });
  });

  it('INSERT con columnas de listas (propuesta SQL aplicada) escribe ambas formas', () => {
    const p = buildInsertPayload({ ...validValues(), sizes: ['7', '8'] }, mats, ARRAYS);
    expect(p).toMatchObject({ sizes: ['7', '8'], size: '7, 8', lengths: [40, 45], length: '40, 45' });
  });

  it('UPDATE solo incluye lo que cambió (precio y stock)', () => {
    const row = sampleRow();
    const values = { ...rowToFormValues(row), priceUsd: '150', stock: '3' };
    const materials = [{ type: 'gold', images: [STORAGE_BASE + 'old-1.jpg'] }];
    // Sin G1: US$ 150 se guarda como S/ 524.55 de referencia (150 × 3.497).
    expect(buildUpdatePayload(row, values, materials, LEGACY_SCHEMA)).toEqual({ price: 524.55, stock: 3 });
  });

  it('UPDATE conserva tallas, largos no interpretables y materials nulo si no se tocan', () => {
    const row = sampleRow({ size: '3, 2, 1', length: 'raro', materials: null, material: 'gold', image: 'https://ext/x.jpg' });
    const values = { ...rowToFormValues(row), name: 'Nuevo nombre' };
    const materials = values.materials.map((m) => ({ type: m.type, images: m.images.map((i) => (i as { url: string }).url) }));
    expect(buildUpdatePayload(row, values, materials, LEGACY_SCHEMA)).toEqual({ name: 'Nuevo nombre' });
  });

  it('UPDATE de tallas: añade una sin perder las existentes', () => {
    const row = sampleRow({ size: '3, 2, 1' });
    const values = { ...rowToFormValues(row) };
    values.sizes = [...values.sizes, '4'];
    const materials = [{ type: 'gold', images: [STORAGE_BASE + 'old-1.jpg'] }];
    expect(buildUpdatePayload(row, values, materials, LEGACY_SCHEMA)).toEqual({ size: '3, 2, 1, 4' });
  });

  it('formatea importes en PEN con S/', () => {
    expect(formatPEN(1234.5)).toMatch(/S\/\s?1,234\.50/);
  });
});

// ── H7 · Formulario con precio base en US$ ─────────────────────────────────────
const G1 = { ...LEGACY_SCHEMA, hasPriceUsd: true };
const REAL: Array<[sku: string, pen: number]> = [
  ['PROD001', 2499], ['PROD002', 3299], ['PROD003', 1899], ['PROD004', 1599], ['PROD005', 4999], ['PROD006', 2799],
  ['PROD007', 899], ['PROD008', 599], ['PROD009', 2199], ['PROD010', 1899], ['PROD011', 1699], ['PROD012', 1299], ['PROD013', 2500],
];
const matsOf = (row: ProductRow) => rowToFormValues(row).materials.map((m) => ({ type: m.type, images: m.images.map((i) => (i as { url: string }).url) }));
/** Aplica un UPDATE simulado como lo haría la BD con el trigger de G1 (USD manda; sin G1, solo `price`). */
function applyUpdate(row: ProductRow, payload: Record<string, unknown>, withG1: boolean): ProductRow {
  const next = { ...row, ...payload } as ProductRow;
  if (withG1 && 'price_usd' in payload) next.price = referencePen(Number(payload.price_usd));
  if (withG1 && !('price_usd' in payload) && 'price' in payload) next.price_usd = penToBaseUsd(Number(payload.price));
  return next;
}

describe('H7 · Precio base en US$ en el formulario', () => {
  it.each(REAL)('%s (S/ %d): el formulario muestra la base US$ derivada y, sin cambios, no escribe precio', (sku, pen) => {
    for (const [schema, row] of [
      [LEGACY_SCHEMA, sampleRow({ product_code: sku, price: pen })],
      [G1, sampleRow({ product_code: sku, price: pen, price_usd: penToBaseUsd(pen) })],
    ] as const) {
      const values = rowToFormValues(row);
      expect(values.priceUsd).toBe(String(penToBaseUsd(pen)));
      expect(referencePen(Number(values.priceUsd))).toBe(pen); // conserva exactamente el precio original
      expect(buildUpdatePayload(row, values, matsOf(row), schema)).toEqual({});
    }
  });

  it.each(REAL)('%s: editar nombre, descripción, stock e imágenes no toca price ni price_usd', (sku, pen) => {
    for (const schema of [LEGACY_SCHEMA, G1]) {
      const row = sampleRow({ product_code: sku, price: pen, price_usd: schema.hasPriceUsd ? penToBaseUsd(pen) : undefined });
      const values = { ...rowToFormValues(row), name: 'Otro nombre', description: 'Otra descripción', stock: '99' };
      const payload = buildUpdatePayload(row, values, [{ type: 'gold', images: [STORAGE_BASE + 'nueva.jpg'] }], schema);
      expect(payload).toMatchObject({ name: 'Otro nombre', description: 'Otra descripción', stock: 99, materials: expect.any(Array) });
      expect(payload).not.toHaveProperty('price');
      expect(payload).not.toHaveProperty('price_usd');
    }
  });

  it('escribir el mismo US$ con otro formato (714.61250, 714,6125) no se considera un cambio', () => {
    const row = sampleRow({ price: 2499, price_usd: 714.6125 });
    for (const text of ['714.61250', '714,6125', ' 714.6125 ']) {
      expect(buildUpdatePayload(row, { ...rowToFormValues(row), priceUsd: text }, matsOf(row), G1)).toEqual({});
    }
  });

  it('con G1: INSERT y UPDATE escriben price_usd (fuente de verdad) y price = US$ × 3.497', () => {
    const ins = buildInsertPayload({ ...validValues(), priceUsd: '500' }, mats, G1);
    expect(ins).toMatchObject({ price_usd: 500, price: 1748.5 });
    const row = sampleRow({ price: 2499, price_usd: 714.6125 });
    expect(buildUpdatePayload(row, { ...rowToFormValues(row), priceUsd: '800.1234' }, matsOf(row), G1)).toEqual({ price_usd: 800.1234, price: 2798.03 });
  });

  it('sin G1: solo se escribe price (S/ de referencia); nunca price_usd', () => {
    const ins = buildInsertPayload({ ...validValues(), priceUsd: '500' }, mats, LEGACY_SCHEMA);
    expect(ins).toMatchObject({ price: 1748.5 });
    expect(ins).not.toHaveProperty('price_usd');
  });

  it('100 ediciones encadenadas y vuelta al valor original: sin acumulación (con y sin G1)', () => {
    for (const withG1 of [false, true]) {
      const schema = withG1 ? G1 : LEGACY_SCHEMA;
      const original = sampleRow({ price: 1699, price_usd: withG1 ? penToBaseUsd(1699) : undefined });
      let row = original;
      for (let i = 1; i <= 100; i++) {
        const text = (100 + i * 7.3219).toFixed(4);
        row = applyUpdate(row, buildUpdatePayload(row, { ...rowToFormValues(row), priceUsd: text }, matsOf(row), schema), withG1);
        if (withG1) expect(Number(row.price_usd)).toBe(Number(text)); // con G1 se guarda exactamente lo escrito
      }
      row = applyUpdate(row, buildUpdatePayload(row, { ...rowToFormValues(row), priceUsd: String(penToBaseUsd(1699)) }, matsOf(row), schema), withG1);
      expect(Number(row.price)).toBe(1699);
      expect(rowBaseUsd(row)).toBe(penToBaseUsd(1699));
    }
  });

  it('sin G1, un US$ que no es exactamente representable se guarda como el equivalente más cercano (documentado)', () => {
    const row = sampleRow({ price: 2499 });
    const payload = buildUpdatePayload(row, { ...rowToFormValues(row), priceUsd: '500.0001' }, matsOf(row), LEGACY_SCHEMA);
    expect(payload).toEqual({ price: 1748.5 });
    expect(rowBaseUsd(applyUpdate(row, payload, false))).toBe(500); // diferencia ≤ US$ 0.0015
  });

  it('rowBaseUsd: prefiere price_usd; si falta, lo deriva; sin precio devuelve null', () => {
    expect(rowBaseUsd({ price: 2499, price_usd: '714.6125' })).toBe(714.6125);
    expect(rowBaseUsd({ price: 2499, price_usd: null })).toBe(714.6125);
    expect(rowBaseUsd({ price: '89.90' })).toBe(25.7077); // 89.90 ÷ 3.497 = 25.70774…
    expect(rowBaseUsd({ price: null })).toBeNull();
    expect(rowBaseUsd({ price: 0 })).toBeNull();
    expect(rowToFormValues(sampleRow({ price: null })).priceUsd).toBe('');
  });
});

describe('Productos nuevos · reinicio del periodo al guardar (propuesta N1)', () => {
  const N1 = { ...LEGACY_SCHEMA, hasNoveltyStart: true };
  const row = sampleRow({ novelty_started_at: '2026-05-16T07:23:04+00:00' });
  const mats = matsOf(row);

  it('con N1: guardar una modificación envía novelty_started_at (el trigger lo sustituye por la hora del servidor)', () => {
    for (const change of [{ name: 'Otro' }, { stock: '7' }, { description: 'Nueva' }, { priceUsd: '40' }]) {
      const payload = buildUpdatePayload(row, { ...rowToFormValues(row), ...change }, mats, N1);
      expect(payload).toHaveProperty('novelty_started_at');
      expect(Number.isNaN(Date.parse(payload.novelty_started_at as string))).toBe(false);
    }
  });

  it('con N1: sin cambios no se envía nada; activar o desactivar no reinicia el periodo', () => {
    expect(buildUpdatePayload(row, rowToFormValues(row), mats, N1)).toEqual({});
    expect(buildUpdatePayload(row, { ...rowToFormValues(row), active: false }, mats, N1)).toEqual({ active: false });
  });

  it('cambiar las imágenes también reinicia el periodo', () => {
    const payload = buildUpdatePayload(row, rowToFormValues(row), [{ type: 'gold', images: [STORAGE_BASE + 'nueva.jpg'] }], N1);
    expect(payload).toHaveProperty('novelty_started_at');
  });

  it('sin N1 (esquema actual) nunca se envía la columna, que no existe', () => {
    const payload = buildUpdatePayload(row, { ...rowToFormValues(row), name: 'Otro' }, mats, LEGACY_SCHEMA);
    expect(payload).toEqual({ name: 'Otro' });
  });

  it('crear un producto nunca envía la fecha: la fija la base de datos', () => {
    expect(buildInsertPayload(validValues(), [{ type: 'gold', images: [] }], N1)).not.toHaveProperty('novelty_started_at');
  });

  it('normalizeProduct expone created_at y novelty_started_at', () => {
    expect(normalizeProduct(row)).toMatchObject({ createdAt: '2026-01-01T00:00:00', noveltyStartedAt: '2026-05-16T07:23:04+00:00' });
  });
});
