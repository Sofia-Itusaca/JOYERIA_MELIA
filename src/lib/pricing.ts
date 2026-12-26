import type { Product } from '../app/types';

/**
 * Lógica única de precios (PEN calculado desde una base en USD).
 *
 *   precio_PEN = redondear(precio_USD × tipo_cambio, 2)
 *
 * Se calcula con enteros (diezmilésimas de US$ × diezmilésimas de S/) para que el
 * redondeo coincida exactamente con `round(numeric, 2)` de PostgreSQL, que es lo que
 * aplicará `create_order` en el servidor. Redondeo «mitad hacia arriba».
 */

/**
 * Cotización de referencia aprobada para fijar la base en USD de los precios que hoy
 * están en soles. Verificada contra el BCRP (serie PD04640PD, 23.Dic.26 = 3.497);
 * evidencia en supabase/propuestas/evidencias/.
 */
export const REFERENCE_QUOTE = { rate: 3.497, date: '2026-12-23', series: 'PD04640PD' } as const;

/** Reglas de envío vigentes (sin cambios): S/ 200, gratis en compras mayores a S/ 5,000. */
export const SHIPPING_COST_PEN = 200;
export const FREE_SHIPPING_OVER_PEN = 5000;

/**
 * Límites del precio base en USD. Los MISMOS que la restricción `products_price_usd_chk`
 * de la migración G1: entre US$ 0.01 y US$ 1,000,000, como máximo 4 decimales.
 * Con estos límites todos los productos intermedios caben en enteros exactos de JavaScript.
 */
export const USD_BASE_MIN = 0.01;
export const USD_BASE_MAX = 1_000_000;
export const USD_BASE_DECIMALS = 4;
/** Cotización admitida (igual que `exchange_rates_rate_chk` en G1). */
export const RATE_MIN = 1;
export const RATE_MAX = 10;

const toUnits = (n: number, scale: number) => Math.round(n * scale);

/** n / d redondeado «mitad hacia arriba» con aritmética entera exacta (n ≥ 0, d > 0, enteros seguros). */
export function divRoundHalfUp(n: number, d: number): number {
  if (!Number.isSafeInteger(n) || !Number.isSafeInteger(d) || n < 0 || d <= 0) {
    throw new RangeError(`divRoundHalfUp: operandos fuera de rango (${n} / ${d}).`);
  }
  let q = Math.floor(n / d);
  let r = n - q * d;
  // Corrige el posible desvío de la división en coma flotante.
  while (r < 0) { q -= 1; r += d; }
  while (r >= d) { q += 1; r -= d; }
  return 2 * r >= d ? q + 1 : q;
}

/** Redondea a 2 decimales («mitad hacia arriba»), tolerando el error binario del número. */
export function round2(n: number): number {
  return Math.round(Number((n * 100).toFixed(6))) / 100;
}

/** Redondea a 4 decimales. */
export function round4(n: number): number {
  return Math.round(Number((n * 10000).toFixed(4))) / 10000;
}

/** US$ × S/ por US$ → S/ redondeado a 2 decimales (cálculo exacto con enteros). */
export function usdToPen(usd: number, rate: number): number {
  const usdUnits = toUnits(usd, 10000); // diezmilésimas de US$
  const rateUnits = toUnits(rate, 10000); // diezmilésimas de S/
  const product = usdUnits * rateUnits; // unidades de 1e-8 S/ (exacto: ≤ 1e10 × 1e5 < 2^53)
  return divRoundHalfUp(product, 1e6) / 100;
}

/** Base en USD (4 decimales) a partir de un precio en soles y una cotización de referencia. */
export function penToBaseUsd(pen: number, rate: number = REFERENCE_QUOTE.rate): number {
  const penCents = toUnits(pen, 100);
  const rateUnits = toUnits(rate, 10000);
  // pen / rate con 4 decimales: (céntimos × 1e6 / rateUnits) en diezmilésimas de US$.
  return divRoundHalfUp(penCents * 1e6, rateUnits) / 10000;
}

/** Precio en soles de referencia que se guarda en `products.price`: US$ × 3.497 (mismo cálculo que el trigger de G1). */
export function referencePen(usd: number): number {
  return usdToPen(usd, REFERENCE_QUOTE.rate);
}

/** Diezmilésimas de US$ (para comparar importes sin error binario). */
export function usdUnits(usd: number): number {
  return toUnits(usd, 10000);
}

/** Texto para el campo del formulario: hasta 4 decimales, sin ceros sobrantes («714.6125», «500»). */
export function formatUsdInput(usd: number): string {
  return usd.toFixed(USD_BASE_DECIMALS).replace(/\.?0+$/, '');
}

export type UsdParse = { ok: true; value: number } | { ok: false; error: string };

/**
 * Valida el precio base escrito por el administrador.
 * Acepta «1234.5» o «1234,5» (una coma como separador decimal). Rechaza signos, notación
 * científica, separadores de miles, más de 4 decimales, cero y valores fuera de límites.
 */
export function parseUsdInput(text: string): UsdParse {
  const raw = text.trim();
  if (!raw) return { ok: false, error: 'El precio base en US$ es obligatorio.' };
  const normalized = raw.includes('.') ? raw : raw.replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(normalized)) {
    return { ok: false, error: 'Precio no válido: escribe solo números, con punto o coma decimal (sin signos ni separadores de miles).' };
  }
  if (/\.\d{5,}$/.test(normalized)) return { ok: false, error: `Precio no válido: máximo ${USD_BASE_DECIMALS} decimales.` };
  const value = Number(normalized);
  if (!Number.isFinite(value) || value <= 0) return { ok: false, error: 'El precio debe ser mayor que 0.' };
  if (value < USD_BASE_MIN) return { ok: false, error: `El precio mínimo es US$ ${USD_BASE_MIN.toFixed(2)}.` };
  if (value > USD_BASE_MAX) return { ok: false, error: 'El precio máximo es US$ 1,000,000.' };
  return { ok: true, value };
}

/**
 * Precio base en USD del producto.
 * - Si la BD ya tiene `price_usd` (tras la migración G1), se usa ese valor.
 * - Mientras tanto se deriva del precio guardado en soles con la cotización de referencia,
 *   con la misma fórmula que aplicará la migración: los importes no cambian al migrar.
 */
export function baseUsd(product: Pick<Product, 'price' | 'priceUsd'>): number {
  if (typeof product.priceUsd === 'number' && Number.isFinite(product.priceUsd) && product.priceUsd > 0) {
    return round4(product.priceUsd);
  }
  return penToBaseUsd(product.price);
}

/** Precio de venta en soles con la cotización indicada. */
export function salePen(product: Pick<Product, 'price' | 'priceUsd'>, rate: number): number {
  return usdToPen(baseUsd(product), rate);
}

export type DeliveryMethod = 'pickup' | 'delivery';

export function shippingFor(subtotalPen: number, method: DeliveryMethod): number {
  if (method === 'pickup') return 0;
  return subtotalPen > FREE_SHIPPING_OVER_PEN ? 0 : SHIPPING_COST_PEN;
}

export type PricedLine = { unitPen: number; quantity: number; linePen: number };

export type OrderTotals = {
  lines: PricedLine[];
  subtotalPen: number;
  shippingPen: number;
  totalPen: number;
};

/** Mismo cálculo que `create_order`: precio unitario redondeado y luego × cantidad. */
export function computeTotals(
  items: Array<{ product: Pick<Product, 'price' | 'priceUsd'>; quantity: number }>,
  rate: number,
  method: DeliveryMethod
): OrderTotals {
  const lines = items.map(({ product, quantity }) => {
    const unitPen = salePen(product, rate);
    return { unitPen, quantity, linePen: (Math.round(unitPen * 100) * quantity) / 100 };
  });
  const subtotalCents = lines.reduce((sum, l) => sum + Math.round(l.linePen * 100), 0);
  const subtotalPen = subtotalCents / 100;
  const shippingPen = shippingFor(subtotalPen, method);
  return { lines, subtotalPen, shippingPen, totalPen: (subtotalCents + Math.round(shippingPen * 100)) / 100 };
}

const usdFormatter = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Referencia secundaria en dólares: «US$ 943.38». */
export function formatUSD(amount: number): string {
  return `US$ ${usdFormatter.format(amount)}`;
}
