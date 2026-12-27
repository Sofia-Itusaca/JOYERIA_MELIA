import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { constantTimeEqual, handleExchangeRateRequest, handleSyncRequest, type ServerEnv } from './exchangeRate';

// Todo simulado: ninguna prueba contacta con el BCRP ni con Supabase.
const NOW = new Date('2026-12-25T17:00:00.000Z');
const BCRP_BODY = { periods: [{ name: '22.Dic.26', values: ['3.494'] }, { name: '23.Dic.26', values: ['3.497'] }, { name: '24.Dic.26', values: ['n.d.'] }] };
const ENV: ServerEnv = { supabaseUrl: 'https://proyecto.supabase.test', supabaseReadKey: 'clave-publica', supabaseServiceKey: 'clave-servidor', cronSecret: 'secreto' };

type Route = (url: string, init?: RequestInit) => Response | Promise<Response>;
const router = (routes: { bcrp?: Route; rest?: Route }) =>
  vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith('https://estadisticas.bcrp.gob.pe/')) return routes.bcrp ? routes.bcrp(url, init) : new Response('no', { status: 500 });
    if (url.startsWith('https://proyecto.supabase.test/rest/v1/exchange_rates')) return routes.rest ? routes.rest(url, init) : new Response('[]', { status: 200 });
    throw new Error(`URL inesperada: ${url}`);
  }) as unknown as typeof fetch & ReturnType<typeof vi.fn>;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
const get = (path = '/api/exchange-rate', headers: Record<string, string> = {}) => new Request(`https://tienda.test${path}`, { headers });

const ROW = { rate: '3.4810', rate_date: '2026-12-21', fetched_at: '2026-12-22T01:00:00Z', source: 'BCRP' };
/** Supabase simulado: lee `rows` y anota lo que se escribe. */
const store = (rows: unknown[] = []) => {
  const writes: Array<{ url: string; init?: RequestInit }> = [];
  const rest: Route = (url, init) => {
    if (init?.method !== 'POST') return json(rows);
    writes.push({ url, init });
    return new Response(null, { status: 201 });
  };
  return { rest, writes };
};
const ask = async (f: typeof fetch, env = ENV) => {
  const res = await handleExchangeRateRequest(get(), env, f, NOW);
  return { res, body: await res.json() };
};

describe('GET /api/exchange-rate', () => {
  let logs: string[];
  beforeEach(() => {
    logs = [];
    for (const level of ['warn', 'error'] as const) vi.spyOn(console, level).mockImplementation((...a) => void logs.push(a.join(' ')));
  });
  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('A/J. BCRP válido: usa la cotización actual aunque haya otra guardada, y la registra', async () => {
    const s = store([ROW]);
    const { res, body } = await ask(router({ bcrp: () => json(BCRP_BODY), rest: s.rest }));
    expect(res.status).toBe(200);
    expect(body).toMatchObject({ origin: 'bcrp-directo', quote: { rate: 3.497, date: '2026-12-23', series: 'PD04640PD' } });
    expect(res.headers.get('x-fx-origin')).toBe('bcrp-directo');
    expect(res.headers.get('cache-control')).toContain('s-maxage=3600');
    expect(s.writes).toHaveLength(1);
    expect(s.writes[0].url).toContain('on_conflict=series,rate_date');
    expect(JSON.parse(String(s.writes[0].init?.body))).toMatchObject({ series: 'PD04640PD', rate_date: '2026-12-23', rate: 3.497, source: 'BCRP' });
    expect(logs).toEqual([]);
  });

  it('A. si no se puede guardar (sin clave, error o caída) la tienda recibe igual la cotización', async () => {
    const noKey = store();
    expect((await ask(router({ bcrp: () => json(BCRP_BODY), rest: noKey.rest }), { ...ENV, supabaseServiceKey: undefined })).body.origin).toBe('bcrp-directo');
    expect(noKey.writes).toHaveLength(0);
    expect((await ask(router({ bcrp: () => json(BCRP_BODY), rest: () => json({}, 500) }))).res.status).toBe(200);
    expect((await ask(router({ bcrp: () => json(BCRP_BODY), rest: () => { throw new TypeError('fetch failed'); } }))).res.status).toBe(200);
    expect(logs).toHaveLength(2);
  });

  it.each<[string, Route]>([
    ['B. responde 503', () => json({}, 503)],
    ['B. no hay conexión', () => { throw new TypeError('fetch failed'); }],
    ['D. devuelve una página HTML', () => new Response('<html>verificación</html>')],
    ['D. devuelve valores no válidos', () => json({ periods: [{ name: '23.Dic.26', values: ['n.d.'] }, { name: '24.Dic.26', values: ['-3'] }] })],
    ['D. devuelve un valor fuera de rango', () => json({ periods: [{ name: '23.Dic.26', values: ['34.97'] }] })],
  ])('BCRP %s: usa la última guardada y no la sobrescribe', async (_name, bcrp) => {
    const s = store([ROW]);
    const { res, body } = await ask(router({ bcrp, rest: s.rest }));
    expect(res.status).toBe(200);
    expect(body).toMatchObject({ origin: 'respaldo', quote: { rate: 3.481, date: '2026-12-21' } });
    expect(res.headers.get('x-fx-origin')).toBe('respaldo');
    expect(res.headers.get('cache-control')).toBe('public, max-age=0, s-maxage=300');
    expect(s.writes).toHaveLength(0);
    expect(logs.join()).toContain('se usa el respaldo');
    expect(logs.join()).not.toMatch(/clave-|secreto/);
  });

  it('C. BCRP agota el tiempo de espera: usa la última guardada', async () => {
    vi.useFakeTimers();
    const s = store([ROW]);
    const hang: Route = (_url, init) =>
      new Promise((_, reject) => init!.signal!.addEventListener('abort', () => reject(Object.assign(new Error('abort'), { name: 'AbortError' }))));
    const pending = ask(router({ bcrp: hang, rest: s.rest }));
    await vi.advanceTimersByTimeAsync(8000);
    expect((await pending).body).toMatchObject({ origin: 'respaldo', quote: { rate: 3.481 } });
    expect(logs.join()).toContain('no respondió a tiempo');
  });

  it.each<[string, Route, RegExp]>([
    ['E. sin historial', () => json([]), /ninguna cotización válida/],
    ['F. Supabase responde error', () => json({ code: 'PGRST205' }, 404), /HTTP 404/],
    ['F. Supabase no responde', () => { throw new TypeError('sin red'); }, /sin red/],
    ['G. solo hay valores inválidos', () => json([{ ...ROW, rate: '-1' }, { ...ROW, rate: '99' }]), /ninguna cotización válida/],
    ['G. solo hay una fecha futura', () => json([{ ...ROW, rate_date: '2026-12-30' }]), /ninguna cotización válida/],
  ])('BCRP caído y %s: 503 sin valor inventado', async (_name, rest, diagnosis) => {
    const { res, body } = await ask(router({ bcrp: () => json({}, 503), rest }));
    expect(res.status).toBe(503);
    expect(body).toEqual({ error: 'FX_UNAVAILABLE', reason: 'El BCRP respondió HTTP 503.' });
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(logs.join()).toMatch(diagnosis);
  });

  it('G. una fila inválida se salta y se usa la anterior válida', async () => {
    const { body } = await ask(router({ bcrp: () => json({}, 503), rest: store([{ ...ROW, rate: '0', rate_date: '2026-12-22' }, ROW]).rest }));
    expect(body.quote).toMatchObject({ rate: 3.481, date: '2026-12-21' });
  });

  it('solo GET', async () => {
    expect((await handleExchangeRateRequest(new Request('https://tienda.test/api/exchange-rate', { method: 'POST' }), ENV, router({}), NOW)).status).toBe(405);
  });
});

describe('Tarea diaria /api/cron/sync-exchange-rate', () => {
  it('rechaza llamadas sin el secreto correcto', async () => {
    const f = router({ bcrp: () => json(BCRP_BODY) });
    expect((await handleSyncRequest(get('/api/cron/sync-exchange-rate'), ENV, f, NOW)).status).toBe(401);
    expect((await handleSyncRequest(get('/api/cron/sync-exchange-rate', { authorization: 'Bearer otro' }), ENV, f, NOW)).status).toBe(401);
    expect((await handleSyncRequest(get('/api/cron/sync-exchange-rate', { authorization: 'Bearer secreto' }), { ...ENV, cronSecret: undefined }, f, NOW)).status).toBe(401);
    expect(f).not.toHaveBeenCalled();
  });

  it('guarda la cotización del BCRP (upsert por serie y fecha) con la clave de servidor', async () => {
    const writes: Array<{ url: string; init?: RequestInit }> = [];
    const f = router({ bcrp: () => json(BCRP_BODY), rest: (url, init) => { writes.push({ url, init }); return new Response(null, { status: 201 }); } });
    const res = await handleSyncRequest(get('/api/cron/sync-exchange-rate', { authorization: 'Bearer secreto' }), ENV, f, NOW);
    expect(res.status).toBe(200);
    expect(writes).toHaveLength(1);
    expect(writes[0].url).toContain('on_conflict=series,rate_date');
    expect(JSON.parse(String(writes[0].init?.body))).toMatchObject({ series: 'PD04640PD', rate_date: '2026-12-23', rate: 3.497, source: 'BCRP' });
    expect((writes[0].init?.headers as Record<string, string>).authorization).toBe('Bearer clave-servidor');
  });

  it('si el BCRP falla no escribe nada (se conserva la última guardada)', async () => {
    const f = router({ bcrp: () => new Response('error', { status: 500 }), rest: () => { throw new Error('no debe escribir'); } });
    const res = await handleSyncRequest(get('/api/cron/sync-exchange-rate', { authorization: 'Bearer secreto' }), ENV, f, NOW);
    expect(res.status).toBe(502);
    expect((await res.json()).error).toBe('BCRP_UNAVAILABLE');
  });

  it('comparación del secreto en tiempo constante', () => {
    expect(constantTimeEqual('Bearer secreto', 'Bearer secreto')).toBe(true);
    expect(constantTimeEqual('Bearer secreto', 'Bearer secret0')).toBe(false);
    expect(constantTimeEqual('Bearer secreto', 'Bearer secreto-largo')).toBe(false);
    expect(constantTimeEqual('', 'x')).toBe(false);
  });
});
