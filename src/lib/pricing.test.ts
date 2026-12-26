import { describe, it, expect } from 'vitest';
import {
  baseUsd, computeTotals, divRoundHalfUp, formatUsdInput, parseUsdInput, penToBaseUsd, RATE_MAX, RATE_MIN, REFERENCE_QUOTE,
  referencePen, round2, salePen, shippingFor, USD_BASE_MAX, USD_BASE_MIN, usdToPen, usdUnits,
} from './pricing';

/**
 * Los 13 productos reales (precio en soles guardado en producción, respaldo F1.1 del
 * 22-12-2026, supabase/backup/S0-products-tableeditor.csv). Solo lectura de un archivo local.
 */
const PRODUCTS: Array<[sku: string, pen: number]> = [
  ['PROD001', 2499], ['PROD002', 3299], ['PROD003', 1899], ['PROD004', 1599],
  ['PROD005', 4999], ['PROD006', 2799], ['PROD007', 899], ['PROD008', 599],
  ['PROD009', 2199], ['PROD010', 1899], ['PROD011', 1699], ['PROD012', 1299],
  ['PROD013', 2500],
];

/** Referencia independiente con BigInt: round(usd4 × rate, 2), mitad hacia arriba (como PostgreSQL). */
function refPen(usd: number, rate: number): number {
  const u = BigInt(Math.round(usd * 1e4));
  const r = BigInt(Math.round(rate * 1e4));
  const p = u * r; // 1e-8
  const cents = (p + 500000n) / 1000000n;
  return Number(cents) / 100;
}

/** round(pen / 3.497, 4) con BigInt. */
function refUsd(pen: number, rate: number): number {
  const num = BigInt(Math.round(pen * 100)) * 1000000n; // céntimos × 1e6
  const den = BigInt(Math.round(rate * 1e4));
  return Number((num * 2n + den) / (den * 2n)) / 1e4;
}

describe('Migración del precio base (S/ ÷ 3.497, 4 decimales)', () => {
  it('la cotización de referencia es la verificada en el BCRP', () => {
    expect(REFERENCE_QUOTE).toEqual({ rate: 3.497, date: '2026-12-23', series: 'PD04640PD' });
  });

  it.each(PRODUCTS)('%s: base USD y conversión inversa sin pérdida (S/ %d)', (_sku, pen) => {
    const usd = penToBaseUsd(pen);
    expect(usd).toBe(refUsd(pen, 3.497));
    expect(Math.round(usd * 1e4) / 1e4).toBe(usd); // 4 decimales exactos
    const back = usdToPen(usd, 3.497);
    expect(Math.abs(back - pen)).toBeLessThanOrEqual(0.01);
    expect(back).toBe(pen); // en los 13 casos la diferencia es 0
  });

  it('con 2 decimales en USD algunos precios se desviarían (por eso se usan 4)', () => {
    const drift = PRODUCTS.filter(([, pen]) => usdToPen(round2(pen / 3.497), 3.497) !== pen);
    expect(drift.map(([sku]) => sku).sort()).toEqual(['PROD001', 'PROD003', 'PROD007', 'PROD009', 'PROD010', 'PROD011', 'PROD013']);
  });
});

describe('precio_PEN = redondear(precio_USD × tipo_cambio, 2)', () => {
  const EXPECTED: Record<string, [number, number]> = {
    // sku: [a 3.40, a 3.60]
    PROD001: [2429.68, 2572.61], PROD002: [3207.49, 3396.17], PROD003: [1846.33, 1954.93],
    PROD004: [1554.65, 1646.1], PROD005: [4860.34, 5146.24], PROD006: [2721.36, 2881.44],
    PROD007: [874.06, 925.48], PROD008: [582.38, 616.64], PROD009: [2138, 2263.77],
    PROD010: [1846.33, 1954.93], PROD011: [1651.87, 1749.04], PROD012: [1262.97, 1337.26],
    PROD013: [2430.65, 2573.63],
  };

  it.each(PRODUCTS)('%s a 3.497, 3.60 y 3.40', (sku, pen) => {
    const product = { price: pen };
    expect(salePen(product, 3.497)).toBe(pen);
    expect(salePen(product, 3.4)).toBe(EXPECTED[sku][0]);
    expect(salePen(product, 3.6)).toBe(EXPECTED[sku][1]);
    for (const rate of [3.497, 3.4, 3.6, 3.4995, 3.512]) expect(salePen(product, rate)).toBe(refPen(baseUsd(product), rate));
  });

  it('ejemplo de la política: US$ 100 → S/ 350 / 360 / 340', () => {
    const p = { price: 0, priceUsd: 100 };
    expect(salePen(p, 3.5)).toBe(350);
    expect(salePen(p, 3.6)).toBe(360);
    expect(salePen(p, 3.4)).toBe(340);
  });

  it('redondeo «mitad hacia arriba» exacto, sin error binario', () => {
    expect(usdToPen(10, 3.4995)).toBe(35); // 34.995 → 35.00
    expect(usdToPen(1.0001, 3.4995)).toBe(3.5); // 3.49984995 → 3.50
    expect(usdToPen(0.0143, 3.497)).toBe(0.05); // 0.0500071 → 0.05
    expect(usdToPen(943.38, 3.497)).toBe(3299); // 3298.99986 → 3299.00
  });

  it('usa price_usd cuando la BD ya lo tiene (tras la migración G1)', () => {
    expect(baseUsd({ price: 9999, priceUsd: 943.38 })).toBe(943.38);
    expect(salePen({ price: 9999, priceUsd: 943.38 }, 3.6)).toBe(3396.17);
    expect(baseUsd({ price: 3299, priceUsd: undefined })).toBe(943.38);
  });
});

describe('Totales del pedido y envío (reglas sin cambios)', () => {
  it('envío: recojo gratis; delivery S/ 200; gratis solo por encima de S/ 5,000', () => {
    expect(shippingFor(100, 'pickup')).toBe(0);
    expect(shippingFor(4999.99, 'delivery')).toBe(200);
    expect(shippingFor(5000, 'delivery')).toBe(200);
    expect(shippingFor(5000.01, 'delivery')).toBe(0);
  });

  it('subtotal = Σ (precio unitario redondeado × cantidad); total = subtotal + envío', () => {
    const t = computeTotals(
      [
        { product: { price: 2499 }, quantity: 1 },
        { product: { price: 3299 }, quantity: 2 },
      ],
      3.6,
      'delivery'
    );
    expect(t.lines.map((l) => [l.unitPen, l.linePen])).toEqual([[2572.61, 2572.61], [3396.17, 6792.34]]);
    expect(t.subtotalPen).toBe(9364.95);
    expect(t.shippingPen).toBe(0);
    expect(t.totalPen).toBe(9364.95);
    const small = computeTotals([{ product: { price: 899 }, quantity: 1 }], 3.4, 'delivery');
    expect(small).toMatchObject({ subtotalPen: 874.06, shippingPen: 200, totalPen: 1074.06 });
  });
});

// ── H15 · Escala, límites, redondeo y valores extremos ──────────────────────────
/** Generador determinista (las pruebas son reproducibles). */
function lcg(seed: number) {
  let x = seed >>> 0;
  return () => ((x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 2 ** 32);
}
const randInt = (rnd: () => number, min: number, max: number) => min + Math.floor(rnd() * (max - min + 1));

describe('H15 · Redondeo exacto «mitad hacia arriba» (igual que round(numeric) de PostgreSQL)', () => {
  it('divRoundHalfUp: mitades exactas, restos y operandos inválidos', () => {
    expect(divRoundHalfUp(5, 2)).toBe(3); // 2.5 → 3
    expect(divRoundHalfUp(7, 2)).toBe(4); // 3.5 → 4
    expect(divRoundHalfUp(4, 3)).toBe(1); // 1.33 → 1
    expect(divRoundHalfUp(5, 3)).toBe(2); // 1.67 → 2
    expect(divRoundHalfUp(0, 7)).toBe(0);
    expect(divRoundHalfUp(2 ** 53 - 1, 1)).toBe(2 ** 53 - 1);
    expect(() => divRoundHalfUp(-1, 2)).toThrow(RangeError);
    expect(() => divRoundHalfUp(1, 0)).toThrow(RangeError);
    expect(() => divRoundHalfUp(2 ** 53, 3)).toThrow(RangeError);
    expect(() => divRoundHalfUp(1.5, 3)).toThrow(RangeError);
  });

  it('casos de mitad exacta que el redondeo binario ingenuo falla', () => {
    // 1.005 × 100 = 100.49999999999999 en binario: el redondeo ingenuo da 1.00 (incorrecto).
    expect(Math.round(1.005 * 100) / 100).toBe(1);
    expect(usdToPen(2.345, 1)).toBe(2.35);
    expect(usdToPen(0.5, 1.01)).toBe(0.51); // 0.505 → 0.51
    expect(usdToPen(1.0005, 1)).toBe(1); // 1.0005 → 1.00
    expect(usdToPen(1.0049, 1)).toBe(1);
    expect(usdToPen(1.005, 1)).toBe(1.01);
    expect(penToBaseUsd(0.35, 7)).toBe(0.05); // 0.05 exacto
    expect(penToBaseUsd(1, 3)).toBe(0.3333);
    expect(penToBaseUsd(2, 3)).toBe(0.6667);
  });

  it('extremos admitidos: US$ 0.01 a US$ 1,000,000 con TC de 1 a 10', () => {
    expect(usdToPen(USD_BASE_MAX, RATE_MAX)).toBe(10_000_000);
    expect(usdToPen(USD_BASE_MAX, RATE_MIN)).toBe(1_000_000);
    expect(usdToPen(999_999.9999, 9.9999)).toBe(9_999_900); // 9,999,899.99900001 → 9,999,900.00
    expect(usdToPen(USD_BASE_MIN, RATE_MIN)).toBe(0.01);
    expect(usdToPen(USD_BASE_MIN, 3.497)).toBe(0.03); // 0.03497 → 0.03
    expect(penToBaseUsd(10_000_000, RATE_MAX)).toBe(1_000_000);
    expect(penToBaseUsd(0.01, RATE_MAX)).toBe(0.001);
  });

  it('20,000 casos aleatorios: usdToPen y penToBaseUsd coinciden con la referencia BigInt', () => {
    const rnd = lcg(20261225);
    for (let i = 0; i < 20_000; i++) {
      const usd = randInt(rnd, 100, USD_BASE_MAX * 1e4) / 1e4; // 4 decimales
      const rate = randInt(rnd, RATE_MIN * 1e4, RATE_MAX * 1e4) / 1e4;
      expect(usdToPen(usd, rate)).toBe(refPen(usd, rate));
      const pen = randInt(rnd, 1, 10_000_000 * 100) / 100; // 2 decimales
      expect(penToBaseUsd(pen, rate)).toBe(refUsd(pen, rate));
    }
  });

  it('20,000 precios en S/ (2 decimales): S/ → US$ (4 dec.) → S/ es exacto con cualquier TC entre 1 y 10', () => {
    // Demostración: |US$4 − S//TC| ≤ 0.00005 ⇒ error en S/ ≤ 0.00005 × 10 = 0.0005 < 0.005.
    const rnd = lcg(42);
    for (let i = 0; i < 20_000; i++) {
      const pen = randInt(rnd, 1, 9_999_999 * 100) / 100;
      const rate = i % 2 ? 3.497 : randInt(rnd, RATE_MIN * 1e4, RATE_MAX * 1e4) / 1e4;
      expect(usdToPen(penToBaseUsd(pen, rate), rate)).toBe(pen);
    }
  });

  it('editar el precio repetidamente no acumula error (cada guardado parte del valor escrito)', () => {
    const rnd = lcg(7);
    const original = penToBaseUsd(2499);
    let usd = original;
    for (let i = 0; i < 1_000; i++) {
      usd = randInt(rnd, 100, 5_000_000) / 1e4;
      // Lo guardado (S/ de referencia) y lo que vuelve a leerse no se alejan del valor escrito.
      expect(Math.abs(penToBaseUsd(referencePen(usd)) - usd)).toBeLessThanOrEqual(0.0015);
    }
    expect(penToBaseUsd(referencePen(original))).toBe(original); // volver al original: idéntico
    expect(referencePen(original)).toBe(2499);
  });
});

describe('H7/H15 · Entrada del precio base en US$', () => {
  it.each([
    ['714.6125', 714.6125], ['500', 500], ['12,5', 12.5], ['0.01', 0.01], ['1000000', 1_000_000],
    ['  99.9900 ', 99.99], ['007', 7], ['1000000.0000', 1_000_000],
  ])('acepta «%s»', (text, value) => {
    expect(parseUsdInput(text)).toEqual({ ok: true, value });
  });

  it.each([
    ['', /obligatorio/], ['   ', /obligatorio/], ['0', /mayor que 0/], ['0.0000', /mayor que 0/], ['-5', /solo números/],
    ['+5', /solo números/], ['1e3', /solo números/], ['1,234.50', /solo números/], ['1 000', /solo números/],
    ['abc', /solo números/], ['NaN', /solo números/], ['Infinity', /solo números/], ['１２', /solo números/],
    ['.5', /solo números/], ['5.', /solo números/], ['1.23456', /4 decimales/], ['0.009', /mínimo/],
    ['0.0001', /mínimo/], ['1000000.0001', /máximo/], ['99999999', /máximo/],
  ])('rechaza «%s»', (text, error) => {
    const r = parseUsdInput(text);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(error);
  });

  it('formato del campo y comparación en diezmilésimas', () => {
    expect(formatUsdInput(714.6125)).toBe('714.6125');
    expect(formatUsdInput(500)).toBe('500');
    expect(formatUsdInput(99.99)).toBe('99.99');
    expect(formatUsdInput(0.1 + 0.2)).toBe('0.3'); // error binario absorbido
    expect(usdUnits(0.1 + 0.2)).toBe(usdUnits(0.3));
  });

  it.each(PRODUCTS)('%s: la base en US$ del formulario devuelve exactamente S/ %d como referencia', (_sku, pen) => {
    const usd = penToBaseUsd(pen);
    const parsed = parseUsdInput(formatUsdInput(usd));
    expect(parsed).toEqual({ ok: true, value: usd });
    expect(referencePen(usd)).toBe(pen);
  });
});
