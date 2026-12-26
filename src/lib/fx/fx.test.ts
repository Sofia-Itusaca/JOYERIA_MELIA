import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { businessDaysBetween, easterSunday, isBusinessDay, limaToday } from './calendar';
import { evaluateFreshness, validateQuote } from './quote';
import { bcrpUrl, fetchLatestBcrpQuote, parseBcrpBody, parseBcrpDate, parseBcrpSeries } from './bcrp';

/** Respuesta REAL del BCRP guardada como evidencia (consulta del 25-12-2026). */
const evidence = JSON.parse(
  readFileSync(resolve(__dirname, '../../../supabase/propuestas/evidencias/G1-bcrp-PD04640PD-consulta-2026-12-25.json'), 'utf8')
) as { respuesta: { periods: Array<{ name: string; values: string[] }> } };

const okFetch = (body: unknown, status = 200) =>
  vi.fn(async () => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })) as unknown as typeof fetch;

const NOW = new Date('2026-12-25T17:00:00.000Z'); // viernes 25-12-2026 (Navidad), 12:00 Lima

describe('Calendario de días hábiles (Perú)', () => {
  it('Pascua y Semana Santa', () => {
    expect(easterSunday(2026)).toBe('2026-04-05');
    expect(easterSunday(2027)).toBe('2027-03-28');
    expect(isBusinessDay('2026-04-02')).toBe(false); // Jueves Santo
    expect(isBusinessDay('2026-04-03')).toBe(false); // Viernes Santo
  });

  it('sábados, domingos y feriados no son hábiles', () => {
    expect(isBusinessDay('2026-12-26')).toBe(false); // sábado
    expect(isBusinessDay('2026-12-27')).toBe(false); // domingo
    for (const d of ['2026-12-08', '2026-12-09', '2026-12-25', '2027-01-01', '2026-07-28', '2026-07-29', '2026-08-30']) {
      expect(isBusinessDay(d)).toBe(false);
    }
    expect(isBusinessDay('2026-12-23')).toBe(true);
  });

  it('cuenta los días hábiles entre dos fechas, sin incluir los extremos', () => {
    expect(businessDaysBetween('2026-12-23', '2026-12-25')).toBe(1); // 24-12 (no laborable decretado: cuenta como hábil)
    expect(businessDaysBetween('2026-12-04', '2026-12-10')).toBe(1); // 7-12; 8 y 9 feriados
  });

  it('fecha de hoy en Lima (UTC−5)', () => {
    expect(limaToday(new Date('2026-12-26T04:59:00Z'))).toBe('2026-12-25');
    expect(limaToday(new Date('2026-12-26T05:00:00Z'))).toBe('2026-12-26');
  });
});

describe('Validación de la cotización', () => {
  const base = { rate: 3.497, date: '2026-12-23', series: 'PD04640PD', source: 'BCRP', fetchedAt: '2026-12-25T00:00:00Z' };
  it('acepta una cotización válida', () => expect(validateQuote(base).ok).toBe(true));
  it.each([
    ['no numérica', { ...base, rate: 'abc' }],
    ['cero', { ...base, rate: 0 }],
    ['negativa', { ...base, rate: -3.5 }],
    ['infinita', { ...base, rate: Infinity }],
    ['fuera de rango', { ...base, rate: 349.7 }],
    ['más de 4 decimales', { ...base, rate: 3.49712 }],
    ['fecha inválida', { ...base, date: '2026-02-30' }],
    ['sin fecha', { ...base, date: undefined }],
    ['otra serie', { ...base, series: 'PD04639PD' }],
    ['sin fecha de consulta', { ...base, fetchedAt: 'ayer' }],
    ['vacía', null],
  ])('rechaza una cotización %s', (_label, input) => {
    expect(validateQuote(input).ok).toBe(false);
  });
});

describe('Antigüedad: fines de semana, feriados y más de 5 días hábiles', () => {
  const at = (iso: string) => new Date(`${iso}T17:00:00Z`);
  it('la cotización del viernes sigue vigente el sábado, el domingo y el lunes', () => {
    for (const day of ['2026-12-19', '2026-12-20', '2026-12-21']) {
      expect(evaluateFreshness({ date: '2026-12-18' }, at(day))).toMatchObject({ missingBusinessDays: 0, blocked: false });
    }
  });

  it('en feriados se conserva la última cotización (8 y 9 de diciembre)', () => {
    expect(evaluateFreshness({ date: '2026-12-07' }, at('2026-12-10'))).toMatchObject({ missingBusinessDays: 0, blocked: false });
  });

  it('5 días hábiles sin cotización: todavía permitido; 6: bloqueado', () => {
    // Última del lunes 14-12. Faltan 15,16,17,18,21 → 5 al llegar el martes 22.
    expect(evaluateFreshness({ date: '2026-12-14' }, at('2026-12-22'))).toMatchObject({ missingBusinessDays: 5, blocked: false });
    expect(evaluateFreshness({ date: '2026-12-14' }, at('2026-12-23'))).toMatchObject({ missingBusinessDays: 6, blocked: true });
  });

  it('una fecha futura se trata como inválida (bloquea)', () => {
    expect(evaluateFreshness({ date: '2026-12-28' }, NOW)).toMatchObject({ blocked: true, future: true });
  });
});

describe('Lectura del BCRP (serie PD04640PD)', () => {
  it('interpreta las fechas del BCRP', () => {
    expect(parseBcrpDate('23.Dic.26')).toBe('2026-12-23');
    expect(parseBcrpDate('02.Ene.27')).toBe('2027-01-02');
    expect(parseBcrpDate('31.Feb.26')).toBeNull();
    expect(parseBcrpDate('2026-12-23')).toBeNull();
  });

  it('la evidencia real: 23.Dic.26 = 3.497 y los feriados vienen como n.d.', () => {
    const points = parseBcrpSeries(evidence.respuesta);
    expect(points.at(-1)).toEqual({ date: '2026-12-23', rate: 3.497 });
    expect(points.find((p) => p.date === '2026-12-24')).toBeUndefined();
    expect(points.find((p) => p.date === '2026-12-08')).toBeUndefined();
  });

  it('pide una ventana de 31 días hasta hoy', () => {
    expect(bcrpUrl('2026-12-25')).toBe('https://estadisticas.bcrp.gob.pe/estadisticas/series/api/PD04640PD/json/2026-11-24/2026-12-25/esp');
  });

  it('devuelve la última cotización publicada aunque hoy sea feriado', async () => {
    const q = await fetchLatestBcrpQuote(okFetch(evidence.respuesta), NOW);
    expect(q).toMatchObject({ rate: 3.497, date: '2026-12-23', series: 'PD04640PD', source: 'BCRP' });
  });

  it('salta valores inválidos y usa la última cotización válida', async () => {
    const body = { periods: [{ name: '22.Dic.26', values: ['3.494'] }, { name: '23.Dic.26', values: ['-1'] }, { name: '24.Dic.26', values: ['abc'] }] };
    expect((await fetchLatestBcrpQuote(okFetch(body), NOW)).date).toBe('2026-12-22');
  });

  it('error si no hay ninguna cotización válida (no inventa valores)', async () => {
    const body = { periods: [{ name: '23.Dic.26', values: ['n.d.'] }, { name: '24.Dic.26', values: ['0'] }] };
    await expect(fetchLatestBcrpQuote(okFetch(body), NOW)).rejects.toThrow(/ninguna cotización válida/);
  });

  it('error de conexión, HTTP 500 y respuesta sin formato', async () => {
    const down = vi.fn(async () => { throw new TypeError('fetch failed'); }) as unknown as typeof fetch;
    await expect(fetchLatestBcrpQuote(down, NOW)).rejects.toThrow('fetch failed');
    await expect(fetchLatestBcrpQuote(okFetch({ error: 'x' }, 500), NOW)).rejects.toThrow(/HTTP 500/);
    await expect(fetchLatestBcrpQuote(okFetch({ foo: 1 }), NOW)).rejects.toThrow(/sin periodos/);
  });

  it('tiempo de espera agotado', async () => {
    const hang = vi.fn((_url: string, init?: RequestInit) =>
      new Promise((_resolve, reject) => init?.signal?.addEventListener('abort', () => reject(Object.assign(new Error('aborted'), { name: 'AbortError' }))))
    ) as unknown as typeof fetch;
    await expect(fetchLatestBcrpQuote(hang, NOW, 20)).rejects.toThrow(/no respondió a tiempo/);
  });
  // Observado el 25-12-2026 con el BCRP real desde Node: página de verificación HTML, o el JSON
  // íntegro seguido de un <script> inyectado.
  const textFetch = (text: string) =>
    vi.fn(async () => new Response(text, { status: 200, headers: { 'content-type': 'text/html; charset=UTF-8' } })) as unknown as typeof fetch;

  it('página HTML de verificación anti-bots: error claro, sin cotización', async () => {
    const challenge = '<!DOCTYPE html>\n<html>\n<head><script src="/x" async></script>\n<title></title>\n</head>\n<body>\n</body>\n</html>';
    await expect(fetchLatestBcrpQuote(textFetch(challenge), NOW)).rejects.toThrow(/página HTML/);
  });

  it('JSON íntegro con HTML añadido al final: se usa solo el JSON', async () => {
    const text = JSON.stringify(evidence.respuesta) + '\n<script src="/x" async></script>';
    expect((await fetchLatestBcrpQuote(textFetch(text), NOW)).rate).toBe(3.497);
    const php = JSON.stringify(evidence.respuesta) + "\n<br />\n<font size='1'><table class='xdebug-error'><tr><td>getBrowser(  )</td></tr></table></font>\n";
    expect((await fetchLatestBcrpQuote(textFetch(php), NOW)).date).toBe('2026-12-23');
  });

  it('respuesta truncada o corrupta: error, nunca un valor parcial', () => {
    expect(() => parseBcrpBody('{"periods":[{"name":"23.Dic.26","values":["3.4')).toThrow(/no es JSON válido/);
    expect(() => parseBcrpBody('{"periods":[]} basura')).toThrow(/no es JSON válido/);
  });
});
