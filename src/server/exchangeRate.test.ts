import { describe, it, expect, vi } from 'vitest';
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

describe('GET /api/exchange-rate', () => {
  it('prefiere la cotización guardada (la misma que usará create_order)', async () => {
    const f = router({ rest: () => json([{ rate: '3.4810', rate_date: '2026-12-21', fetched_at: '2026-12-22T01:00:00Z', source: 'BCRP' }]) });
    const res = await handleExchangeRateRequest(get(), ENV, f, NOW);
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toMatchObject({ origin: 'almacenada', quote: { rate: 3.481, date: '2026-12-21', series: 'PD04640PD' } });
    expect(res.headers.get('cache-control')).toContain('s-maxage=3600');
    expect(f.mock.calls.some(([u]: [string]) => String(u).includes('bcrp'))).toBe(false);
  });

  it('sin tabla todavía (migración no aplicada): consulta al BCRP desde el servidor', async () => {
    const f = router({ rest: () => json({ code: 'PGRST205' }, 404), bcrp: () => json(BCRP_BODY) });
    const body = await (await handleExchangeRateRequest(get(), ENV, f, NOW)).json();
    expect(body).toMatchObject({ origin: 'bcrp-directo', quote: { rate: 3.497, date: '2026-12-23' } });
  });

  it('una fila guardada inválida se ignora', async () => {
    const f = router({ rest: () => json([{ rate: '-1', rate_date: '2026-12-21', fetched_at: '2026-12-22T01:00:00Z', source: 'BCRP' }]), bcrp: () => json(BCRP_BODY) });
    expect((await (await handleExchangeRateRequest(get(), ENV, f, NOW)).json()).origin).toBe('bcrp-directo');
  });

  it('BCRP caído y sin cotización guardada: 503, sin valor inventado', async () => {
    const f = router({ bcrp: () => { throw new TypeError('fetch failed'); } });
    const res = await handleExchangeRateRequest(get(), ENV, f, NOW);
    expect(res.status).toBe(503);
    const body = await res.json();
    expect(body.error).toBe('FX_UNAVAILABLE');
    expect(JSON.stringify(body)).not.toMatch(/3\.8/);
    expect(res.headers.get('cache-control')).toBe('no-store');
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
