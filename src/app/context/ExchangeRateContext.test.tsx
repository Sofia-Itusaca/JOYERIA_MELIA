import { describe, it, expect } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { ExchangeRateProvider, usePricing } from './ExchangeRateContext';
import { testQuote, TEST_NOW } from '../../test/fx';

function Probe() {
  const { fx, priceOf } = usePricing();
  const p = priceOf({ price: 3299 });
  return (
    <div>
      <span data-testid="status">{fx.status}</span>
      <span data-testid="origin">{fx.origin ?? '-'}</span>
      <span data-testid="buy">{String(fx.canPurchase)}</span>
      <span data-testid="pen">{p.pen === null ? 'null' : p.pen.toFixed(2)}</span>
      <span data-testid="notice">{fx.notice ?? ''}</span>
    </div>
  );
}

const renderWith = (loader: () => Promise<unknown>, now: Date = TEST_NOW) =>
  render(
    <ExchangeRateProvider loader={loader} now={() => now}>
      <Probe />
    </ExchangeRateProvider>
  );
const text = (id: string) => screen.getByTestId(id).textContent;

describe('ExchangeRateProvider (punto único de acceso)', () => {
  it('cotización vigente: precios y compras habilitados', async () => {
    renderWith(async () => ({ quote: testQuote(3.6, '2026-12-23') }));
    await waitFor(() => expect(text('status')).toBe('ok'));
    expect(text('pen')).toBe('3396.17');
    expect(text('buy')).toBe('true');
  });

  it('mientras carga no hay precio (nunca un valor provisional)', () => {
    renderWith(() => new Promise(() => undefined));
    expect(text('status')).toBe('loading');
    expect(text('pen')).toBe('null');
    expect(text('buy')).toBe('false');
  });

  it('fallo de conexión sin cotización previa: sin precio y compras pausadas (sin 3.8)', async () => {
    renderWith(async () => { throw new Error('sin conexión'); });
    await waitFor(() => expect(text('status')).toBe('unavailable'));
    expect(text('pen')).toBe('null');
    expect(text('buy')).toBe('false');
    expect(text('notice')).toMatch(/pausadas/);
  });

  it('fallo de conexión con una cotización real guardada: la usa e informa su fecha', async () => {
    const first = renderWith(async () => ({ quote: testQuote(3.497, '2026-12-23') }));
    await waitFor(() => expect(text('status')).toBe('ok'));
    first.unmount();
    // 7 horas después (pasa el intervalo de 6 h) el servidor no responde.
    renderWith(async () => { throw new Error('sin conexión'); }, new Date(TEST_NOW.getTime() + 7 * 3600_000));
    await waitFor(() => expect(text('origin')).toBe('ultima-guardada'));
    expect(text('pen')).toBe('3299.00');
    expect(text('buy')).toBe('true');
    expect(text('notice')).toMatch(/23\/12\/2026/);
  });

  it('respuesta inválida del servidor: no se usa', async () => {
    renderWith(async () => ({ quote: { ...testQuote(), rate: 'abc' } }));
    await waitFor(() => expect(text('status')).toBe('unavailable'));
    expect(text('pen')).toBe('null');
  });

  it('cotización del viernes un domingo: vigente', async () => {
    renderWith(async () => ({ quote: testQuote(3.478, '2026-12-18') }), new Date('2026-12-20T17:00:00Z'));
    await waitFor(() => expect(text('status')).toBe('ok'));
  });

  it('más de 5 días hábiles sin cotización nueva: precios visibles, compras bloqueadas', async () => {
    renderWith(async () => ({ quote: testQuote(3.474, '2026-12-14') }), new Date('2026-12-23T17:00:00Z'));
    await waitFor(() => expect(text('status')).toBe('blocked'));
    expect(text('buy')).toBe('false');
    expect(text('notice')).toMatch(/14\/12\/2026/);
  });

  it('regresión: con los valores por defecto (como en App.tsx) y el servicio caído, consulta UNA vez (sin bucle)', async () => {
    let calls = 0;
    const loader = async () => { calls += 1; throw new Error('HTTP 503'); };
    render(
      <ExchangeRateProvider loader={loader}>
        <Probe />
      </ExchangeRateProvider>
    );
    await waitFor(() => expect(text('status')).toBe('unavailable'));
    await new Promise((r) => setTimeout(r, 300));
    expect(calls).toBe(1);
  });

  it('no repite la consulta antes de 6 horas (evita consultas innecesarias)', async () => {
    let calls = 0;
    const loader = async () => { calls += 1; return { quote: testQuote() }; };
    const a = renderWith(loader);
    await waitFor(() => expect(text('status')).toBe('ok'));
    a.unmount();
    renderWith(loader, new Date(TEST_NOW.getTime() + 2 * 3600_000));
    await waitFor(() => expect(text('status')).toBe('ok'));
    expect(calls).toBe(1);
  });
});
