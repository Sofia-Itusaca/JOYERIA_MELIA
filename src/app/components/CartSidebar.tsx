import { X, Minus, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Button } from './ui/button';
import { useNavigate, useLocation } from 'react-router-dom';
import { useEffect } from "react";
import { useState } from "react";
import { materialLabel } from '../../lib/products';
import { PriceTag } from './shop/PriceTag';
import { OptionChip } from './shop/OptionChip';
import { EmptyState } from './shop/EmptyState';
import { Sheet } from './shop/Sheet';
import { usePricing } from '../context/ExchangeRateContext';
import { computeTotals, round2 } from '../../lib/pricing';

export function CartSidebar() {
  const [showOptions, setShowOptions] = useState(false);
  const [selectedItem, setSelectedItem] = useState<any>(null);
  const [selectedMaterial, setSelectedMaterial] = useState("");
  const [selectedSize, setSelectedSize] = useState("");
  const [selectedLength, setSelectedLength] = useState<number | undefined>(undefined);

  const { cart, isCartOpen, closeCart, updateCartQuantity, removeFromCart, toggleCart, addToCart } = useApp();
  // Precios vigentes: misma cotización y misma fórmula que catálogo, ficha y checkout.
  const { rate, priceOf } = usePricing();

  useEffect(() => {
  const handleOpenCart = () => {
    toggleCart();
  };

  window.addEventListener("openCart", handleOpenCart);

  return () => {
    window.removeEventListener("openCart", handleOpenCart);
  };
}, [toggleCart]);


  const navigate = useNavigate();
  const location = useLocation();
    useEffect(() => {
    closeCart();
  }, [location.pathname]);

  // Accesibilidad: Escape cierra el panel (salvo que esté abierto el selector de opciones).
  useEffect(() => {
    if (!isCartOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !showOptions) closeCart();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isCartOpen, showOptions, closeCart]);

  // Subtotal de productos (el envío se elige en el checkout).
  const total = rate === null ? null : computeTotals(cart, rate, 'pickup').subtotalPen;
  const totalUsd = round2(cart.reduce((sum, item) => sum + priceOf(item.product).usd * item.quantity, 0));
  const itemCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  const handleCheckout = () => {
    closeCart();
    navigate('/checkout');
  };

  if (!isCartOpen) return null;

  return (
    <>
      {/* Overlay */}
      <div
        className="fixed inset-0 z-50 bg-jm-text/45 backdrop-blur-[3px] animate-jm-fade"
        onClick={closeCart}
      />

      {/* Sidebar */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="cart-title"
        className="fixed right-0 top-0 z-50 flex h-full w-[88%] max-w-[420px] flex-col bg-jm-bg shadow-jm-lg animate-jm-drawer sm:rounded-l-[28px]"
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-jm-border bg-white px-5 py-4 sm:rounded-tl-[28px]">
          <div>
            <h2 id="cart-title" className="text-lg font-semibold text-jm-text">Mi Carrito</h2>
            {cart.length > 0 && (
              <p className="text-xs text-jm-muted-strong">{itemCount} {itemCount === 1 ? 'pieza' : 'piezas'}</p>
            )}
          </div>
          <Button
            variant="ghost"
            size="icon"
            onClick={closeCart}
            aria-label="Cerrar carrito"
            className="rounded-full"
            autoFocus
          >
            <X className="size-5" />
          </Button>
        </div>

        {/* Cart Items */}
        <div className="flex-1 overflow-y-auto px-4 py-4">
          {cart.length === 0 ? (
            <EmptyState
              icon={ShoppingCart}
              title="Tu carrito está vacío"
              description="Añade productos para comenzar"
              className="h-full"
            />
          ) : (
            <ul className="space-y-3">
              {cart.map((item) => {
                const selectedMaterialData = item.product.materials.find(
                  m => m.type === item.selectedMaterial
                );
                const image = selectedMaterialData?.images[0] || '';

                return (
                  <li
                    key={`${item.productId}-${item.selectedMaterial}-${item.selectedSize}-${item.selectedLength}`}
                    className="flex cursor-pointer gap-3 rounded-2xl border border-jm-border bg-white p-3 shadow-jm-xs transition-[border-color,box-shadow] duration-200 hover:border-jm-accent/60 hover:shadow-jm-sm"
                    onClick={(e) => {
                      const target = e.target as HTMLElement;
                      if (target.closest("button")) return;
                      navigate(`/producto/${item.productId}`);
                      closeCart();
                      }}
                    >
                    <img
                      src={image}
                      alt={item.product.name}
                      className="size-20 shrink-0 rounded-xl bg-jm-lavender-soft object-cover"
                    />

                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-sm font-semibold text-jm-text">
                        {item.product.name}
                      </h3>
                      <p className="mt-0.5 text-xs text-jm-muted-strong">
                        {materialLabel(item.selectedMaterial)}
                        {item.selectedSize && ` • Talla ${item.selectedSize}`}
                        {item.selectedLength && ` • ${item.selectedLength}cm`}
                      </p>
                      <PriceTag {...priceOf(item.product)} size="sm" className="mt-2" />

                      <div className="mt-2.5 flex items-center gap-2">
                        <div className="flex items-center rounded-full border border-jm-border bg-jm-lavender-soft p-0.5">
                          <button
                            type="button"
                            aria-label="Quitar una unidad"
                            className="grid size-8 place-items-center rounded-full text-jm-primary transition-colors hover:bg-white"
                            onClick={() =>
                              updateCartQuantity(
                                item.productId,
                                item.quantity - 1,
                                item.selectedMaterial,
                                item.selectedSize,
                                item.selectedLength
                              )
                            }
                          >
                            <Minus className="size-3.5" />
                          </button>
                          <span className="w-7 text-center text-sm font-semibold tabular" aria-label={`Cantidad: ${item.quantity}`}>{item.quantity}</span>
                          <button
                            type="button"
                            aria-label="Añadir una unidad"
                            className="grid size-8 place-items-center rounded-full text-jm-primary transition-colors hover:bg-white"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedItem(item);
                              setSelectedMaterial(item.selectedMaterial);
                              setShowOptions(true);
                            }}
                          >
                            <Plus className="size-3.5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          className="ml-auto inline-flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-medium text-jm-danger transition-colors hover:bg-jm-danger-soft"
                          onClick={() =>
                            removeFromCart(
                              item.productId,
                              item.selectedMaterial,
                              item.selectedSize,
                              item.selectedLength
                            )
                          }
                        >
                          <Trash2 className="size-3.5" aria-hidden />
                          Eliminar
                        </button>
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Footer */}
        {cart.length > 0 && (
          <div className="space-y-3 border-t border-jm-border bg-white px-5 pt-4 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
            <div className="flex items-end justify-between">
              <span className="text-base font-semibold text-jm-text">Total</span>
              <PriceTag pen={total} usd={totalUsd} size="md" align="end" className="[&>span:first-child]:text-xl" />
            </div>

            <Button size="lg" onClick={handleCheckout} className="w-full">
              Proceder al pago
            </Button>

            <Button
              variant="ghost"
              onClick={closeCart}
              className="w-full text-jm-primary"
            >
              Continuar comprando
            </Button>
          </div>
        )}
      </aside>

      <Sheet
        open={showOptions && !!selectedItem}
        onOpenChange={setShowOptions}
        title="Seleccionar opciones"
        description={selectedItem?.product.name}
      >
      {selectedItem && (
      <div className="space-y-5">
      {selectedItem.product.materials.length > 1 && (
      <div>
      <p className="mb-2 text-sm font-medium text-jm-text">Material</p>
      <div className="flex flex-wrap gap-2">
      {selectedItem.product.materials.map((m: any) => (
      <OptionChip key={m.type} size="sm" selected={selectedMaterial === m.type} onClick={() => setSelectedMaterial(m.type)}>
      {materialLabel(m.type)}
      </OptionChip>
      ))}
      </div>
      </div>
      )}

      {selectedItem.product.sizes && (
        <div>
        <p className="mb-2 text-sm font-medium text-jm-text">Talla</p>
        <div className="flex flex-wrap gap-2">
        {selectedItem.product.sizes.map((size: any) => (
        <OptionChip key={size} size="sm" selected={selectedSize === size} onClick={() => setSelectedSize(size)}>
        {size}
        </OptionChip>
        ))}
        </div>
        </div>
        )}

        {selectedItem.product.lengths && (
          <div>
          <p className="mb-2 text-sm font-medium text-jm-text">Largo</p>
          <div className="flex flex-wrap gap-2">
          {selectedItem.product.lengths.map((length: any) => (
          <OptionChip key={length} size="sm" selected={selectedLength === length} onClick={() => setSelectedLength(length)}>
          {length}cm
          </OptionChip>
          ))}
          </div>
          </div>
          )}

      <Button
        size="lg"
        onClick={() => {
        addToCart(
        selectedItem.product,
        selectedMaterial || selectedItem.selectedMaterial,
        selectedSize || selectedItem.selectedSize,
        selectedLength || selectedItem.selectedLength,
        // «+» dentro del carrito: suma la unidad sin mover la línea.
        { keepPosition: true }
        );
        setShowOptions(false);
        }}
      className="w-full"
      >
      Agregar al carrito
      </Button>
      </div>
      )}
      </Sheet>
    </>
  );
}
