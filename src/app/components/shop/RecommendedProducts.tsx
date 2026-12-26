import { useEffect, useId, useMemo, useState } from 'react';
import { supabase } from '../../../lib/supabase';
import { normalizeProduct, type ProductRow } from '../../../lib/products';
import {
  pickRecommendations,
  pickRecommendationsExcluding,
  RECOMMENDATIONS_MAX,
  sessionSeed,
} from '../../../lib/recommendations';
import type { Product } from '../../types';
import { ProductCard } from './ProductCard';
import { ProductCardSkeleton } from './ProductCardSkeleton';
import { useAddToCartOptions } from './useAddToCartOptions';
import { cn } from '../ui/utils';

/**
 * Ficha: 4 en móvil (2 × 2), 6 en tableta y laptop pequeña (3 × 2) y 8 desde 1280 px (4 × 2).
 * Listados («Me gustan», «Novedades»): misma cuadrícula que el listado principal, con 5 columnas
 * desde 1536 px (10 = 5 × 2), para que las tarjetas no crezcan respecto a las de arriba.
 */
const visibility = (index: number, wide: boolean) =>
  wide && index >= 8
    ? 'hidden 2xl:flex'
    : index >= 6
      ? 'hidden xl:flex'
      : index >= 4
        ? 'hidden md:flex'
        : undefined;

type CommonProps = {
  /** Productos ya cargados por la vista (evita una segunda consulta). Sin él, se leen de la BD. */
  products?: readonly Product[] | null;
};

type Props =
  | (CommonProps & {
      /** Ficha de producto: «Recomendados» sin el producto actual. */
      currentId: string;
      excludeIds?: never;
      context?: never;
    })
  | (CommonProps & {
      currentId?: never;
      /** Productos que la vista ya muestra (favoritos, novedades): nunca se recomiendan. */
      excludeIds: readonly string[];
      /** Identifica la vista: la selección es estable por sesión y por vista. */
      context: string;
      title?: string;
      /** Oculta la etiqueta «Nuevo» (en «Novedades», los recomendados no son novedades). */
      hideNewBadge?: boolean;
    });

export function RecommendedProducts(props: Props) {
  const listing = props.currentId === undefined;
  const generatedId = useId();
  const headingId = listing ? `recommended-${generatedId.replace(/:/g, '')}` : 'recommended-title';
  const [loaded, setLoaded] = useState<Product[] | null>(null);
  const [seed] = useState(() => sessionSeed());
  const { requestAdd, optionsSheet } = useAddToCartOptions();
  // Hora de referencia de la etiqueta «Nuevo», fija mientras la vista esté abierta.
  const [now] = useState(() => Date.now());
  const provided = props.products;

  useEffect(() => {
    if (provided !== undefined) return;
    let cancelled = false;
    void (async () => {
      const { data, error } = await supabase.from('products').select('*');
      if (cancelled) return;
      setLoaded(data && !error ? (data as ProductRow[]).map(normalizeProduct) : []);
    })();
    return () => {
      cancelled = true;
    };
  }, [provided]);

  const products = provided !== undefined ? provided : loaded;
  const excludeKey = listing ? (props.excludeIds ?? []).join(',') : '';
  const context = listing ? props.context : '';
  const picks = useMemo(() => {
    if (!products) return [];
    if (!listing) return pickRecommendations(products, props.currentId, seed, RECOMMENDATIONS_MAX);
    return pickRecommendationsExcluding(products, excludeKey ? excludeKey.split(',') : [], seed, context, 10);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [products, listing, props.currentId, excludeKey, context, seed]);

  // Sin otros productos disponibles no se muestra una sección vacía.
  if (products !== null && picks.length === 0) return null;

  const title = listing ? props.title ?? 'También te puede gustar' : 'Recomendados';
  const gridClass = listing
    ? 'grid w-full grid-cols-2 gap-2 sm:gap-3 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 2xl:gap-4'
    : 'grid grid-cols-2 gap-2 sm:gap-3 md:grid-cols-3 xl:grid-cols-4';

  return (
    <section
      aria-labelledby={headingId}
      className={
        listing
          ? 'mt-7 border-t border-jm-border pt-4 sm:mt-9 sm:pt-6 lg:mt-12 lg:pt-7'
          : 'mt-6 border-t border-jm-border pt-5 lg:mt-12 lg:pt-8'
      }
    >
      <h2
        id={headingId}
        className={
          listing
            ? 'mb-2.5 px-1 text-[15px] font-semibold text-jm-muted-strong sm:mb-4 sm:text-base lg:text-lg'
            : 'mb-3 text-lg font-semibold text-jm-text lg:mb-5 lg:text-xl'
        }
      >
        {title}
      </h2>
      {products === null ? (
        <div className={gridClass} role="status" aria-label={`Cargando ${title.toLowerCase()}`}>
          {Array.from({ length: 4 }).map((_, i) => (
            <ProductCardSkeleton key={i} />
          ))}
        </div>
      ) : (
        <ul className={gridClass}>
          {picks.map((product, index) => (
            <ProductCard
              key={product.id}
              product={product}
              // Sin «Nuevo» en las recomendaciones de «Novedades»: no son productos nuevos de esa vista.
              now={now}
              showNewBadge={!(listing && props.hideNewBadge)}
              index={index}
              onAddToCart={requestAdd}
              className={cn(visibility(index, listing))}
            />
          ))}
        </ul>
      )}
      {optionsSheet}
    </section>
  );
}
