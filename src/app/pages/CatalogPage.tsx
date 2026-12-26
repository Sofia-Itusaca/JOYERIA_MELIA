import { useState, useMemo, useEffect } from 'react';
import { useSearchParams, useNavigate, useLocation } from 'react-router-dom';

import { Button } from '../components/ui/button';
import { supabase } from '../../lib/supabase';
import { Search, SlidersHorizontal, SearchX, RotateCcw, Sparkles } from 'lucide-react';
// Conversión común fila -> Product (tallas/largos desde las columnas reales).
import { normalizeProduct, type ProductRow } from '../../lib/products';
import type { Product } from '../types';
import { usePricing } from '../context/ExchangeRateContext';
import { OptionChip } from '../components/shop/OptionChip';
import { EmptyState } from '../components/shop/EmptyState';
import { ProductCardSkeleton } from '../components/shop/ProductCardSkeleton';
import { Sheet } from '../components/shop/Sheet';
import { CategoryIcon } from '../components/shop/CategoryIcon';
import { readCatalogReset, useOpenFullCatalog } from '../navigation/fullCatalog';
import { NoveltyBanner } from '../components/shop/NoveltyBanner';
import { ProductCard } from '../components/shop/ProductCard';
import { useAddToCartOptions } from '../components/shop/useAddToCartOptions';
import { RecommendedProducts } from '../components/shop/RecommendedProducts';
import { latestProduct, newProducts, NOVELTY_DAYS, shuffle } from '../../lib/novelty';
import { cn } from '../components/ui/utils';

const categories = [
  { value: 'all', label: 'Todos' },
  { value: 'rings', label: 'Anillos' },
  { value: 'necklaces', label: 'Collares' },
  { value: 'bracelets', label: 'Pulseras' },
  { value: 'earrings', label: 'Aretes' },
  { value: 'watches', label: 'Relojes' }
];

const genderFilters = [
  { value: 'all', label: 'Todos' },
  { value: 'ella', label: 'Para Ella' },
  { value: 'ellos', label: 'Para Ellos' },
  { value: 'babys', label: 'Babys' }
];

const materialFilters = [
  { value: 'all', label: 'Todos' },
  { value: 'gold', label: 'Oro' },
  { value: 'silver', label: 'Plata' },
  { value: 'stainless-steel', label: 'Acero Inoxidable' },
  { value: 'copper', label: 'Cobre' },
  { value: 'bronze', label: 'Bronce' },
  { value: 'rose-gold', label: 'Oro Rosa' },
  { value: 'gems', label: 'Gemas' }
];

const filterSteps = ['Categoría', 'Material', 'Para quién'];

/** Vista de novedades: /catalogo?vista=novedades (todos los productos dentro de su periodo de 45 días). */
export const NOVELTIES_PATH = '/catalogo?vista=novedades';

/** Catálogo: las recomendaciones no dependen de los resultados (referencia estable entre renders). */
const NO_EXCLUSIONS: readonly string[] = [];

export function CatalogPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  // Cotización única compartida (ExchangeRateContext): mismo precio en catálogo, ficha, carrito y checkout.
  const { fx } = usePricing();
  const openFullCatalog = useOpenFullCatalog();
  const showNovelties = searchParams.get('vista') === 'novedades';

  const [selectedCategory, setSelectedCategory] = useState(searchParams.get('category') || 'all');
  const [selectedGender, setSelectedGender] = useState(searchParams.get('gender') || 'all');
  const [selectedMaterial, setSelectedMaterial] = useState('all');
  const [searchQuery, setSearchQuery] = useState(searchParams.get('search') || '');
  const [showFilter, setShowFilter] = useState(false);
  const [filterStep, setFilterStep] = useState(1);

  const [products, setProducts] = useState<Product[]>([]);
  // Solo visual: muestra esqueletos hasta la primera respuesta.
  const [loading, setLoading] = useState(true);

  useEffect(() => {
  const fetchProducts = async () => {
    const { data, error } = await supabase
      .from('products')
      .select('*')

    if (data && !error) {
      // Catálogo principal: productos nuevos y normales mezclados al azar en cada carga.
      setProducts(shuffle((data as ProductRow[]).map(normalizeProduct)))
    } else {
      setProducts([])
    }
    setLoading(false)
  }

  fetchProducts()

  const gender = searchParams.get('gender');
  const category = searchParams.get('category');

  if (gender) setSelectedGender(gender);
  if (category) setSelectedCategory(category);

}, [searchParams]);

  // Hora de referencia para el periodo de novedad: se fija en cada carga de productos.
  // Las fechas de inicio vienen de la BD (created_at / novelty_started_at), no del navegador.
  const now = useMemo(() => Date.now(), [products]);
  const latest = useMemo(() => latestProduct(products), [products]);
  const baseProducts = useMemo(() => (showNovelties ? newProducts(products, now) : products), [showNovelties, products, now]);
  // Novedades vigentes (regla de 45 días, sin cambios): no se recomiendan en esa vista.
  const noveltyIds = useMemo(() => (showNovelties ? baseProducts.map((p) => p.id) : []), [showNovelties, baseProducts]);

  const filteredProducts = useMemo(() => {
    return baseProducts.filter(product => {
      if (product.active === false) return false;

      if (selectedCategory !== 'all' && product.category !== selectedCategory) {
        return false;
      }

      if (selectedGender !== 'all' && product.targetGender !== selectedGender) {
        return false;
      }

      if (selectedMaterial !== 'all') {
        const hasMaterial = product.materials.some(m => m.type === selectedMaterial);
        if (!hasMaterial) return false;
      }

      if (searchQuery) {
        const query = searchQuery.toLowerCase();
        return product.name.toLowerCase().includes(query) ||
              product.description.toLowerCase().includes(query);
      }

      return true;
    });
  }, [baseProducts, selectedCategory, selectedGender, selectedMaterial, searchQuery]);

  // Añadir al carrito desde la tarjeta (directo o con selector de opciones).
  const { requestAdd, optionsSheet } = useAddToCartOptions();
  const hasActiveFilters = selectedCategory !== "all" || selectedMaterial !== "all" || selectedGender !== "all";
  const activeFilterCount = [selectedCategory, selectedMaterial, selectedGender].filter((v) => v !== 'all').length;
  const categoryTitle = showNovelties
    ? 'Novedades'
    : selectedCategory === 'all' ? 'Toda la colección' : categories.find((c) => c.value === selectedCategory)?.label ?? 'Colección';
  const countLabel = `${filteredProducts.length} ${filteredProducts.length === 1 ? 'pieza' : 'piezas'}`;

  const clearAll = () => {
    setSelectedCategory('all');
    setSelectedGender('all');
    setSelectedMaterial('all');
    setSearchQuery('');
  };

  // Acceso al catálogo completo (logo, «Explorar Colección»): reinicia la vista con la misma clearAll.
  const resetToken = readCatalogReset(location.state);
  useEffect(() => {
    if (resetToken === undefined) return;
    clearAll();
    setShowFilter(false);
    setFilterStep(1);
    window.scrollTo(0, 0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resetToken]);

  // «Explorar colección»: abre la vista con TODAS las novedades vigentes (sin filtros previos).
  const openNovelties = () => {
    clearAll();
    setShowFilter(false);
    navigate(NOVELTIES_PATH);
    window.scrollTo(0, 0);
  };

  const filterGroup = (
    title: string,
    options: { value: string; label: string }[],
    value: string,
    onChange: (v: string) => void
  ) => (
    <fieldset>
      <legend className="mb-3 text-xs font-semibold uppercase tracking-[0.1em] text-jm-muted-strong">{title}</legend>
      <div className="flex flex-col gap-1">
        {options.map((filter) => {
          const selected = value === filter.value;
          return (
            <button
              key={filter.value}
              type="button"
              aria-pressed={selected}
              onClick={() => onChange(filter.value)}
              className={cn(
                'flex h-9 w-full items-center justify-between rounded-xl px-3 text-left text-sm transition-colors duration-200',
                selected ? 'bg-jm-primary font-medium text-white shadow-jm-sm' : 'text-jm-text hover:bg-jm-lavender-soft hover:text-jm-primary'
              )}
            >
              {filter.label}
              {selected && <span aria-hidden className="size-1.5 rounded-full bg-jm-vibrant" />}
            </button>
          );
        })}
      </div>
    </fieldset>
  );

  return (
    <div className="w-full overflow-x-clip">
      {/* Cabecera de la colección */}
      <section className="jm-mesh-soft border-b border-jm-border">
        <div className="mx-auto max-w-[1600px] px-2 pb-2.5 pt-2 sm:px-4 sm:pb-4 sm:pt-3 lg:px-6 lg:pb-5 lg:pt-6 2xl:px-10">
          <h1 className="sr-only">{categoryTitle}</h1>
          <p className="sr-only" aria-live="polite">{loading ? 'Cargando piezas…' : countLabel}</p>
          {/* Distribución vertical en todos los tamaños: banner en su propia fila, buscador debajo a todo el ancho. */}
          <div className="flex flex-col gap-2 sm:gap-3 lg:gap-4">
            <NoveltyBanner product={latest} loading={loading} onExplore={openNovelties} />
            <div className="flex w-full items-center gap-1.5 sm:gap-2">
            <div className="relative min-w-0 flex-1" role="search">
              <label htmlFor="catalog-search" className="sr-only">Buscar productos</label>
              <Search className="pointer-events-none absolute left-3.5 top-1/2 z-10 size-3.5 -translate-y-1/2 text-jm-primary sm:left-4 sm:size-4" aria-hidden />
              <input
                id="catalog-search"
                type="search"
                placeholder="Buscar productos..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="jm-glass h-10 w-full rounded-full !bg-white/80 pl-9 pr-3.5 text-sm text-jm-text sm:h-11 sm:pl-11 sm:pr-4 sm:text-[15px] placeholder:text-jm-muted-strong outline-none transition-[box-shadow,border-color] duration-200 focus:!border-jm-secondary focus:ring-[3px] focus:ring-jm-accent/35"
              />
            </div>
            {/* Filtros en móvil y tableta: junto al buscador, sin tapar productos (antes era un botón flotante). */}
            <button
              type="button"
              onClick={() => {
                setFilterStep(1);
                setShowFilter(true);
              }}
              aria-label={hasActiveFilters ? `Filtrar (${activeFilterCount} activos)` : 'Filtrar'}
              className="relative flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-jm-primary px-3.5 text-[13px] font-medium text-white shadow-jm-sm transition-[background-color,transform] duration-200 hover:bg-jm-primary-hover active:scale-95 sm:h-11 sm:px-4 sm:text-sm lg:hidden"
            >
              <SlidersHorizontal className="size-3.5 sm:size-4" aria-hidden />
              Filtrar
              {hasActiveFilters && (
                <span className="grid size-5 place-items-center rounded-full bg-jm-vibrant-strong text-[11px] font-bold text-white ring-2 ring-white">
                  {activeFilterCount}
                </span>
              )}
            </button>
            </div>
          </div>

          {/* Las novedades se abren solo desde «Explorar colección» del banner (sin acceso duplicado aquí). */}
          <div className="jm-scroll-x -mx-2 mt-2 flex gap-1.5 px-2 pb-1 sm:-mx-4 sm:mt-4 sm:gap-2 sm:px-4 lg:mx-0 lg:mt-4 lg:px-0 min-[769px]:gap-3! min-[769px]:overflow-visible" role="group" aria-label="Categorías">
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAll}
                className="flex h-8 shrink-0 items-center gap-1.5 rounded-full px-2.5 text-xs font-medium sm:h-9 sm:px-3 sm:text-[13px] min-[769px]:h-[38px]! text-jm-primary transition-colors hover:bg-jm-lavender-soft lg:hidden"
              >
                <RotateCcw className="size-3.5" aria-hidden />
                Limpiar
              </button>
            )}
            {categories.filter((category) => category.value !== 'all').map((category) => (
              <OptionChip
                key={category.value}
                size="sm"
                selected={selectedCategory === category.value}
                onClick={() => setSelectedCategory(category.value)}
                className="h-8 shrink-0 gap-1 px-2.5 text-xs normal-case sm:h-9 sm:gap-1.5 sm:px-3 sm:text-[13px] min-[769px]:h-[38px]! min-[769px]:flex-1 min-[769px]:basis-0 min-[769px]:gap-2! min-[769px]:text-sm!"
              >
                <CategoryIcon
                  category={category.value}
                  className={cn('size-3.5 sm:size-4', selectedCategory === category.value ? 'text-white' : 'text-jm-primary')}
                />
                {category.label}
              </OptionChip>
            ))}
          </div>
        </div>
      </section>

      <div className="mx-auto w-full max-w-[1600px] px-2 pt-2.5 sm:px-4 sm:pt-4 lg:px-6 lg:pt-5 2xl:px-10">
        {/* Aviso de la cotización única: sin cotización vigente no se muestran precios ni se puede comprar. */}
        {fx.notice && (
          <p role="status" className="mb-4 rounded-xl bg-jm-lavender-soft px-3.5 py-2.5 text-[13px] text-jm-text">
            {fx.notice}
          </p>
        )}
        <div className="grid w-full grid-cols-1 gap-5 lg:grid-cols-[224px_1fr] 2xl:gap-7">
          {/* Filters Sidebar */}
          <aside className="hidden lg:block" aria-label="Filtros">
            <div className="jm-card sticky top-24 space-y-6 p-5">
              <h2 className="flex items-center gap-2 text-base font-semibold text-jm-text">
                <SlidersHorizontal className="size-4 text-jm-primary" aria-hidden />
                Filtros
              </h2>
              {filterGroup('Para quién', genderFilters, selectedGender, setSelectedGender)}
              <div className="h-px bg-jm-border" />
              {filterGroup('Material', materialFilters, selectedMaterial, setSelectedMaterial)}
              {hasActiveFilters && (
                <Button variant="ghost" size="sm" onClick={clearAll} className="w-full text-jm-primary">
                  <RotateCcw className="size-4" />
                  Limpiar filtros
                </Button>
              )}
            </div>
          </aside>

          {/* Products Grid */}
          <div className="min-w-0">
            {loading ? (
              <div className="grid w-full grid-cols-2 gap-2 sm:gap-3 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 2xl:gap-4" role="status" aria-label="Cargando productos">
                {Array.from({ length: 8 }).map((_, i) => (
                  <ProductCardSkeleton key={i} />
                ))}
              </div>
            ) : filteredProducts.length === 0 && showNovelties && baseProducts.length === 0 ? (
              <div className="jm-card">
                <EmptyState
                  icon={Sparkles}
                  title="Aún no hay novedades"
                  description={`Aquí aparecen los productos durante los ${NOVELTY_DAYS} días siguientes a su publicación o a su última actualización.`}
                  action={<Button onClick={openFullCatalog}>Ver toda la colección</Button>}
                />
              </div>
            ) : filteredProducts.length === 0 ? (
              <div className="jm-card">
                <EmptyState
                  icon={SearchX}
                  title="No se encontraron productos"
                  description="Prueba con otra categoría, otro material o una búsqueda diferente."
                  action={
                    <Button onClick={clearAll}>
                      Limpiar filtros
                    </Button>
                  }
                />
              </div>
            ) : (
              <ul className="grid w-full grid-cols-2 gap-2 sm:gap-3 md:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 2xl:gap-4">
                {filteredProducts.map((product, index) => (
                  <ProductCard key={product.id} product={product} now={now} index={index} onAddToCart={requestAdd} />
                ))}
              </ul>
            )}

            {/* «También te puede gustar»: SIEMPRE después de los resultados, del mensaje «No se encontraron
                productos» o del aviso «Aún no hay novedades». Fuera de esa cadena condicional a propósito:
                ninguna búsqueda ni filtro la oculta.
                - Catálogo: selección estable por sesión e independiente de búsquedas y filtros.
                - «Novedades»: excluye TODAS las novedades vigentes (también las ocultas por filtros) y no muestra «Nuevo». */}
            {!loading && (
              <RecommendedProducts
                products={products}
                excludeIds={showNovelties ? noveltyIds : NO_EXCLUSIONS}
                context={showNovelties ? 'novedades' : 'catalogo'}
                hideNewBadge={showNovelties}
              />
            )}
          </div>
        </div>
      </div>

      <Sheet
        open={showFilter}
        onOpenChange={setShowFilter}
        title="Filtrar productos"
        description={`Paso ${filterStep} de 3 · ${filterSteps[filterStep - 1]}`}
      >
          <div className="mb-5 flex gap-1.5" aria-hidden>
            {filterSteps.map((step, i) => (
              <span
                key={step}
                className={cn('h-1.5 flex-1 rounded-full transition-colors duration-300', i < filterStep ? 'bg-jm-primary' : 'bg-jm-lavender')}
              />
            ))}
          </div>

          {filterStep === 1 && (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {categories.slice(1).map((category) => (
                <OptionChip
                  key={category.value}
                  selected={selectedCategory === category.value}
                  onClick={() => {
                    setSelectedCategory(category.value);
                    setTimeout(() => setFilterStep(2), 300);
                  }}
                  className="normal-case"
                >
                  <CategoryIcon
                    category={category.value}
                    className={selectedCategory === category.value ? 'text-white' : 'text-jm-primary'}
                  />
                  {category.label}
                </OptionChip>
              ))}
            </div>
          )}

          {filterStep === 2 && (
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {materialFilters.slice(1).map((material) => (
                <OptionChip
                  key={material.value}
                  selected={selectedMaterial === material.value}
                  onClick={() => {
                    setSelectedMaterial(material.value);
                    setTimeout(() => setFilterStep(3), 300);
                  }}
                  className="normal-case"
                >
                  {material.label}
                </OptionChip>
              ))}
            </div>
          )}

          {filterStep === 3 && (
            <div className="grid grid-cols-2 gap-2.5">
              {genderFilters.map((gender) => (
                <OptionChip
                  key={gender.value}
                  selected={selectedGender === gender.value}
                  onClick={() => {
                    setSelectedGender(gender.value);
                    setTimeout(() => {
                      setShowFilter(false);
                      setFilterStep(1);
                    }, 300);
                  }}
                  className="normal-case"
                >
                  {gender.label}
                </OptionChip>
              ))}
            </div>
          )}
      </Sheet>

      {optionsSheet}

    </div>
  );
}
