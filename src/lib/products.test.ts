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
  rowToFormValues,
  validateProductForm,
  validateSizeValue,
  writableColumns,
  LEGACY_SCHEMA,
  type ProductFormValues,
} from './products';
import { sampleRow, STORAGE_BASE } from '../test/fakeProductsBackend';

const ARRAYS = { hasOptionArrays: true };
const validValues = (): ProductFormValues => ({
  ...emptyFormValues(),
  name: 'Collar Luna',
  description: 'Plata 925',
  price: '89.90',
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
    expect(Object.keys(errors).sort()).toEqual(['description', 'materials', 'name', 'price', 'stock'].sort());
  });

  it('precio en PEN > 0 con máximo 2 decimales; stock entero >= 0', () => {
    expect(validateProductForm({ ...validValues(), price: '10.999' }).price).toMatch(/2 decimales/);
    expect(validateProductForm({ ...validValues(), price: '0' }).price).toMatch(/mayor que 0/);
    expect(validateProductForm({ ...validValues(), price: '-5' }).price).toBeDefined();
    expect(validateProductForm({ ...validValues(), stock: '-1' }).stock).toBeDefined();
    expect(validateProductForm({ ...validValues(), stock: '1.5' }).stock).toBeDefined();
    expect(validateProductForm({ ...validValues(), price: '10,5' }).price).toBeUndefined();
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
    expect(p).toMatchObject({ price: 89.9, stock: 5, length: '40, 45', size: null, image: STORAGE_BASE + 'a.png', material: 'gold' });
  });

  it('INSERT con columnas de listas (propuesta SQL aplicada) escribe ambas formas', () => {
    const p = buildInsertPayload({ ...validValues(), sizes: ['7', '8'] }, mats, ARRAYS);
    expect(p).toMatchObject({ sizes: ['7', '8'], size: '7, 8', lengths: [40, 45], length: '40, 45' });
  });

  it('UPDATE solo incluye lo que cambió (precio y stock)', () => {
    const row = sampleRow();
    const values = { ...rowToFormValues(row), price: '150', stock: '3' };
    const materials = [{ type: 'gold', images: [STORAGE_BASE + 'old-1.jpg'] }];
    expect(buildUpdatePayload(row, values, materials, LEGACY_SCHEMA)).toEqual({ price: 150, stock: 3 });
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
