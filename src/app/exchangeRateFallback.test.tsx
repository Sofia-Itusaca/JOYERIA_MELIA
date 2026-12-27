import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { createSupabaseMock } from '../test/mockSupabase';
import { createProductsBackend, sampleRow } from '../test/fakeProductsBackend';
import { TEST_NOW } from '../test/fx';
import { handleExchangeRateRequest } from '../server/exchangeRate';

/**
 * Primera visita (sin nada guardado en el navegador) con el BCRP caído: la aplicación COMPLETA
 * contra el servicio real de /api/exchange-rate. Solo se simulan el BCRP y Supabase.
 */
const h = vi.hoisted(() => ({ client: null as unknown }));
vi.mock('../lib/supabase', () => ({
  get supabase() {
    return h.client;
  },
}));

import App from './App';
import { router } from './routes';

const ENV = { supabaseUrl: 'https://proyecto.supabase.test', supabaseReadKey: 'publica', supabaseServiceKey: 'servidor' };
let stored: unknown[];

beforeEach(async () => {
  localStorage.clear();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(TEST_NOW);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  const upstream = (async (url: RequestInfo | URL) =>
    String(url).startsWith(ENV.supabaseUrl) ? new Response(JSON.stringify(stored)) : new Response('', { status: 503 })) as typeof fetch;
  vi.stubGlobal('fetch', vi.fn(async () => handleExchangeRateRequest(new Request('https://tienda.test/api/exchange-rate'), ENV, upstream, TEST_NOW)));
  const auth = createSupabaseMock();
  const products = createProductsBackend();
  products.state.rows = [sampleRow({ id: 'a1', name: 'Anillo Aurora', category: 'rings', price: 349.7, size: null })];
  h.client = {
    auth: auth.client.auth,
    storage: products.client.storage,
    rpc: auth.client.rpc,
    from: (table: string) => (table === 'products' ? products.client.from(table) : auth.client.from(table)),
  };
  await act(() => router.navigate('/catalogo'));
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

it('I/H. con respaldo guardado el catálogo muestra precios con esa cotización y permite comprar', async () => {
  stored = [{ rate: '3.5000', rate_date: '2026-12-22', fetched_at: '2026-12-23T01:00:00Z', source: 'BCRP' }];
  render(<App />);
  await screen.findAllByText('Anillo Aurora');
  // S/ 349.70 a 3.497 = US$ 100 → S/ 350.00 a 3.5: misma fórmula de siempre.
  expect((await screen.findAllByText(/S\/\s?350\.00/)).length).toBeGreaterThan(0);
  expect(screen.queryByText(/compras están pausadas/i)).not.toBeInTheDocument();
});

it('G. con un respaldo de más de 5 días hábiles las compras se pausan y se indica la fecha', async () => {
  stored = [{ rate: '3.5000', rate_date: '2026-12-01', fetched_at: '2026-12-02T01:00:00Z', source: 'BCRP' }];
  render(<App />);
  expect((await screen.findAllByText(/01\/12\/2026.*compras están pausadas/i)).length).toBeGreaterThan(0);
});

it('E. sin respaldo no se inventan precios y las compras se pausan', async () => {
  stored = [];
  render(<App />);
  await screen.findAllByText('Anillo Aurora');
  expect((await screen.findAllByText(/compras están pausadas/i)).length).toBeGreaterThan(0);
  expect(screen.queryByText(/S\/\s?\d/)).not.toBeInTheDocument();
});
