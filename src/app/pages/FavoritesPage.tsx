import { useEffect, useMemo, useState } from 'react';
import { Heart } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { normalizeProduct, type ProductRow } from '../../lib/products';
import type { Product } from '../types';
import { useFavorites } from '../context/FavoritesContext';
import { usePricing } from '../context/ExchangeRateContext';
import { Button } from '../components/ui/button';
import { EmptyState } from '../components/shop/EmptyState';
import { ProductCard } from '../components/shop/ProductCard';
import { ProductCardSkeleton } from '../components/shop/ProductCardSkeleton';
import { useAddToCartOptions } from '../components/shop/useAddToCartOptions';
import { useOpenFullCatalog } from '../navigation/fullCatalog';
import { RecommendedProducts } from '../components/shop/RecommendedProducts';

/** Ruta de la vista de favoritos. */
export const FAVORITES_PATH = '/me-gustan';

/**
 * «Me gustan»: productos guardados con el corazón, del más reciente al más antiguo.
 * Los datos (foto, nombre, precio) se leen de la BD: lo guardado son solo identificadores.
 */
export function FavoritesPage() {
  const { favoriteIds, ready } = useFavorites();
  const { fx } = usePricing();
  const openFullCatalog = useOpenFullCatalog();
  const { requestAdd, optionsSheet } = useAddToCartOptions();
  const [loaded, setLoaded] = useState<Map<string, Product>>(() => new Map());
  const [failed, setFailed] = useState(false);
  const [now] = useState(() => Date.now());

  // Solo se piden a la BD los favoritos que aún no se han leído (quitar uno no vuelve a consultar).
  const missing = useMemo(() => favoriteIds.filter((id) => !loaded.has(id)), [favoriteIds, loaded]);
  const missingKey = missing.join(',');

  useEffect(() => {
    if (!ready || missing.length === 0) return;
    let cancelled = false;
    void (async () => {
      const { data, error } = await supabase.from('products').select('*').in('id', missing);
      if (cancelled) return;
      if (error || !data) {
        setFailed(true);
        return;
      }
      setFailed(false);
      setLoaded((prev) => {
        const next = new Map(prev);
        for (const row of data as ProductRow[]) next.set(String(row.id), normalizeProduct(row));
        // Los que no volvieron (retirados del catálogo) se recuerdan como «no disponibles».
        for (const id of missing) if (!next.has(id)) next.set(id, { id, active: false } as Product);
        return next;
      });
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, missingKey]);

  const products = favoriteIds.map((id) => loaded.get(id)).filter((p): p is Product => !!p && p.active !== false);
  const unavailable = favoriteIds.filter((id) => loaded.get(id)?.active === false).length;
  const loading = !ready || (missing.length > 0 && !failed);
  const countLabel = `${products.length} ${products.length === 1 ? 'producto' : 'productos'}`;

  return (
    <div className="mx-auto w-full max-w-[1600px] px-2 pb-6 pt-3 sm:px-4 sm:pt-5 lg:px-6 lg:pb-10 lg:pt-7 2xl:px-10">
      <div className="mb-3 flex items-end justify-between gap-3 px-1 sm:mb-5">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold text-jm-text sm:text-2xl md:text-[1.75rem]">
            <Heart className="size-5 fill-current text-jm-primary sm:size-6" aria-hidden />
            Me gustan
          </h1>
          {!loading && products.length > 0 && <p className="mt-0.5 text-[13px] text-jm-muted-strong">{countLabel}</p>}
        </div>
        {!loading && products.length > 0 && (
          <Button variant="ghost" size="sm" onClick={openFullCatalog} className="text-jm-primary">
            Seguir explorando
          </Button>
        )}
      </div>

      {fx.notice && (
        <p role="status" className="mb-4 rounded-xl bg-jm-lavender-soft px-3.5 py-2.5 text-[13px] text-jm-text">
          {fx.notice}
        </p>
      )}

      {failed && (
        <p role="alert" className="mb-4 rounded-xl bg-jm-danger-soft px-3.5 py-2.5 text-[13px] text-jm-danger">
          No se pudieron cargar algunos favoritos. Revisa tu conexión e inténtalo de nuevo.
        </p>
      )}

      {loading && products.length === 0 ? (
        <div className="grid w-full grid-cols-2 gap-2 sm:gap-3 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 2xl:gap-4" role="status" aria-label="Cargando favoritos">
          {Array.from({ length: Math.min(Math.max(favoriteIds.length, 2), 8) }).map((_, i) => (
            <ProductCardSkeleton key={i} />
          ))}
        </div>
      ) : products.length === 0 ? (
        <div className="jm-card">
          <EmptyState
            icon={Heart}
            title="Aún no tienes productos favoritos"
            description="Pulsa el corazón de tus productos preferidos para guardarlos aquí."
            action={<Button onClick={openFullCatalog}>Volver al catálogo</Button>}
          />
        </div>
      ) : (
        <ul className="grid w-full grid-cols-2 gap-2 sm:gap-3 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 2xl:gap-4">
          {products.map((product, index) => (
            <ProductCard key={product.id} product={product} now={now} index={index} onAddToCart={requestAdd} />
          ))}
        </ul>
      )}

      {!loading && unavailable > 0 && (
        <p className="mt-4 px-1 text-[13px] text-jm-muted-strong">
          {unavailable === 1
            ? '1 producto guardado ya no está disponible en el catálogo.'
            : `${unavailable} productos guardados ya no están disponibles en el catálogo.`}
        </p>
      )}

      {/* Debajo de todos los favoritos: recomendaciones sin ningún producto ya guardado. */}
      {/* Solo espera a la carga inicial: al marcar otro favorito la sección no se desmonta ni parpadea. */}
      {ready && !(loading && products.length === 0) && <RecommendedProducts excludeIds={favoriteIds} context="me-gustan" />}

      {optionsSheet}
    </div>
  );
}
