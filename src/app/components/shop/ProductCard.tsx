import { useNavigate } from 'react-router-dom';
import { Heart, ShoppingCart } from 'lucide-react';
import type { Product } from '../../types';
import { PriceTag } from './PriceTag';
import { ProductPhoto } from './ProductPhoto';
import { usePricing } from '../../context/ExchangeRateContext';
import { useFavorites } from '../../context/FavoritesContext';
import { isNewProduct, productImage } from '../../../lib/novelty';
import { cn } from '../ui/utils';

type Props = {
  product: Product;
  /** Hora de referencia para la etiqueta «Nuevo». */
  now: number;
  /** Posición en la lista (retraso escalonado de la animación de entrada). */
  index?: number;
  onAddToCart: (product: Product) => void;
  /** false: no muestra «Nuevo» (recomendaciones dentro de «Novedades»). */
  showNewBadge?: boolean;
  className?: string;
};

/** Etiquetas sobre la foto («Nuevo», «N materiales»): un único estilo compartido, idénticas salvo el texto.
 *  Turquesa oscuro con texto blanco: contraste 4.9:1 (AA). */
const PHOTO_BADGE =
  'rounded-full bg-jm-vibrant-strong px-2 py-0.5 text-[10px] font-semibold tracking-wide text-white shadow-jm-sm sm:text-[11px]';

/**
 * Tarjeta de producto del catálogo, reutilizada en «Recomendados» y «Me gustan».
 * El corazón usa los favoritos reales (FavoritesContext): el mismo estado en todas las vistas.
 */
export function ProductCard({ product, now, index = 0, onAddToCart, showNewBadge = true, className }: Props) {
  const navigate = useNavigate();
  const { fx, priceOf } = usePricing();
  const { isFavorite, toggleFavorite } = useFavorites();
  const mainImage = productImage(product);
  const isNew = showNewBadge && isNewProduct(product, now);
  const materialCount = product.materials?.length ?? 0;
  const favorite = isFavorite(product.id);

  return (
    <li
      className={cn(
        'group relative flex flex-col overflow-hidden rounded-2xl border border-jm-border bg-white shadow-jm-xs transition-[box-shadow,transform,border-color] duration-300 ease-jm-out hover:-translate-y-0.5 hover:border-jm-accent/60 hover:shadow-jm-md animate-jm-rise',
        className
      )}
      style={{ animationDelay: `${Math.min(index, 8) * 40}ms` }}
    >
      <button
        onClick={() => navigate(`/producto/${product.id}`)}
        className="block w-full text-left"
        aria-label={`Ver ${product.name}`}
      >
        <div className="relative aspect-[4/3] overflow-hidden bg-jm-lavender-soft">
          {mainImage ? (
            <ProductPhoto
              src={mainImage}
              alt={product.name}
              className="h-full w-full"
              imgClassName="transition-transform duration-700 ease-jm-out group-hover:scale-[1.05]"
            />
          ) : (
            <div className="grid h-full w-full place-items-center text-xs text-jm-muted-strong">Sin imagen</div>
          )}
          {(isNew || materialCount > 1) && (
            <span className="absolute left-2 top-2 flex flex-col items-start gap-1">
              {isNew && (
                <span className={PHOTO_BADGE}>
                  Nuevo
                </span>
              )}
              {materialCount > 1 && (
                <span className={PHOTO_BADGE}>
                  {materialCount} materiales
                </span>
              )}
            </span>
          )}
        </div>
      </button>

      {/* Favorito: hermano del enlace de imagen, nunca anidado, para no disparar navegación ni carrito. */}
      <FavoriteButton
        active={favorite}
        productName={product.name}
        onToggle={() => toggleFavorite(product.id)}
        className="absolute right-2 top-2 z-10 size-8 sm:size-9"
      />

      <div className="flex flex-1 flex-col gap-0.5 p-2 sm:gap-1 sm:p-2.5 md:gap-1.5 md:p-3">
        <button
          onClick={() => navigate(`/producto/${product.id}`)}
          className="block w-full min-w-0 text-left"
          title={product.name}
        >
          <h3 className="line-clamp-2 min-h-[2.6em] text-[12px] font-semibold leading-[1.3] text-jm-text transition-colors group-hover:text-jm-primary sm:line-clamp-1 sm:min-h-0 sm:text-[13px] sm:leading-snug md:text-sm">
            {product.name}
          </h3>
        </button>

        <div className="mt-auto flex items-end justify-between gap-2">
          <PriceTag
            {...priceOf(product)}
            size="sm"
            className="min-w-0 [&>span:first-child]:text-[14px] sm:[&>span:first-child]:text-[15px] md:[&>span:first-child]:text-base"
          />

          <button
            type="button"
            onClick={() => onAddToCart(product)}
            disabled={!fx.canPurchase}
            aria-label={`Añadir ${product.name} al carrito`}
            className="grid size-9 shrink-0 place-items-center rounded-[10px] bg-jm-primary md:size-10 md:rounded-[12px] text-white shadow-jm-sm transition-[background-color,transform,box-shadow] duration-200 hover:bg-jm-primary-hover hover:shadow-jm-md active:scale-95 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <ShoppingCart className="size-4 md:size-[18px]" />
          </button>
        </div>
      </div>
    </li>
  );
}

type FavoriteButtonProps = {
  active: boolean;
  productName: string;
  onToggle: () => void;
  className?: string;
};

/** Botón de corazón (tarjetas y ficha). aria-pressed indica si el producto está guardado. */
export function FavoriteButton({ active, productName, onToggle, className }: FavoriteButtonProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={active}
      aria-label={`Favorito: ${productName}`}
      title={active ? 'Quitar de Me gustan' : 'Guardar en Me gustan'}
      className={cn(
        'grid place-items-center rounded-full shadow-jm-sm backdrop-blur-md transition-[background-color,color,transform] duration-200 ease-jm-out hover:scale-105 active:scale-95',
        active ? 'bg-jm-primary text-white' : 'bg-white/85 text-jm-primary hover:bg-white',
        className
      )}
    >
      <Heart className={cn('size-4', active && 'fill-current')} aria-hidden />
    </button>
  );
}
