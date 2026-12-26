import type { ReactNode } from 'react';
import { ExchangeRateProvider } from '../app/context/ExchangeRateContext';
import type { FxQuote } from '../lib/fx/quote';

/**
 * Solo pruebas: cotización con la forma que devuelve GET /api/exchange-rate.
 * Por defecto, la cotización de referencia verificada (BCRP 23-12-2026 = 3.497).
 */
export function testQuote(rate = 3.497, date = '2026-12-23'): FxQuote {
  return { rate, date, series: 'PD04640PD', source: 'BCRP', fetchedAt: `${date}T23:00:00.000Z` };
}

/** «Hoy» fijo para las pruebas: viernes 25-12-2026, 12:00 en Lima. */
export const TEST_NOW = new Date('2026-12-25T17:00:00.000Z');

export function FxTestProvider({
  children,
  quote = testQuote(),
  fail = false,
  now = TEST_NOW,
}: {
  children: ReactNode;
  quote?: unknown;
  fail?: boolean;
  now?: Date;
}) {
  const loader = () => (fail ? Promise.reject(new Error('sin conexión')) : Promise.resolve({ quote }));
  return (
    <ExchangeRateProvider loader={loader} now={() => now}>
      {children}
    </ExchangeRateProvider>
  );
}
