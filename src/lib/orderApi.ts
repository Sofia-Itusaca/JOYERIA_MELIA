import { supabase } from './supabase';

/**
 * Registro de pedidos en Supabase mediante la RPC create_order (propuesta G2, NO aplicada:
 * hoy la función no existe en producción y la llamada responde PGRST202).
 *
 * Se conserva la lógica y sus pruebas que antes vivían en CheckoutPage, pero el checkout ya
 * NO la llama: el pedido se envía por WhatsApp. Cuando se aplique G2 podrá registrarse el
 * pedido antes de abrir WhatsApp (ver OPTIMIZACION-MOVIL-PERFIL-CHECKOUT-WHATSAPP.md, §8).
 *
 * El navegador no envía precios: solo productos, cantidades y opciones, más el total
 * esperado y la fecha de la cotización para que el servidor rechace diferencias.
 */
export type OrderItemInput = {
  productId: string;
  quantity: number;
  selectedMaterial: string;
  selectedSize?: string;
  selectedLength?: number;
};

export type RegisterOrderResult =
  | { ok: true; total: number | null }
  | { ok: false; reason: 'not_enabled' | 'price_changed' | 'fx_unavailable' | 'unavailable' | 'error'; message: string };

export async function registerOrder(input: {
  items: OrderItemInput[];
  deliveryMethod: 'pickup' | 'delivery';
  idempotencyKey: string;
  expectedTotal: number;
  expectedRateDate: string;
}): Promise<RegisterOrderResult> {
  try {
    const { data, error } = await supabase.rpc('create_order', {
      p_items: input.items.map((item) => ({
        product_id: item.productId,
        quantity: item.quantity,
        material: item.selectedMaterial || null,
        size: item.selectedSize ?? null,
        length: item.selectedLength ?? null,
      })),
      p_delivery_method: input.deliveryMethod,
      p_idempotency_key: input.idempotencyKey,
      p_expected_total: input.expectedTotal,
      p_expected_rate_date: input.expectedRateDate,
    });
    if (error) {
      const code = `${error.code ?? ''} ${error.message ?? ''}`;
      if (/PGRST202/.test(code) || (/create_order/.test(code) && /not find|no existe|does not exist/i.test(code))) {
        return { ok: false, reason: 'not_enabled', message: 'El registro de pedidos aún no está habilitado en el servidor. Tu carrito se conserva.' };
      }
      if (/PRICE_CHANGED|FX_RATE_CHANGED/.test(code)) {
        return { ok: false, reason: 'price_changed', message: 'Los precios se actualizaron con la cotización oficial vigente. Revisa el total y vuelve a confirmar.' };
      }
      if (/FX_RATE_STALE|FX_RATE_MISSING/.test(code)) {
        return { ok: false, reason: 'fx_unavailable', message: 'No hay una cotización oficial vigente. Las compras están pausadas temporalmente.' };
      }
      if (/OUT_OF_STOCK|PRODUCT_UNAVAILABLE/.test(code)) {
        return { ok: false, reason: 'unavailable', message: 'Uno de los productos ya no está disponible en la cantidad elegida.' };
      }
      return { ok: false, reason: 'error', message: 'No se pudo crear el pedido' };
    }
    const confirmed = Array.isArray(data) ? data[0] : data;
    const total = confirmed && confirmed.order_total !== undefined ? Number(confirmed.order_total) : null;
    return { ok: true, total };
  } catch {
    return { ok: false, reason: 'error', message: 'Ocurrió un error al procesar el pedido' };
  }
}
