import { envFromProcess, handleExchangeRateRequest } from '../src/server/exchangeRate.js';

/**
 * GET /api/exchange-rate — cotización oficial USD/PEN (BCRP, serie PD04640PD).
 * Función de Vercel (firma web estándar). Solo lectura; no requiere secretos.
 */
export function GET(request: Request): Promise<Response> {
  return handleExchangeRateRequest(request, envFromProcess(process.env));
}
