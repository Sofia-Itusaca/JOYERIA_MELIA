import { formatPEN, materialLabel } from './products';

/**
 * Pedido por WhatsApp: arma el texto con los importes que calcula la aplicación
 * (computeTotals con la cotización vigente) y el enlace https://wa.me/<número>?text=…
 * Abrir el enlace NO envía nada: el cliente debe pulsar «Enviar» en WhatsApp.
 */

/** Deja solo dígitos con código de país. Celular peruano de 9 dígitos → se antepone 51. */
export function normalizeWhatsappNumber(raw: string | null | undefined): string | null {
  const digits = (raw ?? '').replace(/\D/g, '');
  if (/^9\d{8}$/.test(digits)) return `51${digits}`;
  if (/^[1-9]\d{9,14}$/.test(digits)) return digits;
  return null;
}

export type WhatsappOrderLine = {
  name: string;
  material?: string | null;
  size?: string | null;
  length?: number | null;
  quantity: number;
  unitPen: number;
  linePen: number;
};

export type WhatsappOrder = {
  lines: WhatsappOrderLine[];
  subtotalPen: number;
  shippingPen: number;
  totalPen: number;
  deliveryMethod: 'pickup' | 'delivery';
  customer?: { name?: string | null; phone?: string | null; address?: string | null };
};

// Intl usa un espacio duro tras «S/»; en el chat se lee igual con un espacio normal.
const pen = (n: number) => formatPEN(n).replace(/\u00a0/g, ' ');

export function buildOrderMessage(order: WhatsappOrder): string {
  const out: string[] = ['Hola, Joyas Meliá. Quiero realizar el siguiente pedido:', '', 'PRODUCTOS:'];
  for (const l of order.lines) {
    out.push(`- ${l.name.trim()}`);
    const variant = [
      l.material ? `Material: ${materialLabel(l.material)}` : null,
      l.size ? `Talla ${l.size}` : null,
      l.length ? `Largo ${l.length} cm` : null,
    ].filter(Boolean);
    if (variant.length) out.push(`  ${variant.join(' · ')}`);
    out.push(`  Cantidad: ${l.quantity}`);
    if (l.quantity > 1) {
      out.push(`  Precio unitario: ${pen(l.unitPen)}`, `  Subtotal: ${pen(l.linePen)}`);
    } else {
      out.push(`  Precio: ${pen(l.linePen)}`);
    }
  }
  const shipping =
    order.deliveryMethod === 'pickup' ? 'No aplica (recojo en tienda)' : order.shippingPen === 0 ? 'Gratis' : pen(order.shippingPen);
  out.push('', 'RESUMEN:', `Subtotal: ${pen(order.subtotalPen)}`, `Envío: ${shipping}`, `TOTAL: ${pen(order.totalPen)}`);

  out.push('', 'ENTREGA:', order.deliveryMethod === 'pickup' ? 'Recojo en tienda' : 'Delivery');
  const address = order.customer?.address?.trim();
  if (order.deliveryMethod === 'delivery') out.push(`Dirección: ${address || 'por coordinar'}`);

  const name = order.customer?.name?.trim();
  const phone = order.customer?.phone?.trim();
  if (name || phone) {
    out.push('', 'DATOS DE CONTACTO:');
    if (name) out.push(`Nombre: ${name}`);
    if (phone) out.push(`Teléfono: ${phone}`);
  }
  out.push('', 'Quedo atento/a a las indicaciones para realizar el pago. Gracias.');
  return out.join('\n');
}

export function whatsappOrderUrl(number: string, message: string): string {
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`;
}
