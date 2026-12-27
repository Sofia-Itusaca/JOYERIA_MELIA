import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { Button } from '../components/ui/button';
import { ArrowLeft, ShoppingCart, Store, Truck, Check, Pencil, MessageCircle, Lightbulb, MapPin, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { formatPEN, materialLabel } from '../../lib/products';
import { computeTotals } from '../../lib/pricing';
import { usePricing } from '../context/ExchangeRateContext';
import { EmptyState } from '../components/shop/EmptyState';
import { Sheet } from '../components/shop/Sheet';
import { AddressSheet } from '../components/shop/AddressSheet';
import { Popover, PopoverContent, PopoverTrigger } from '../components/ui/popover';
import { cn } from '../components/ui/utils';
import { STORE_WHATSAPP } from '../config/storeContact';
import { buildOrderMessage, normalizeWhatsappNumber, whatsappOrderUrl } from '../../lib/whatsappOrder';

/** Tiempo durante el que un segundo toque no vuelve a abrir WhatsApp (evita pestañas duplicadas). */
const REOPEN_GUARD_MS = 4000;

/**
 * Checkout: 1) resumen del pedido, 2) forma de entrega, 3) envío del resumen por WhatsApp.
 * No hay métodos de pago definidos: el pago se coordina con la tienda en el chat y no se elige aquí.
 * El costo del delivery tampoco se calcula: se avisa que se coordina por WhatsApp.
 * La entrega empieza sin elegir, y Delivery solo queda elegido si la cuenta tiene una dirección.
 * Abrir WhatsApp no registra ni confirma el pedido, y el carrito se conserva.
 * (El registro en Supabase con create_order está en lib/orderApi.ts, pendiente de G2.)
 */
export function CheckoutPage() {
  const { currentUser, cart, cartStatus, refreshCartProducts } = useApp();
  const { fx, rate } = usePricing();
  const navigate = useNavigate();
  const [choice, setChoice] = useState<'pickup' | 'delivery' | null>(null);
  const [showAddress, setShowAddress] = useState(false);
  const [showConfirmData, setShowConfirmData] = useState(false);
  const lastOpenRef = useRef(0);

  const address = currentUser?.address ?? '';
  // Delivery pedido sin dirección: queda pendiente y se completa solo al guardarla.
  const needsAddress = choice === 'delivery' && !address;
  const deliveryMethod = needsAddress ? null : choice;
  const goToLogin = () => navigate('/login', { state: { from: '/checkout' } });

  // Al entrar al checkout se vuelven a leer los productos del carrito (precio y estado vigentes).
  useEffect(() => {
    void refreshCartProducts();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Importes con la cotización única y la misma fórmula que el resto de la tienda.
  const totals = rate === null ? null : computeTotals(cart, rate);
  const storeNumber = normalizeWhatsappNumber(STORE_WHATSAPP);
  const pricesReady = fx.canPurchase && cartStatus === 'ready' && totals !== null;
  const canSubmit = pricesReady && storeNumber !== null && deliveryMethod !== null;

  const askConfirmation = () => {
    if (currentUser) return setShowConfirmData(true);
    toast.error('Debes iniciar sesión para realizar una compra');
    goToLogin();
  };

  const openWhatsApp = () => {
    if (!currentUser) {
      toast.error('Debes iniciar sesión para realizar una compra');
      goToLogin();
      return;
    }
    if (cart.length === 0) {
      toast.error('Tu carrito está vacío.');
      return;
    }
    if (!deliveryMethod) {
      toast.error('Elige una forma de entrega.');
      return;
    }
    if (!pricesReady || !totals) {
      toast.error(fx.notice ?? 'Los precios se están actualizando. Inténtalo en unos segundos.');
      return;
    }
    if (!storeNumber) {
      toast.error('El número de WhatsApp de la tienda aún no está configurado.');
      return;
    }
    const now = Date.now();
    if (now - lastOpenRef.current < REOPEN_GUARD_MS) return;
    lastOpenRef.current = now;

    // Importes calculados aquí (precios releídos y cotización vigente), nunca escritos a mano.
    const message = buildOrderMessage({
      lines: cart.map((item, i) => ({
        name: item.product.name,
        material: item.selectedMaterial,
        size: item.selectedSize ?? null,
        length: item.selectedLength ?? null,
        quantity: item.quantity,
        unitPen: totals.lines[i].unitPen,
        linePen: totals.lines[i].linePen,
      })),
      subtotalPen: totals.subtotalPen,
      totalPen: totals.totalPen,
      deliveryMethod,
      customer: { name: currentUser.name, phone: currentUser.phone, address },
    });
    const url = whatsappOrderUrl(storeNumber, message);
    // Se abre en el mismo toque del usuario (sin esperas) para que el navegador no lo bloquee.
    const win = window.open(url, '_blank');
    if (win) win.opener = null;
    else window.location.href = url;

    setShowConfirmData(false);
    toast.info('Se abrió WhatsApp con el resumen de tu pedido. Envía el mensaje para que la tienda lo confirme. Tu carrito se conserva.');
  };

  if (cart.length === 0) {
    return (
      <div className="mx-auto max-w-lg px-4 py-12">
        <div className="jm-card">
          <EmptyState
            icon={ShoppingCart}
            title="Tu carrito está vacío"
            description="Explora la colección y elige la pieza que más te guste."
            action={
              <Button onClick={() => navigate('/catalogo')}>
                Ir al catálogo
              </Button>
            }
          />
        </div>
      </div>
    );
  }

  const deliveryOptions = [
    {
      value: 'pickup' as const,
      icon: Store,
      title: 'Recojo en tienda',
      text: 'Recoge tu pedido directamente en nuestra tienda.',
    },
    {
      value: 'delivery' as const,
      icon: Truck,
      title: 'Delivery',
      text: 'Recibe tu pedido en la dirección registrada.',
    },
  ];
  const DeliveryIcon = deliveryMethod === 'pickup' ? Store : Truck;

  return (
    <div className="mx-auto max-w-6xl px-4 pb-6 pt-2 sm:pb-10 sm:pt-3 lg:px-8 lg:pt-6">
      <Button
        variant="ghost"
        onClick={() => navigate('/catalogo')}
        className="-ml-2 mb-1 h-9 text-jm-muted-strong sm:mb-2 sm:h-10"
      >
        <ArrowLeft className="size-4" />
        Volver al catálogo
      </Button>

      <h1 className="mb-3 text-xl font-semibold text-jm-text sm:mb-6 sm:text-[1.75rem] md:text-4xl">Finalizar Compra</h1>

      <div className="grid gap-3 sm:gap-5 lg:grid-cols-[1fr_400px] lg:items-start lg:gap-8">
        <div className="space-y-3 sm:space-y-5">
          {/* 1. Resumen del pedido */}
          <section className="jm-card p-3.5 sm:p-5 md:p-6" aria-labelledby="summary-title">
            <div className="mb-3 flex items-center justify-between gap-3 sm:mb-5">
              <h2 id="summary-title" className="text-base font-semibold text-jm-text sm:text-lg">
                Resumen del pedido
              </h2>
              <Button
                size="sm"
                variant="secondary"
                className="h-8 px-3 sm:h-9"
                onClick={() => {
                  navigate('/');
                  setTimeout(() => {
                    window.dispatchEvent(new Event('openCart'));
                  }, 200);
                }}
              >
                <Pencil className="size-3.5" />
                Editar carrito
              </Button>
            </div>

            <ul className="mb-3 space-y-2.5 sm:mb-5 sm:space-y-3">
              {cart.map((item, index) => {
                const selectedMaterialData = item.product.materials.find((m) => m.type === item.selectedMaterial);
                const image = selectedMaterialData?.images[0] || '';
                const line = totals?.lines[index];
                return (
                  <li key={`${item.productId}-${item.selectedMaterial}-${item.selectedSize ?? ''}-${item.selectedLength ?? ''}`} className="flex items-start gap-3">
                    <div className="relative shrink-0">
                      <img src={image} alt={item.product.name} className="size-12 rounded-xl bg-jm-lavender-soft object-cover sm:size-16" />
                      <span className="absolute -right-1.5 -top-1.5 grid size-5 place-items-center rounded-full bg-jm-primary text-[10px] font-semibold text-white ring-2 ring-white tabular">
                        {item.quantity}
                      </span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="line-clamp-2 text-[13px] font-semibold leading-snug text-jm-text sm:truncate sm:text-sm">{item.product.name}</h3>
                      <p className="mt-0.5 text-xs text-jm-muted-strong">
                        {materialLabel(item.selectedMaterial)}
                        {item.selectedSize && ` • Talla ${item.selectedSize}`}
                        {item.selectedLength && ` • ${item.selectedLength}cm`}
                      </p>
                      <p className="mt-0.5 text-xs text-jm-muted-strong tabular">
                        Cantidad: {item.quantity}
                        {line && item.quantity > 1 && ` × ${formatPEN(line.unitPen)}`}
                      </p>
                    </div>
                    <p className="shrink-0 text-[13px] font-semibold text-jm-primary-deep tabular sm:text-sm">
                      {line ? formatPEN(line.linePen) : '—'}
                    </p>
                  </li>
                );
              })}
            </ul>

            <div className="space-y-1.5 border-t border-jm-border pt-3 text-sm sm:space-y-2 sm:pt-4">
              <div className="flex justify-between">
                <span className="text-jm-muted-strong">Subtotal</span>
                <span className="font-medium text-jm-text tabular">{totals ? formatPEN(totals.subtotalPen) : '—'}</span>
              </div>
              <div className="flex items-center justify-between border-t border-jm-border pt-2.5 sm:pt-3">
                <span className="text-sm font-semibold text-jm-text sm:text-base">Total</span>
                <span className="text-lg font-semibold text-jm-primary-deep tabular sm:text-xl">{totals ? formatPEN(totals.totalPen) : '—'}</span>
              </div>
            </div>
          </section>

          {/* 2. Forma de entrega */}
          <section className="jm-card p-3.5 sm:p-5 md:p-6" aria-labelledby="delivery-title">
            <h2 id="delivery-title" className="mb-3 text-base font-semibold text-jm-text sm:mb-5 sm:text-lg">
              Forma de entrega
            </h2>
            <div role="radiogroup" aria-labelledby="delivery-title" className="grid gap-2 sm:gap-3 md:grid-cols-2">
              {deliveryOptions.map((option) => {
                const selected = deliveryMethod === option.value;
                const Icon = option.icon;
                return (
                  <button
                    key={option.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setChoice(option.value)}
                    className={cn(
                      'flex items-start gap-3 rounded-2xl border-2 p-3 text-left transition-[border-color,background-color,box-shadow] duration-200 sm:gap-3.5 sm:p-4',
                      selected ? 'border-jm-primary bg-jm-lavender-soft shadow-jm-sm' : 'border-jm-border bg-white hover:border-jm-accent'
                    )}
                  >
                    <span
                      className={cn(
                        'grid size-9 shrink-0 place-items-center rounded-xl transition-colors sm:size-11',
                        selected ? 'bg-jm-primary text-white' : 'bg-jm-lavender text-jm-primary'
                      )}
                    >
                      <Icon className="size-[18px] sm:size-5" aria-hidden />
                    </span>
                    <span className="flex-1">
                      <span className="block text-sm font-semibold text-jm-text sm:text-base">{option.title}</span>
                      <span className="mt-0.5 block text-xs text-jm-muted-strong sm:text-sm">{option.text}</span>
                    </span>
                    <span
                      aria-hidden
                      className={cn(
                        'mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2 transition-colors',
                        selected ? 'border-jm-primary bg-jm-primary text-white' : 'border-jm-border'
                      )}
                    >
                      {selected && <Check className="size-3" strokeWidth={3} />}
                    </span>
                  </button>
                );
              })}
            </div>
            {choice === 'delivery' && (
              <p role="status" className="mt-3 text-[13px] text-jm-text sm:text-sm">
                El costo del delivery se coordinará por WhatsApp.
              </p>
            )}
            {needsAddress && (
              <div role="status" className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-jm-warning-soft p-3 text-[13px] text-jm-text sm:p-4 sm:text-sm">
                <p className="min-w-0">
                  {currentUser ? 'Para Delivery necesitas una dirección.' : 'Inicia sesión para registrar tu dirección de entrega.'}
                </p>
                {currentUser ? (
                  <Button size="sm" onClick={() => setShowAddress(true)}>
                    <Plus className="size-3.5" />
                    Agregar dirección
                  </Button>
                ) : (
                  <Button size="sm" onClick={goToLogin}>Iniciar sesión</Button>
                )}
              </div>
            )}
            {deliveryMethod === 'delivery' && (
              <div className="mt-3 flex items-start gap-3 rounded-2xl bg-jm-lavender-soft p-3 sm:p-4">
                <MapPin className="mt-0.5 size-[18px] shrink-0 text-jm-primary" aria-hidden />
                <div className="min-w-0 flex-1 break-words text-[13px] sm:text-sm">
                  <p className="text-jm-muted-strong">Se entregará en</p>
                  <p className="font-medium text-jm-text">{address}</p>
                </div>
                <Button size="sm" variant="secondary" className="h-8 px-3 sm:h-9" aria-label="Editar dirección" onClick={() => setShowAddress(true)}>
                  <Pencil className="size-3.5" />
                  Editar
                </Button>
              </div>
            )}
          </section>
        </div>

        {/* 3. Confirmación del pedido por WhatsApp */}
        <aside className="lg:sticky lg:top-24" aria-labelledby="confirm-title">
          <div className="jm-card p-3.5 sm:p-5 md:p-6">
            <div className="mb-2 flex items-center justify-between gap-2 sm:mb-3">
              <h2 id="confirm-title" className="text-base font-semibold text-jm-text sm:text-lg">
                Confirmación del pedido
              </h2>
              <Popover>
                <PopoverTrigger
                  aria-label="Cómo se envía el pedido"
                  title="Cómo se envía el pedido"
                  className="-my-1.5 -mr-1.5 grid size-11 shrink-0 place-items-center rounded-full text-jm-primary transition-colors hover:bg-jm-lavender-soft data-[state=open]:bg-jm-lavender"
                >
                  <Lightbulb className="size-5" aria-hidden />
                </PopoverTrigger>
                <PopoverContent aria-label="Cómo se envía el pedido">
                  Te abriremos WhatsApp con el resumen de tu pedido para que lo envíes a la tienda. El pago se coordina directamente con la tienda por ese chat.
                </PopoverContent>
              </Popover>
            </div>
            <div className="mb-3 flex items-center justify-between sm:mb-5">
              <span className="text-sm font-semibold text-jm-text sm:text-base">Total</span>
              <span className="text-xl font-semibold text-jm-primary-deep tabular sm:text-2xl">{totals ? formatPEN(totals.totalPen) : '—'}</span>
            </div>

            <Button
              size="lg"
              onClick={askConfirmation}
              disabled={!canSubmit}
              className="h-12 w-full text-[15px] sm:h-14 sm:text-base"
            >
              <MessageCircle className="size-5" aria-hidden />
              Enviar pedido por WhatsApp
            </Button>
            {deliveryMethod === null && (
              <p role="status" className="mt-3 rounded-xl bg-jm-lavender-soft px-3.5 py-2.5 text-[13px] text-jm-text">
                {needsAddress ? 'Falta la dirección para Delivery.' : 'Elige una forma de entrega para continuar.'}
              </p>
            )}
            {(fx.notice || cartStatus !== 'ready') && (
              <p role="status" className="mt-3 rounded-xl bg-jm-lavender-soft px-3.5 py-2.5 text-[13px] text-jm-text">
                {fx.notice ?? (cartStatus === 'syncing' ? 'Actualizando precios del carrito…' : 'No se pudieron actualizar los productos del carrito.')}
              </p>
            )}
            {storeNumber === null && (
              <p role="status" className="mt-3 rounded-xl bg-jm-warning-soft px-3.5 py-2.5 text-[13px] text-jm-text">
                El número de WhatsApp de la tienda aún no está configurado. Por ahora no se puede enviar el pedido.
              </p>
            )}
            <p className="mt-2 text-center text-[11px] text-jm-muted-strong sm:mt-3 sm:text-xs">
              El pedido queda confirmado cuando la tienda te responda por WhatsApp.
            </p>
          </div>
        </aside>
      </div>

      {showAddress && currentUser && <AddressSheet onClose={() => setShowAddress(false)} />}

      <Sheet
        open={showConfirmData}
        onOpenChange={setShowConfirmData}
        title="Confirmar datos del pedido"
        description="Revisa tus datos. Al continuar se abrirá WhatsApp con el resumen; el mensaje se envía cuando tú lo confirmes en WhatsApp."
      >
        <dl className="mb-6 divide-y divide-jm-border rounded-2xl border border-jm-border bg-jm-lavender-soft/60 text-sm">
          <div className="flex justify-between gap-4 px-4 py-3">
            <dt className="text-jm-muted-strong">Nombre</dt>
            <dd className="text-right font-medium text-jm-text">{currentUser?.name}</dd>
          </div>
          <div className="flex justify-between gap-4 px-4 py-3">
            <dt className="text-jm-muted-strong">Teléfono</dt>
            <dd className="text-right font-medium text-jm-text">{currentUser?.phone || <span className="font-normal text-jm-muted-strong">Sin registrar</span>}</dd>
          </div>
          <div className="flex justify-between gap-4 px-4 py-3">
            <dt className="text-jm-muted-strong">Forma de entrega</dt>
            <dd className="inline-flex items-center gap-1.5 text-right font-medium text-jm-text">
              <DeliveryIcon className="size-4 text-jm-primary" aria-hidden />
              {deliveryMethod === 'pickup' ? 'Recojo en tienda' : 'Delivery'}
            </dd>
          </div>
          {deliveryMethod === 'delivery' && (
            <div className="flex justify-between gap-4 px-4 py-3">
              <dt className="text-jm-muted-strong">Dirección</dt>
              <dd className="text-right font-medium text-jm-text">
                {address}
              </dd>
            </div>
          )}
          <div className="flex justify-between gap-4 px-4 py-3">
            <dt className="text-jm-muted-strong">Total</dt>
            <dd className="text-right font-semibold text-jm-primary-deep tabular">{totals ? formatPEN(totals.totalPen) : '—'}</dd>
          </div>
        </dl>

        <div className="flex gap-3">
          <Button size="lg" className="flex-1" onClick={openWhatsApp} disabled={!canSubmit}>
            <MessageCircle className="size-5" aria-hidden />
            Abrir WhatsApp
          </Button>
          <Button size="lg" variant="outline" onClick={() => navigate('/perfil?edit=true')}>
            Editar
          </Button>
        </div>
      </Sheet>
    </div>
  );
}
