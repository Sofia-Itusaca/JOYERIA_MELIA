import { describe, expect, it } from 'vitest';
import {
  mapEmailRequestError, mapSignUpError, mapUpdatePasswordError, validateEmail, validateName, validatePassword, validateRepeat,
} from './authForms';

describe('Validación de los formularios de cuenta', () => {
  it('nombre: obligatorio y con longitud razonable', () => {
    expect(validateName('   ')).toMatch(/Escribe tu nombre/);
    expect(validateName('a'.repeat(81))).toMatch(/80/);
    expect(validateName(' Lucía Ñandú ')).toBeNull();
  });

  it.each(['', 'ana', 'ana@', 'ana@correo', 'a b@correo.com', '@correo.com', 'ana@correo..com'])('rechaza el correo «%s»', (email) => {
    expect(validateEmail(email)).not.toBeNull();
  });

  it.each(['ana@correo.com', ' ana.r+tienda@sub.correo.pe '])('acepta el correo «%s»', (email) => {
    expect(validateEmail(email)).toBeNull();
  });

  it.each([
    ['', /Escribe/], ['abc123', /al menos 8/], ['solamenteletras', /letra y un número/], ['1234567890', /letra y un número/],
    ['ñ1'.repeat(30), /demasiado larga/],
  ])('contraseña «%s» no válida', (password, message) => {
    expect(validatePassword(password)).toMatch(message);
  });

  it('acepta una contraseña válida y exige que coincidan', () => {
    expect(validatePassword('señal2026')).toBeNull();
    expect(validateRepeat('señal2026', '')).toMatch(/Repite/);
    expect(validateRepeat('señal2026', 'señal2025')).toMatch(/no coinciden/);
    expect(validateRepeat('señal2026', 'señal2026')).toBeNull();
  });
});

describe('Mensajes de error (sin detalles internos)', () => {
  it('registro', () => {
    expect(mapSignUpError({ code: 'signup_disabled', status: 422 })).toMatch(/no está habilitado/);
    expect(mapSignUpError({ code: 'email_address_not_authorized', status: 400 })).toMatch(/no podemos enviar/);
    expect(mapSignUpError({ code: 'over_email_send_rate_limit', status: 429 })).toMatch(/Demasiados intentos/);
    expect(mapSignUpError({ code: 'unexpected_failure', status: 500, message: 'smtp: detalle interno' })).not.toMatch(/smtp|interno/);
  });

  it('peticiones de correo: los fallos que delatarían una cuenta quedan neutrales', () => {
    for (const e of [
      { code: 'over_email_send_rate_limit', status: 429 }, { code: 'email_address_not_authorized', status: 400 },
      { code: 'user_not_found', status: 404 }, { code: 'unexpected_failure', status: 500 },
    ]) expect(mapEmailRequestError(e)).toBeNull();
    expect(mapEmailRequestError({ name: 'AuthRetryableFetchError', status: 0 })).toMatch(/conectar/);
    expect(mapEmailRequestError({ code: 'over_request_rate_limit', status: 429 })).toMatch(/Demasiados/);
  });

  it('cambio de contraseña: distingue la sesión caducada', () => {
    expect(mapUpdatePasswordError({ name: 'AuthSessionMissingError', status: 400 }).expired).toBe(true);
    expect(mapUpdatePasswordError({ code: 'same_password', status: 422 })).toEqual({ message: expect.stringMatching(/distinta/), expired: false });
  });
});
