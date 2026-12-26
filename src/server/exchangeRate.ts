import { fetchLatestBcrpQuote } from '../lib/fx/bcrp.js';
import { FX_SERIES, FX_SOURCE, validateQuote, type FxQuote } from '../lib/fx/quote.js';

/**
 * Servicio de tipo de cambio (solo servidor).
 *
 * - `handleExchangeRateRequest`: GET público y de solo lectura. Devuelve la cotización
 *   guardada en `public.exchange_rates` (la misma que usará `create_order`). Si esa tabla
 *   todavía no existe o está vacía, consulta directamente al BCRP.
 * - `handleSyncRequest`: tarea diaria protegida con CRON_SECRET. Consulta al BCRP y guarda
 *   la cotización con la clave service_role. Nunca se expone al navegador.
 *
 * No hay ningún valor de respaldo inventado: si no hay cotización real, responde 503.
 */

export type ServerEnv = {
  supabaseUrl?: string;
  /** Clave pública (anon/publishable) para leer la cotización guardada. */
  supabaseReadKey?: string;
  /** Solo para la tarea diaria. */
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

const json = (status: number, body: unknown, cache = 'no-store') =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': cache },
  });

type StoredRow = { rate: number | string; rate_date: string; fetched_at: string; source: string | null };

/** Última cotización guardada, o null si la tabla no existe, está vacía o no responde. */
export async function readStoredQuote(env: ServerEnv, fetchImpl: typeof fetch): Promise<FxQuote | null> {
  if (!env.supabaseUrl || !env.supabaseReadKey) return null;
  const url =
    `${env.supabaseUrl.replace(/\/$/, '')}/rest/v1/exchange_rates` +
    `?series=eq.${FX_SERIES}&select=rate,rate_date,fetched_at,source&order=rate_date.desc&limit=1`;
  try {
    const res = await fetchImpl(url, {
      headers: { apikey: env.supabaseReadKey, authorization: `Bearer ${env.supabaseReadKey}`, accept: 'application/json' },
    });
    if (!res.ok) return null;
    const rows = (await res.json()) as StoredRow[];
    if (!Array.isArray(rows) || rows.length === 0) return null;
    const row = rows[0];
    const checked = validateQuote({ rate: row.rate, date: row.rate_date, series: FX_SERIES, source: row.source ?? FX_SOURCE, fetchedAt: row.fetched_at });
    return checked.ok ? checked.quote : null;
  } catch {
    return null;
  }
}

export type QuoteOrigin = 'almacenada' | 'bcrp-directo';

export async function resolveQuote(
  env: ServerEnv,
  fetchImpl: typeof fetch,
  now: Date = new Date()
): Promise<{ quote: FxQuote; origin: QuoteOrigin }> {
  const stored = await readStoredQuote(env, fetchImpl);
  if (stored) return { quote: stored, origin: 'almacenada' };
  return { quote: await fetchLatestBcrpQuote(fetchImpl, now), origin: 'bcrp-directo' };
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
    return json(200, { quote, origin }, CACHE_OK);
  } catch (e) {
    const reason = e instanceof Error ? e.message : 'Error desconocido.';
    return json(503, { error: 'FX_UNAVAILABLE', reason });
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
    return json(502, { error: 'BCRP_UNAVAILABLE', reason: e instanceof Error ? e.message : 'Error desconocido.' });
  }
  const res = await fetchImpl(`${env.supabaseUrl.replace(/\/$/, '')}/rest/v1/exchange_rates?on_conflict=series,rate_date`, {
    method: 'POST',
    headers: {
      apikey: env.supabaseServiceKey,
      authorization: `Bearer ${env.supabaseServiceKey}`,
      'content-type': 'application/json',
      prefer: 'resolution=merge-duplicates,return=minimal',
    },
    body: JSON.stringify({ series: quote.series, rate_date: quote.date, rate: quote.rate, source: quote.source, fetched_at: quote.fetchedAt }),
  });
  if (!res.ok) return json(502, { error: 'STORE_FAILED', status: res.status });
  return json(200, { stored: { series: quote.series, date: quote.date, rate: quote.rate } });
}
