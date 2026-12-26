import { useState, useRef, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { Button } from '../components/ui/button';
import { ShoppingCart, ArrowLeft, PackageX, HandCoins, Images, Check } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Product } from '../types';
import { normalizeProduct, materialLabel, type ProductRow } from '../../lib/products';
import { PriceTag } from '../components/shop/PriceTag';
import { usePricing } from '../context/ExchangeRateContext';
import { OptionChip } from '../components/shop/OptionChip';
import { EmptyState } from '../components/shop/EmptyState';
import { cn } from '../components/ui/utils';
import { useFavorites } from '../context/FavoritesContext';
import { FavoriteButton } from '../components/shop/ProductCard';
import { RecommendedProducts } from '../components/shop/RecommendedProducts';

// Nombre visible de cada categoría (el valor guardado es un identificador en inglés).
const CATEGORY_LABELS: Record<Product['category'], string> = {
  rings: 'Anillos',
  necklaces: 'Collares',
  bracelets: 'Pulseras',
  earrings: 'Aretes',
  watches: 'Relojes',
  'for-him': 'Para él',
  babys: 'Babys',
};

// A partir de esta longitud la descripción se muestra recortada con «Ver más».
const LONG_DESCRIPTION = 180;

export function ProductPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { addToCart } = useApp();
  const { isFavorite, toggleFavorite } = useFavorites();
  const { fx, priceOf } = usePricing();

  const [product, setProduct] = useState<Product | null>(null);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'unavailable'>('loading');

  useEffect(() => {
    // Al cambiar de producto se vacía el anterior y se ignoran respuestas tardías,
    // para no mostrar (ni añadir al carrito) tallas o precio de otro producto.
    let cancelled = false;
    const fetchProduct = async () => {
      setProduct(null);
      setLoadState('loading');
      const { data, error } = await supabase
        .from('products')
        .select('*')
        .eq('id', id)
        .maybeSingle();
      if (cancelled) return;

      const normalized = data && !error ? normalizeProduct(data as ProductRow) : null;
      // Un producto inactivo no se muestra ni se puede comprar desde su URL (R-6),
      // tampoco cuando lo abre un administrador.
      if (normalized && normalized.active) {
        setProduct(normalized);
        setLoadState('ready');
      } else {
        setProduct(null);
        setLoadState('unavailable');
      }
    };

    fetchProduct();
    return () => {
      cancelled = true;
    };
  }, [id]);

  const [selectedMaterial, setSelectedMaterial] = useState('');
  const [selectedSize, setSelectedSize] = useState(product?.sizes?.[0] || '');
  const [selectedLength, setSelectedLength] = useState(product?.lengths?.[0] || 0);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  // Solo presentación: descripción expandida y confirmación breve en el botón.
  const [descriptionOpen, setDescriptionOpen] = useState(false);
  const [justAdded, setJustAdded] = useState(false);

  useEffect(() => {
    setSelectedMaterial(product?.materials?.[0]?.type || '');
    setSelectedSize(product?.sizes?.[0] || '');
    setSelectedLength(product?.lengths?.[0] || 0);
    setCurrentImageIndex(0);
    setDescriptionOpen(false);
    setJustAdded(false);
  }, [product?.id]);

  useEffect(() => {
    if (!justAdded) return;
    const t = setTimeout(() => setJustAdded(false), 1800);
    return () => clearTimeout(t);
  }, [justAdded]);

  const touchStart = useRef(0);
  const touchEnd = useRef(0);

  if (!product) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-4 lg:px-8 lg:py-6">
        {loadState === 'loading' ? (
          <div className="grid gap-5 lg:grid-cols-2 lg:gap-10">
            <p role="status" className="sr-only">Cargando producto...</p>
            <div className="jm-skeleton h-[clamp(220px,62vw,280px)] w-full !rounded-3xl lg:aspect-square lg:h-auto" aria-hidden />
            <div className="space-y-3" aria-hidden>
              <div className="flex justify-between gap-4">
                <div className="jm-skeleton h-7 w-3/5" />
                <div className="jm-skeleton h-7 w-24" />
              </div>
              <div className="jm-skeleton h-16 w-full" />
              <div className="jm-skeleton h-9 w-2/3 !rounded-full" />
              <div className="jm-skeleton h-12 w-full !rounded-xl" />
            </div>
          </div>
        ) : (
          <div className="jm-card mx-auto max-w-lg">
            <EmptyState
              icon={PackageX}
              title="Este producto no está disponible."
              description="Puede que se haya retirado del catálogo. Descubre otras piezas de la colección."
              action={<Button onClick={() => navigate('/catalogo')}>Volver al catálogo</Button>}
            />
          </div>
        )}
      </div>
    );
  }

  const currentMaterial = product.materials.find((m) => m.type === selectedMaterial) || product.materials[0];
  const images = currentMaterial?.images || [];
  const hasSizes = (product.sizes?.length ?? 0) > 0;
  const hasLengths = (product.lengths?.length ?? 0) > 0;
  const longDescription = product.description.length > LONG_DESCRIPTION;

  // Mismas condiciones que valida addToCart: el botón solo se habilita si no falta ninguna opción.
  const missingOption =
    (product.materials.length > 1 && !selectedMaterial) ||
    (hasSizes && !selectedSize) ||
    (hasLengths && !selectedLength);

  const handleAddToCart = () => {
    addToCart(
      product,
      selectedMaterial,
      product.sizes ? selectedSize : undefined,
      product.lengths ? selectedLength : undefined
    );
    setJustAdded(true);
  };

  const showImage = (next: number) => {
    if (images.length === 0) return;
    setCurrentImageIndex((next + images.length) % images.length);
  };

  const optionLabel = (title: string, value?: string) => (
    <p className="mb-2 text-[13px] font-semibold text-jm-text">
      {title}
      {value && <span className="font-normal text-jm-muted-strong"> · {value}</span>}
    </p>
  );

  return (
    <div className="mx-auto max-w-7xl px-4 pb-6 pt-2 lg:px-8 lg:pb-10 lg:pt-5">
      {/* Volver + categoría en una sola línea */}
      <div className="mb-2 flex items-center justify-between gap-3 lg:mb-4">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate('/catalogo')}
          className="-ml-2.5 text-jm-muted-strong"
        >
          <ArrowLeft className="size-4" />
          Volver al catálogo
        </Button>
        <span className="rounded-full bg-jm-lavender-soft px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-jm-primary">
          {CATEGORY_LABELS[product.category] ?? product.category}
        </span>
      </div>

      <div className="grid gap-3.5 lg:grid-cols-2 lg:items-start lg:gap-10 xl:gap-14">
        {/* Galería */}
        <div className="space-y-2.5 lg:sticky lg:top-24">
          <div
            className="jm-mesh-soft relative h-[clamp(220px,62vw,280px)] w-full overflow-hidden rounded-3xl border border-jm-border lg:aspect-square lg:h-auto"
            onTouchStart={(e) => {
              touchStart.current = e.targetTouches[0].clientX;
            }}
            onTouchMove={(e) => {
              touchEnd.current = e.targetTouches[0].clientX;
            }}
            onTouchEnd={() => {
              if (touchStart.current - touchEnd.current > 50) {
                setCurrentImageIndex((currentImageIndex + 1) % (images.length || 1));
              }
              if (touchStart.current - touchEnd.current < -50) {
                setCurrentImageIndex(currentImageIndex === 0 ? images.length - 1 : currentImageIndex - 1);
              }
            }}
          >
            <img
              key={`${selectedMaterial}-${currentImageIndex}`}
              src={images[currentImageIndex] || product.image || ''}
              alt={product.name}
              className="h-full w-full object-contain animate-jm-fade"
            />

            {/* Favorito (mismo estado que en catálogo, recomendados y «Me gustan») */}
            <FavoriteButton
              active={isFavorite(product.id)}
              productName={product.name}
              onToggle={() => toggleFavorite(product.id)}
              className="absolute left-2.5 top-2.5 z-10 size-9"
            />

            {/* Contador */}
            <div className="jm-glass absolute right-2.5 top-2.5 flex items-center gap-1.5 rounded-full !bg-white/80 px-2.5 py-1 text-[11px] font-medium text-jm-text tabular">
              <Images className="size-3.5 text-jm-primary" aria-hidden />
              {images.length > 0 ? currentImageIndex + 1 : 0}/{images.length}
            </div>

            {/* Indicadores (móvil): también permiten cambiar de foto con un toque */}
            {images.length > 1 && (
              <div className="absolute inset-x-0 bottom-1.5 flex justify-center lg:hidden">
                {images.map((_, index) => (
                  <button
                    key={index}
                    type="button"
                    onClick={() => showImage(index)}
                    aria-label={`Ver imagen ${index + 1}`}
                    aria-current={index === currentImageIndex ? 'true' : undefined}
                    className="grid h-6 place-items-center px-1"
                  >
                    <span
                      className={cn(
                        'block h-1.5 rounded-full transition-all duration-300',
                        index === currentImageIndex ? 'w-5 bg-jm-primary' : 'w-1.5 bg-jm-primary/30'
                      )}
                    />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Miniaturas (escritorio) */}
          {images.length > 1 && (
            <div className="hidden gap-2.5 lg:flex">
              {images.map((image, index) => (
                <button
                  key={index}
                  type="button"
                  onClick={() => setCurrentImageIndex(index)}
                  aria-label={`Ver imagen ${index + 1}`}
                  aria-current={index === currentImageIndex ? 'true' : undefined}
                  className={cn(
                    'aspect-square w-[4.5rem] overflow-hidden rounded-2xl border-2 bg-jm-lavender-soft transition-[border-color,box-shadow] duration-200',
                    index === currentImageIndex ? 'border-jm-primary shadow-jm-sm' : 'border-transparent hover:border-jm-accent'
                  )}
                >
                  <img src={image} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Información y compra */}
        <div className="flex flex-col gap-3.5 lg:gap-5">
          {/* Nombre + precio */}
          <div className="flex items-start justify-between gap-3">
            <h1 className="line-clamp-2 min-w-0 text-xl font-semibold leading-snug text-jm-text md:text-2xl lg:text-[1.75rem]">
              {product.name}
            </h1>
            <PriceTag
              {...priceOf(product)}
              size="md"
              align="end"
              className="shrink-0 pt-0.5 lg:[&>span:first-child]:text-2xl"
            />
          </div>

          {/* Descripción */}
          {product.description && (
            <div>
              <p
                id="product-description"
                className={cn(
                  'max-w-[65ch] text-sm leading-relaxed text-jm-muted-strong md:text-[15px]',
                  longDescription && !descriptionOpen && 'line-clamp-3'
                )}
              >
                {product.description}
              </p>
              {longDescription && (
                <button
                  type="button"
                  onClick={() => setDescriptionOpen((v) => !v)}
                  aria-expanded={descriptionOpen}
                  aria-controls="product-description"
                  className="mt-1 text-[13px] font-medium text-jm-primary hover:underline"
                >
                  {descriptionOpen ? 'Ver menos' : 'Ver más'}
                </button>
              )}
            </div>
          )}

          <div className="h-px bg-jm-border" />

          {/* Material: selector si hay varios; si hay uno, se informa sin selector */}
          {product.materials.length > 1 ? (
            <div>
              <div className="flex items-baseline justify-between gap-2">
                {optionLabel('Material', materialLabel(selectedMaterial))}
                <span className="mb-2 text-[11px] text-jm-muted-strong">La foto cambia según el material</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {product.materials.map((material) => (
                  <OptionChip
                    key={material.type}
                    size="sm"
                    selected={selectedMaterial === material.type}
                    onClick={() => {
                      setSelectedMaterial(material.type);
                      setCurrentImageIndex(0);
                    }}
                  >
                    {materialLabel(material.type)}
                  </OptionChip>
                ))}
              </div>
            </div>
          ) : (
            product.materials[0]?.type && (
              <p className="text-[13px] font-semibold text-jm-text">
                Material
                <span className="font-normal text-jm-muted-strong"> · {materialLabel(product.materials[0].type)}</span>
              </p>
            )
          )}

          {/* Talla */}
          {hasSizes && (
            <div>
              {optionLabel('Talla', selectedSize)}
              <div className="flex flex-wrap gap-2">
                {product.sizes!.map((size) => (
                  <OptionChip
                    key={size}
                    size="sm"
                    selected={selectedSize === size}
                    onClick={() => setSelectedSize(size)}
                    className="min-w-10"
                  >
                    {size}
                  </OptionChip>
                ))}
              </div>
            </div>
          )}

          {/* Largo */}
          {hasLengths && (
            <div>
              {optionLabel('Largo', selectedLength ? `${selectedLength} cm` : undefined)}
              <div className="flex flex-wrap gap-2">
                {product.lengths!.map((length) => (
                  <OptionChip
                    key={length}
                    size="sm"
                    selected={selectedLength === length}
                    onClick={() => setSelectedLength(length)}
                  >
                    {length} cm
                  </OptionChip>
                ))}
              </div>
            </div>
          )}

          {/* Compra */}
          <div className="space-y-2.5 pt-1">
            <Button
              size="lg"
              onClick={handleAddToCart}
              disabled={missingOption || !fx.canPurchase}
              className={cn(
                'h-12 w-full text-[15px] transition-[background-color,box-shadow,transform] duration-200',
                justAdded && 'bg-jm-vibrant-ink hover:bg-jm-vibrant-ink'
              )}
            >
              {justAdded ? <Check className="size-5" /> : <ShoppingCart className="size-5" />}
              {justAdded ? 'Añadido al carrito' : 'Añadir al carrito'}
            </Button>
            {/* Mensaje de pago inmediatamente debajo del botón, antes de los recomendados. */}
            <p className="flex items-center justify-center gap-2 text-[13px] text-jm-muted-strong">
              <HandCoins className="size-4 text-jm-vibrant-ink" aria-hidden />
              Pagas al momento de la entrega.
            </p>
            {fx.notice && (
              <p role="status" className="rounded-xl bg-jm-lavender-soft px-3.5 py-2.5 text-[13px] text-jm-text">{fx.notice}</p>
            )}
            <p className="sr-only" role="status" aria-live="polite">
              {justAdded ? 'Producto añadido al carrito' : ''}
            </p>
          </div>
        </div>
      </div>

      {/* Recomendados: productos reales y activos, sin el actual ni repetidos. */}
      <RecommendedProducts currentId={product.id} />
    </div>
  );
}
