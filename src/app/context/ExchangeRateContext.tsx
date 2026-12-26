import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { evaluateFreshness, MAX_STALE_BUSINESS_DAYS, validateQuote, type FxQuote } from '../../lib/fx/quote';
import { baseUsd, salePen } from '../../lib/pricing';
import type { Product } from '../types';

/**
 * Punto ÚNICO de acceso a la cotización USD/PEN en el navegador.
 *
 * - La cotización viene del servidor (GET /api/exchange-rate), nunca del BCRP directamente.
 * - Se guarda la última cotización REAL recibida (con su fecha) para usarla si el servidor
 *   no responde. No existe ningún valor inventado de respaldo.
 * - Si pasan más de 5 días hábiles sin cotización nueva, o no hay ninguna, se bloquean las
 *   compras (`canPurchase = false`).
 */

export type FxStatus = 'loading' | 'ok' | 'blocked' | 'unavailable';
export type FxOrigin = 'servidor' | 'ultima-guardada';

export type FxState = {
  status: FxStatus;
  quote: FxQuote | null;
  origin: FxOrigin | null;
  missingBusinessDays: number;
  /** Mensaje para la interfaz cuando la cotización no está al día o falta. */
  notice: string | null;
  canPurchase: boolean;
  refresh: () => Promise<void>;
};

const STORAGE_KEY = 'joyasMelia.fx.v1';
/** Se vuelve a preguntar al servidor como mucho cada 6 horas (la cotización cambia una vez al día). */
const RECHECK_MS = 6 * 60 * 60 * 1000;

type Stored = { quote: FxQuote; checkedAt: string };

function readStored(): Stored | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<Stored>;
    const checked = validateQuote(parsed.quote);
    if (!checked.ok || typeof parsed.checkedAt !== 'string' || Number.isNaN(Date.parse(parsed.checkedAt))) return null;
    return { quote: checked.quote, checkedAt: parsed.checkedAt };
  } catch {
    return null;
  }
}

function writeStored(value: Stored) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {
    // Sin almacenamiento disponible: la cotización sigue en memoria.
  }
}

export async function defaultLoader(): Promise<unknown> {
  const res = await fetch('/api/exchange-rate', { headers: { accept: 'application/json' } });
  if (!res.ok) throw new Error(`El servicio de tipo de cambio respondió HTTP ${res.status}.`);
  return res.json();
}

const formatDate = (iso: string) => {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
};

function stateFrom(quote: FxQuote | null, origin: FxOrigin | null, now: Date, failure?: string): Omit<FxState, 'refresh'> {
  if (!quote) {
    if (failure) console.warn('[tipo de cambio]', failure);
    return {
      status: 'unavailable',
      quote: null,
      origin: null,
      missingBusinessDays: 0,
      // El motivo técnico (`failure`) no se muestra al cliente; queda en la consola para diagnóstico.
      notice: 'No hay una cotización oficial disponible. Las compras están pausadas temporalmente.',
      canPurchase: false,
    };
  }
  const fresh = evaluateFreshness(quote, now);
  if (fresh.blocked) {
    return {
      status: 'blocked',
      quote,
      origin,
      missingBusinessDays: fresh.missingBusinessDays,
      notice: fresh.future
        ? 'La cotización recibida tiene una fecha posterior a hoy. Las compras están pausadas.'
        : `La última cotización oficial es del ${formatDate(quote.date)} (más de ${MAX_STALE_BUSINESS_DAYS} días hábiles). Las compras están pausadas hasta recibir una nueva.`,
      canPurchase: false,
    };
  }
  return {
    status: 'ok',
    quote,
    origin,
    missingBusinessDays: fresh.missingBusinessDays,
    notice: origin === 'ultima-guardada' ? `No se pudo actualizar el tipo de cambio: se usa la última cotización oficial del ${formatDate(quote.date)}.` : null,
    canPurchase: true,
  };
}

const UNAVAILABLE: FxState = {
  ...stateFrom(null, null, new Date()),
  refresh: async () => undefined,
};

const ExchangeRateContext = createContext<FxState>(UNAVAILABLE);

type ProviderProps = {
  children: ReactNode;
  /** Inyectable en pruebas. Por defecto, GET /api/exchange-rate. */
  loader?: () => Promise<unknown>;
  now?: () => Date;
};

const systemNow = () => new Date();

export function ExchangeRateProvider({ children, loader = defaultLoader, now = systemNow }: ProviderProps) {
  const [state, setState] = useState<Omit<FxState, 'refresh'>>(() => ({ ...stateFrom(null, null, now()), status: 'loading', notice: null }));

  // Referencias estables: si quien usa el proveedor pasa funciones nuevas en cada render,
  // la carga NO se repite (evita un bucle de peticiones y renders).
  const loaderRef = useRef(loader);
  const nowRef = useRef(now);
  loaderRef.current = loader;
  nowRef.current = now;

  const load = useCallback(
    async (force: boolean) => {
      const loader = loaderRef.current;
      const stored = readStored();
      const current = nowRef.current();
      if (!force && stored && current.getTime() - Date.parse(stored.checkedAt) < RECHECK_MS) {
        setState(stateFrom(stored.quote, 'servidor', current));
        return;
      }
      try {
        const body = (await loader()) as { quote?: unknown };
        const checked = validateQuote(body?.quote);
        if (!checked.ok) throw new Error(checked.reason);
        writeStored({ quote: checked.quote, checkedAt: current.toISOString() });
        setState(stateFrom(checked.quote, 'servidor', current));
      } catch (e) {
        const reason = e instanceof Error ? e.message : 'error desconocido';
        setState(stored ? stateFrom(stored.quote, 'ultima-guardada', current) : stateFrom(null, null, current, reason));
      }
    },
    []
  );

  useEffect(() => {
    void load(false);
  }, [load]);

  const refresh = useCallback(() => load(true), [load]);
  const value = useMemo(() => ({ ...state, refresh }), [state, refresh]);
  return <ExchangeRateContext.Provider value={value}>{children}</ExchangeRateContext.Provider>;
}

export function useExchangeRate(): FxState {
  return useContext(ExchangeRateContext);
}

export type PriceInfo = { pen: number | null; usd: number };

/** Precio de un producto con la cotización vigente (pen = null si no hay cotización). */
export function usePricing() {
  const fx = useExchangeRate();
  const rate = fx.quote && fx.status !== 'loading' ? fx.quote.rate : null;
  const priceOf = useCallback(
    (product: Pick<Product, 'price' | 'priceUsd'>): PriceInfo => ({
      pen: rate === null ? null : salePen(product, rate),
      usd: baseUsd(product),
    }),
    [rate]
  );
  return { fx, rate, priceOf };
}
