import { fetchLatestBcrpQuote } from '../lib/fx/bcrp.js';
import { limaToday } from '../lib/fx/calendar.js';
import { FX_SERIES, FX_SOURCE, validateQuote, type FxQuote } from '../lib/fx/quote.js';

/**
 * Servicio de tipo de cambio (solo servidor).
 *
 * - `handleExchangeRateRequest`: GET público. Consulta primero al BCRP; si responde con una
 *   cotización válida la usa y la guarda en `public.exchange_rates`. Si el BCRP falla, usa la
 *   última cotización válida guardada en esa tabla (origen «respaldo»).
 * - `handleSyncRequest`: tarea diaria protegida con CRON_SECRET. Consulta al BCRP y guarda
 *   la cotización con la clave service_role. Nunca se expone al navegador.
 *
 * No hay ningún valor inventado: sin cotización del BCRP ni respaldo válido, responde 503.
 * La antigüedad la decide la regla de siempre (evaluateFreshness, 5 días hábiles): un respaldo
 * más antiguo llega con su fecha real y la tienda pausa las compras y lo explica.
 */

export type ServerEnv = {
  supabaseUrl?: string;
  /** Clave pública (anon/publishable) para leer la cotización guardada. */
  supabaseReadKey?: string;
  /** Solo servidor: guarda la cotización válida. Sin ella no se guarda nada. */
  supabaseServiceKey?: string;
  cronSecret?: string;
};

export function envFromProcess(source: Record<string, string | undefined>): ServerEnv {
  return {
    supabaseUrl: source.SUPABASE_URL ?? source.VITE_SUPABASE_URL,
    supabaseReadKey: source.SUPABASE_ANON_KEY ?? source.VITE_SUPABASE_PUBLISHABLE_KEY ?? source.VITE_SUPABASE_ANON_KEY,
    supabaseServiceKey: source.SUPABASE_SERVICE_ROLE_KEY,
    cronSecret: source.CRON_SECRET,
  };
}

/** Caché en la CDN: como mucho una consulta por hora; la cotización cambia una vez al día. */
const CACHE_OK = 'public, max-age=0, s-maxage=3600, stale-while-revalidate=3600';
/** Con respaldo se vuelve a intentar pronto con el BCRP. */
const CACHE_BACKUP = 'public, max-age=0, s-maxage=300';
/** Supabase no debe retrasar la respuesta de la tienda. */
const STORE_TIMEOUT_MS = 4000;

const json = (status: number, body: unknown, cache = 'no-store', extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache, ...extra },
  });

type StoredRow = { rate: number | string; rate_date: string; fetched_at: string; source: string | null };

const errorMessage = (e: unknown) => (e instanceof Error ? e.message : 'Error desconocido.');
const ratesUrl = (supabaseUrl: string) => `${supabaseUrl.replace(/\/$/, '')}/rest/v1/exchange_rates`;
const authHeaders = (key: string) => ({ apikey: key, authorization: `Bearer ${key}` });

/**
 * Última cotización válida guardada, sin fechas futuras. Devuelve null si no hay ninguna y
 * lanza un error si la tabla no se puede consultar (no es lo mismo «vacía» que «caída»).
 */
export async function readStoredQuote(env: ServerEnv, fetchImpl: typeof fetch, now: Date = new Date()): Promise<FxQuote | null> {
  if (!env.supabaseUrl || !env.supabaseReadKey) throw new Error('Supabase no está configurado en el servidor.');
  const url =
    `${ratesUrl(env.supabaseUrl)}?series=eq.${FX_SERIES}&rate_date=lte.${limaToday(now)}` +
    '&select=rate,rate_date,fetched_at,source&order=rate_date.desc&limit=5';
  const res = await fetchImpl(url, {
    headers: { ...authHeaders(env.supabaseReadKey), accept: 'application/json' },
    signal: AbortSignal.timeout(STORE_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Supabase respondió HTTP ${res.status}.`);
  const rows = (await res.json()) as StoredRow[];
  if (!Array.isArray(rows)) throw new Error('Supabase devolvió un formato inesperado.');
  for (const row of rows) {
    const checked = validateQuote({ rate: row.rate, date: row.rate_date, series: FX_SERIES, source: row.source ?? FX_SOURCE, fetchedAt: row.fetched_at });
    if (checked.ok && checked.quote.date <= limaToday(now)) return checked.quote;
  }
  return null;
}

/** Guarda una cotización ya validada (upsert por serie y fecha). Devuelve el estado HTTP. */
async function storeQuote(quote: FxQuote, supabaseUrl: string, serviceKey: string, fetchImpl: typeof fetch): Promise<Response> {
  return fetchImpl(`${ratesUrl(supabaseUrl)}?on_conflict=series,rate_date`, {
    method: 'POST',
    headers: { ...authHeaders(serviceKey), 'content-type': 'application/json', prefer: 'resolution=merge-duplicates,return=minimal' },
    body: JSON.stringify({ series: quote.series, rate_date: quote.date, rate: quote.rate, source: quote.source, fetched_at: quote.fetchedAt }),
    signal: AbortSignal.timeout(STORE_TIMEOUT_MS),
  });
}

/** Actualiza el respaldo sin afectar a la respuesta: si no se puede guardar, solo se registra. */
async function rememberQuote(quote: FxQuote, env: ServerEnv, fetchImpl: typeof fetch): Promise<void> {
  if (!env.supabaseUrl || !env.supabaseServiceKey) return;
  try {
    const res = await storeQuote(quote, env.supabaseUrl, env.supabaseServiceKey, fetchImpl);
    if (!res.ok) console.warn('[tipo de cambio] no se guardó el respaldo:', `HTTP ${res.status}`);
  } catch (e) {
    console.warn('[tipo de cambio] no se guardó el respaldo:', errorMessage(e));
  }
}

export type QuoteOrigin = 'bcrp-directo' | 'respaldo';

export async function resolveQuote(
  env: ServerEnv,
  fetchImpl: typeof fetch,
  now: Date = new Date()
): Promise<{ quote: FxQuote; origin: QuoteOrigin }> {
  let bcrpFailure: string;
  try {
    const quote = await fetchLatestBcrpQuote(fetchImpl, now);
    await rememberQuote(quote, env, fetchImpl);
    return { quote, origin: 'bcrp-directo' };
  } catch (e) {
    bcrpFailure = errorMessage(e);
  }
  let backupFailure = 'No hay ninguna cotización válida guardada.';
  try {
    const stored = await readStoredQuote(env, fetchImpl, now);
    if (stored) {
      console.warn('[tipo de cambio] BCRP no disponible, se usa el respaldo del', stored.date, '·', bcrpFailure);
      return { quote: stored, origin: 'respaldo' };
    }
  } catch (e) {
    backupFailure = errorMessage(e);
  }
  console.error('[tipo de cambio] sin cotización. BCRP:', bcrpFailure, '· Respaldo:', backupFailure);
  throw new Error(bcrpFailure);
}

export async function handleExchangeRateRequest(
  request: Request,
  env: ServerEnv,
  fetchImpl: typeof fetch = fetch,
  now: Date = new Date()
): Promise<Response> {
  if (request.method !== 'GET') return json(405, { error: 'METHOD_NOT_ALLOWED' });
  try {
    const { quote, origin } = await resolveQuote(env, fetchImpl, now);
    return json(200, { quote, origin }, origin === 'respaldo' ? CACHE_BACKUP : CACHE_OK, { 'x-fx-origin': origin });
  } catch (e) {
    return json(503, { error: 'FX_UNAVAILABLE', reason: errorMessage(e) });
  }
}

/** Comparación en tiempo constante (no revela el secreto por tiempos de respuesta). */
export function constantTimeEqual(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const x = enc.encode(a);
  const y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i += 1) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

/** Tarea diaria: BCRP → public.exchange_rates (upsert por serie y fecha). */
export async function handleSyncRequest(
  request: Request,
  env: ServerEnv,
  fetchImpl: typeof fetch = fetch,
  now: Date = new Date()
): Promise<Response> {
  if (!env.cronSecret || !constantTimeEqual(request.headers.get('authorization') ?? '', `Bearer ${env.cronSecret}`)) {
    return json(401, { error: 'UNAUTHORIZED' });
  }
  if (!env.supabaseUrl || !env.supabaseServiceKey) return json(500, { error: 'SERVER_NOT_CONFIGURED' });
  let quote: FxQuote;
  try {
    quote = await fetchLatestBcrpQuote(fetchImpl, now);
  } catch (e) {
    // Se conserva la última cotización guardada: no se escribe nada.
    return json(502, { error: 'BCRP_UNAVAILABLE', reason: errorMessage(e) });
  }
  const res = await storeQuote(quote, env.supabaseUrl, env.supabaseServiceKey, fetchImpl);
  if (!res.ok) return json(502, { error: 'STORE_FAILED', status: res.status });
  return json(200, { stored: { series: quote.series, date: quote.date, rate: quote.rate } });
}
