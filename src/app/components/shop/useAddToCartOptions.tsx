import { useState } from 'react';
import { ShoppingCart } from 'lucide-react';
import type { Product } from '../../types';
import { useApp } from '../../context/AppContext';
import { materialLabel } from '../../../lib/products';
import { Button } from '../ui/button';
import { OptionChip } from './OptionChip';
import { Sheet } from './Sheet';

/**
 * «Añadir al carrito» desde una tarjeta: si el producto no tiene opciones se añade
 * directamente; si tiene material, talla o largo, abre el selector de opciones.
 * (Lógica trasladada sin cambios desde el catálogo para reutilizarla en otras vistas.)
 */
export function useAddToCartOptions() {
  const { addToCart } = useApp();
  const [open, setOpen] = useState(false);
  const [product, setProduct] = useState<Product | null>(null);
  const [material, setMaterial] = useState('');
  const [size, setSize] = useState('');
  const [length, setLength] = useState<number | undefined>(undefined);

  const requestAdd = (p: Product) => {
    const hasMaterial = p.materials?.length > 1;
    const hasSize = (p.sizes?.length ?? 0) > 0;
    const hasLength = (p.lengths?.length ?? 0) > 0;

    // Si NO tiene opciones → añadir directo
    if (!hasMaterial && !hasSize && !hasLength) {
      addToCart(p, p.materials[0].type);
      return;
    }

    setMaterial(p.materials?.[0]?.type || '');
    setSize(p.sizes?.[0] || '');
    setLength(p.lengths?.[0]);
    setProduct(p);
    setOpen(true);
  };

  const optionsSheet = (
    <Sheet open={open && !!product} onOpenChange={setOpen} title="Seleccionar opciones" description={product?.name}>
      {product && (
        <div className="space-y-5">
          {product.materials.length > 1 && (
            <div>
              <p className="mb-2 text-sm font-medium text-jm-text">Material</p>
              <div className="flex flex-wrap gap-2">
                {product.materials.map((m) => (
                  <OptionChip key={m.type} size="sm" selected={material === m.type} onClick={() => setMaterial(m.type)}>
                    {materialLabel(m.type)}
                  </OptionChip>
                ))}
              </div>
            </div>
          )}

          {(product.sizes?.length ?? 0) > 0 && (
            <div>
              <p className="mb-2 text-sm font-medium text-jm-text">Talla</p>
              <div className="flex flex-wrap gap-2">
                {product.sizes?.map((s) => (
                  <OptionChip key={s} size="sm" selected={size === s} onClick={() => setSize(s)}>
                    {s}
                  </OptionChip>
                ))}
              </div>
            </div>
          )}

          {(product.lengths?.length ?? 0) > 0 && (
            <div>
              <p className="mb-2 text-sm font-medium text-jm-text">Largo</p>
              <div className="flex flex-wrap gap-2">
                {product.lengths?.map((l) => (
                  <OptionChip key={l} size="sm" selected={length === l} onClick={() => setLength(l)}>
                    {l}cm
                  </OptionChip>
                ))}
              </div>
            </div>
          )}

          <Button
            size="lg"
            onClick={() => {
              addToCart(product, material, size, length);
              setOpen(false);
            }}
            className="w-full"
          >
            <ShoppingCart className="size-5" />
            Agregar al carrito
          </Button>
        </div>
      )}
    </Sheet>
  );

  return { requestAdd, optionsSheet };
}
