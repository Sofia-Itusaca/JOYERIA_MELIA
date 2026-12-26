/**
 * Calendario de días hábiles de Perú para evaluar la antigüedad de la cotización.
 *
 * Feriados nacionales (Ley 31788 y anteriores): 1 ene, Jueves y Viernes Santo, 1 may,
 * 7 jun, 29 jun, 23 jul, 28 y 29 jul, 6 ago, 30 ago, 8 oct, 1 nov, 8 dic, 9 dic y 25 dic.
 *
 * Los «días no laborables» que el Gobierno decreta cada año (p. ej. el 24-12) NO están
 * en la lista: cuentan aquí como hábiles. Eso solo hace que el bloqueo por cotización
 * antigua llegue antes, nunca después, así que es la opción segura.
 *
 * Todas las fechas son cadenas ISO `AAAA-MM-DD` en la hora de Lima (UTC−5, sin horario de verano).
 */

const FIXED_HOLIDAYS = [
  '01-01', '05-01', '06-07', '06-29', '07-23', '07-28', '07-29',
  '08-06', '08-30', '10-08', '11-01', '12-08', '12-09', '12-25',
];

const pad = (n: number) => String(n).padStart(2, '0');

/** Domingo de Pascua (algoritmo de Meeus/Jones/Butcher, calendario gregoriano). */
export function easterSunday(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${pad(month)}-${pad(day)}`;
}

/** Suma días a una fecha ISO (sin depender de la zona horaria del equipo). */
export function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + days));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

const holidayCache = new Map<number, Set<string>>();

export function peruHolidays(year: number): Set<string> {
  let set = holidayCache.get(year);
  if (!set) {
    const easter = easterSunday(year);
    set = new Set([...FIXED_HOLIDAYS.map((md) => `${year}-${md}`), addDays(easter, -3), addDays(easter, -2)]);
    holidayCache.set(year, set);
  }
  return set;
}

export function isValidIsoDate(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  return addDays(iso, 0) === iso;
}

/** 0 = domingo … 6 = sábado. */
export function weekday(iso: string): number {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function isBusinessDay(iso: string): boolean {
  const wd = weekday(iso);
  if (wd === 0 || wd === 6) return false;
  return !peruHolidays(Number(iso.slice(0, 4))).has(iso);
}

/**
 * Días hábiles estrictamente entre `from` y `to` (ninguno de los dos extremos cuenta).
 * El día de hoy no cuenta: la cotización del día todavía puede publicarse.
 */
export function businessDaysBetween(from: string, to: string): number {
  let count = 0;
  for (let d = addDays(from, 1); d < to; d = addDays(d, 1)) {
    if (isBusinessDay(d)) count += 1;
  }
  return count;
}

/** Fecha de hoy en Lima (UTC−5). */
export function limaToday(now: Date = new Date()): string {
  const t = new Date(now.getTime() - 5 * 60 * 60 * 1000);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}
