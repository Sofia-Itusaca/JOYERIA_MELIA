import { businessDaysBetween, isValidIsoDate, limaToday } from './calendar.js';

/** Serie oficial aprobada: BCRP, tipo de cambio venta del sistema bancario (SBS), S/ por US$. */
export const FX_SERIES = 'PD04640PD';
export const FX_SOURCE = 'BCRP';
/** Más días hábiles sin cotización nueva bloquea las compras. */
export const MAX_STALE_BUSINESS_DAYS = 5;
/** Rango de plausibilidad: descarta respuestas absurdas (no es un tope comercial). */
const MIN_PLAUSIBLE_RATE = 1;
const MAX_PLAUSIBLE_RATE = 10;

/** Cotización oficial publicada para un día. */
export type FxQuote = {
  /** S/ por US$, con un máximo de 4 decimales. */
  rate: number;
  /** Día al que corresponde la cotización (AAAA-MM-DD). */
  date: string;
  series: string;
  source: string;
  /** Momento en que el servidor la obtuvo (ISO 8601). */
  fetchedAt: string;
};

export type QuoteValidation = { ok: true; quote: FxQuote } | { ok: false; reason: string };

/** Valida una cotización recibida de cualquier origen (BCRP, servidor, caché). */
export function validateQuote(input: unknown): QuoteValidation {
  if (!input || typeof input !== 'object') return { ok: false, reason: 'Respuesta vacía o sin formato.' };
  const q = input as Record<string, unknown>;
  const rate = typeof q.rate === 'string' ? Number(q.rate) : q.rate;
  if (typeof rate !== 'number' || !Number.isFinite(rate)) return { ok: false, reason: 'La cotización no es numérica.' };
  if (rate <= 0) return { ok: false, reason: 'La cotización no es positiva.' };
  if (rate < MIN_PLAUSIBLE_RATE || rate > MAX_PLAUSIBLE_RATE) return { ok: false, reason: 'La cotización está fuera de rango.' };
  if (Math.round(rate * 10000) / 10000 !== rate) return { ok: false, reason: 'La cotización tiene más de 4 decimales.' };
  if (typeof q.date !== 'string' || !isValidIsoDate(q.date)) return { ok: false, reason: 'La fecha de la cotización no es válida.' };
  if (q.series !== FX_SERIES) return { ok: false, reason: 'La cotización no corresponde a la serie aprobada.' };
  const fetchedAt = typeof q.fetchedAt === 'string' && !Number.isNaN(Date.parse(q.fetchedAt)) ? q.fetchedAt : null;
  if (!fetchedAt) return { ok: false, reason: 'Falta la fecha de consulta.' };
  return { ok: true, quote: { rate, date: q.date, series: FX_SERIES, source: typeof q.source === 'string' ? q.source : FX_SOURCE, fetchedAt } };
}

export type QuoteFreshness = {
  /** Días hábiles transcurridos sin cotización nueva (sin contar hoy). */
  missingBusinessDays: number;
  /** true si se superó el máximo: no se permiten compras nuevas. */
  blocked: boolean;
  /** La cotización es de una fecha futura respecto a Lima: se trata como inválida. */
  future: boolean;
};

export function evaluateFreshness(quote: Pick<FxQuote, 'date'>, now: Date = new Date()): QuoteFreshness {
  const today = limaToday(now);
  if (quote.date > today) return { missingBusinessDays: 0, blocked: true, future: true };
  const missing = businessDaysBetween(quote.date, today);
  return { missingBusinessDays: missing, blocked: missing > MAX_STALE_BUSINESS_DAYS, future: false };
}
