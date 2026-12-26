import { addDays, isValidIsoDate, limaToday } from './calendar.js';
import { FX_SERIES, FX_SOURCE, validateQuote, type FxQuote } from './quote.js';

/**
 * Lectura de la API pública de series estadísticas del BCRP.
 * Solo se usa en el servidor: el BCRP no permite consultas desde el navegador (sin CORS).
 *
 * Formato de respuesta: { config: {...}, periods: [{ name: '23.Dic.26', values: ['3.497'] }] }
 * Los fines de semana no aparecen; los feriados vienen con el valor 'n.d.'.
 */

const BCRP_BASE = 'https://estadisticas.bcrp.gob.pe/estadisticas/series/api';
/** Ventana de búsqueda: cubre feriados largos y deja margen para detectar antigüedad. */
const LOOKBACK_DAYS = 31;

const MONTHS: Record<string, string> = {
  Ene: '01', Feb: '02', Mar: '03', Abr: '04', May: '05', Jun: '06',
  Jul: '07', Ago: '08', Sep: '09', Set: '09', Oct: '10', Nov: '11', Dic: '12',
};

export function bcrpUrl(today: string, series: string = FX_SERIES): string {
  return `${BCRP_BASE}/${series}/json/${addDays(today, -LOOKBACK_DAYS)}/${today}/esp`;
}

/** '23.Dic.26' → '2026-12-23'. Devuelve null si no es una fecha válida. */
export function parseBcrpDate(name: string): string | null {
  const m = /^(\d{2})\.([A-Za-z]{3})\.(\d{2})$/.exec(name.trim());
  if (!m) return null;
  const month = MONTHS[m[2][0].toUpperCase() + m[2].slice(1).toLowerCase()];
  if (!month) return null;
  const iso = `20${m[3]}-${month}-${m[1]}`;
  return isValidIsoDate(iso) ? iso : null;
}

export type BcrpPoint = { date: string; rate: number };

/** Puntos con valor numérico; descarta 'n.d.' y entradas mal formadas. */
export function parseBcrpSeries(json: unknown): BcrpPoint[] {
  if (!json || typeof json !== 'object') throw new Error('Respuesta del BCRP sin formato JSON.');
  const periods = (json as { periods?: unknown }).periods;
  if (!Array.isArray(periods)) throw new Error('Respuesta del BCRP sin periodos.');
  const points: BcrpPoint[] = [];
  for (const p of periods) {
    if (!p || typeof p !== 'object') continue;
    const { name, values } = p as { name?: unknown; values?: unknown };
    if (typeof name !== 'string' || !Array.isArray(values)) continue;
    const date = parseBcrpDate(name);
    const raw = values[0];
    if (!date || typeof raw !== 'string' || !/^\d+(\.\d+)?$/.test(raw.trim())) continue;
    points.push({ date, rate: Number(raw) });
  }
  return points.sort((a, b) => (a.date < b.date ? -1 : 1));
}

/**
 * Interpreta el cuerpo de la respuesta del BCRP.
 * - JSON íntegro: se usa tal cual.
 * - JSON íntegro seguido de HTML añadido por el sitio (p. ej. un <script> inyectado al final):
 *   se usa solo el objeto JSON. Observado el 25-12-2026: un <script> inyectado y un aviso PHP
 *   en HTML (<br /><font><table>…) que el servidor del BCRP añade tras el JSON.
 * - Página HTML (verificación anti-bots u otra): error claro. No se intenta sortearla.
 */
export function parseBcrpBody(text: string): unknown {
  const body = text.trim();
  if (body.startsWith('<')) {
    throw new Error('El BCRP devolvió una página HTML (posible verificación anti-bots) en lugar de datos.');
  }
  try {
    return JSON.parse(body);
  } catch {
    const cut = body.search(/\}\s*<[a-z!\/]/i);
    if (body.startsWith('{') && cut > 0) {
      try {
        return JSON.parse(body.slice(0, cut + 1));
      } catch {
        // cae al error general
      }
    }
    throw new Error('El BCRP devolvió una respuesta que no es JSON válido.');
  }
}

/**
 * Última cotización publicada y válida, o error con el motivo.
 * `fetchImpl` se inyecta para poder probar sin red.
 */
export async function fetchLatestBcrpQuote(
  fetchImpl: typeof fetch,
  now: Date = new Date(),
  timeoutMs = 8000
): Promise<FxQuote> {
  const today = limaToday(now);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let json: unknown;
  try {
    const res = await fetchImpl(bcrpUrl(today), { signal: controller.signal, headers: { accept: 'application/json' } });
    if (!res.ok) throw new Error(`El BCRP respondió HTTP ${res.status}.`);
    json = parseBcrpBody(await res.text());
  } catch (e) {
    if (e instanceof Error && e.name === 'AbortError') throw new Error('El BCRP no respondió a tiempo.');
    throw e instanceof Error ? e : new Error('No se pudo consultar el BCRP.');
  } finally {
    clearTimeout(timer);
  }
  const points = parseBcrpSeries(json).filter((p) => p.date <= today);
  // Recorre de la más reciente a la más antigua y devuelve la primera que pase la validación.
  for (let i = points.length - 1; i >= 0; i -= 1) {
    const checked = validateQuote({ ...points[i], series: FX_SERIES, source: FX_SOURCE, fetchedAt: now.toISOString() });
    if (checked.ok) return checked.quote;
  }
  throw new Error('El BCRP no devolvió ninguna cotización válida en los últimos días.');
}
