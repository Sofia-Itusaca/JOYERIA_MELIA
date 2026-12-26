import { describe, it, expect } from 'vitest';
import { buildOrderMessage, normalizeWhatsappNumber, whatsappOrderUrl } from './whatsappOrder';
import { STORE_WHATSAPP } from '../app/config/storeContact';

describe('normalizeWhatsappNumber', () => {
  it('acepta números con código de país, con o sin «+» y espacios', () => {
    expect(normalizeWhatsappNumber('+51 987 654 321')).toBe('51987654321');
    expect(normalizeWhatsappNumber('51-987-654-321')).toBe('51987654321');
  });
  it('a un celular peruano de 9 dígitos le antepone 51', () => {
    expect(normalizeWhatsappNumber('987654321')).toBe('51987654321');
  });
  it('rechaza vacíos o números incompletos (no inventa uno)', () => {
    for (const bad of ['', '   ', null, undefined, '12345', '0051987654321x0000000']) expect(normalizeWhatsappNumber(bad)).toBeNull();
  });
  it('el número del dueño sigue PENDIENTE en el proyecto: no hay ninguno configurado', () => {
    expect(STORE_WHATSAPP).toBe('');
    expect(normalizeWhatsappNumber(STORE_WHATSAPP)).toBeNull();
  });
});

describe('buildOrderMessage', () => {
  const base = {
    lines: [
      { name: 'Collar Elena', material: 'gold', length: 45, quantity: 1, unitPen: 699.4, linePen: 699.4 },
      { name: 'Anillo Luna', material: 'silver', size: '7', quantity: 2, unitPen: 299.5, linePen: 599 },
    ],
    subtotalPen: 1298.4,
    shippingPen: 200,
    totalPen: 1498.4,
    deliveryMethod: 'delivery' as const,
  };

  it('sigue la estructura pedida con variantes, cantidades e importes', () => {
    const text = buildOrderMessage({ ...base, customer: { name: 'Ana', phone: '999 111 222', address: '' } });
    expect(text).toBe(
      [
        'Hola, Joyas Meliá. Quiero realizar el siguiente pedido:',
        '',
        'PRODUCTOS:',
        '- Collar Elena',
        '  Material: Oro · Largo 45 cm',
        '  Cantidad: 1',
        '  Precio: S/ 699.40',
        '- Anillo Luna',
        '  Material: Plata · Talla 7',
        '  Cantidad: 2',
        '  Precio unitario: S/ 299.50',
        '  Subtotal: S/ 599.00',
        '',
        'RESUMEN:',
        'Subtotal: S/ 1,298.40',
        'Envío: S/ 200.00',
        'TOTAL: S/ 1,498.40',
        '',
        'ENTREGA:',
        'Delivery',
        'Dirección: por coordinar',
        '',
        'DATOS DE CONTACTO:',
        'Nombre: Ana',
        'Teléfono: 999 111 222',
        '',
        'Quedo atento/a a las indicaciones para realizar el pago. Gracias.',
      ].join('\n')
    );
  });

  it('envío gratis en delivery, y en recojo no hay envío ni dirección', () => {
    expect(buildOrderMessage({ ...base, shippingPen: 0, totalPen: 1298.4 })).toContain('Envío: Gratis');
    const pickup = buildOrderMessage({ ...base, deliveryMethod: 'pickup', shippingPen: 0, totalPen: 1298.4, customer: { address: 'Av. X' } });
    expect(pickup).toContain('Envío: No aplica (recojo en tienda)');
    expect(pickup).toContain('ENTREGA:\nRecojo en tienda');
    expect(pickup).not.toContain('Dirección');
  });

  it('incluye la dirección solo cuando existe', () => {
    expect(buildOrderMessage({ ...base, customer: { address: 'Calle 123, Lima' } })).toContain('Dirección: Calle 123, Lima');
  });

  it('no menciona métodos de pago ni da el pedido por confirmado', () => {
    const text = buildOrderMessage(base);
    expect(text).not.toMatch(/efectivo|tarjeta|confirmado|pagado/i);
  });
});

describe('whatsappOrderUrl', () => {
  it('codifica el texto completo (saltos de línea, tildes, «/», «&»)', () => {
    const url = whatsappOrderUrl('51987654321', 'Hola & adiós\nS/ 1,298.40 · Meliá');
    expect(url).toBe('https://wa.me/51987654321?text=Hola%20%26%20adi%C3%B3s%0AS%2F%201%2C298.40%20%C2%B7%20Meli%C3%A1');
    expect(new URL(url).searchParams.get('text')).toBe('Hola & adiós\nS/ 1,298.40 · Meliá');
  });
});
