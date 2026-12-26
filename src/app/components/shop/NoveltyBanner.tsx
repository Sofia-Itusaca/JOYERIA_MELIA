import { ArrowRight, Gem } from 'lucide-react';
import { Link } from 'react-router-dom';

import type { Product } from '../../types';
import { productImage } from '../../../lib/novelty';
import { cn } from '../ui/utils';
import { ProductPhoto } from './ProductPhoto';

type Props = {
  /** Producto real creado o modificado más recientemente (latestProduct). */
  product: Product | null;
  loading: boolean;
  onExplore: () => void;
  className?: string;
};

/**
 * Banner de novedades del catálogo: fondo lavanda luminoso, texto a la izquierda y la fotografía
 * del producto más reciente a la derecha, con el mismo protagonismo que el texto.
 */
export function NoveltyBanner({ product, loading, onExplore, className }: Props) {
  const image = product ? productImage(product) : '';
  const frame =
    'h-[124px] w-full rounded-[14px] min-[390px]:h-[132px] min-[430px]:h-[140px] sm:h-[176px] sm:rounded-[18px] lg:h-[220px] xl:h-[248px]';

  return (
    <section
      aria-labelledby="novelty-banner-title"
      className={cn(
        'jm-banner-light relative grid grid-cols-[minmax(0,1fr)_minmax(0,1.04fr)] items-center gap-2 overflow-hidden rounded-[20px] border border-white/80 p-2 shadow-jm-sm sm:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)] sm:gap-4 sm:rounded-[24px] sm:p-3 lg:grid-cols-[minmax(0,0.85fr)_minmax(0,1.15fr)] lg:gap-6 lg:p-4',
        className
      )}
    >
      <div className="relative z-10 flex min-w-0 flex-col py-0.5 pl-1.5 sm:py-1 sm:pl-4 lg:pl-8">
        <p className="flex items-center gap-1.5 whitespace-nowrap text-[8.5px] font-semibold tracking-[0.18em] text-jm-primary min-[390px]:text-[9px] min-[390px]:tracking-[0.22em] sm:gap-2 sm:text-[11px] sm:tracking-[0.26em]">
          <span aria-hidden className="h-px w-3 bg-jm-accent sm:w-6" />
          NUEVA COLECCIÓN
        </p>
        <h2 id="novelty-banner-title" className="mt-1 leading-[0.98] sm:mt-2">
          <span className="block text-[1.15rem] font-semibold tracking-tight text-jm-primary-deep min-[390px]:text-[1.25rem] min-[430px]:text-[1.35rem] sm:text-[2rem] lg:text-[2.2rem] xl:text-[2.6rem]">
            Elegancia
          </span>{' '}
          <span className="jm-serif block text-[1.4rem] italic text-jm-secondary min-[390px]:text-[1.5rem] min-[430px]:text-[1.65rem] sm:text-[2.4rem] lg:text-[2.65rem] xl:text-[3.1rem]">
            atemporal
          </span>
        </h2>
        <p className="mt-1 max-w-[32ch] text-[10.5px] leading-[1.35] text-jm-primary-deep/80 min-[390px]:text-[11px] sm:mt-2 sm:text-[13.5px] sm:leading-snug lg:max-w-[52ch] lg:text-pretty lg:text-[14.5px]">
          Diseños que realzan tu estilo y hacen especiales tus momentos
        </p>
        <button
          type="button"
          onClick={onExplore}
          className="mt-2 inline-flex h-8 w-fit max-w-full items-center gap-1 whitespace-nowrap rounded-full bg-jm-primary px-2.5 text-[10.5px] font-semibold min-[390px]:px-3 min-[390px]:text-[11px] text-white shadow-jm-sm transition-[background-color,transform,box-shadow] duration-200 ease-jm-out hover:bg-jm-primary-hover hover:shadow-jm-md active:scale-[0.97] focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-jm-accent/60 sm:mt-3.5 sm:h-10 sm:gap-1.5 sm:px-5 sm:text-sm"
        >
          Explorar colección
          <ArrowRight className="size-3 shrink-0 text-white min-[390px]:size-3.5 sm:size-4" aria-hidden />
        </button>
      </div>

      <div className="relative z-10 min-w-0">
        {loading ? (
          <div className={cn(frame, 'jm-skeleton')} data-testid="novelty-banner-loading" />
        ) : product && image ? (
          <Link
            to={`/producto/${product.id}`}
            aria-label={`Ver ${product.name}`}
            className={cn(
              frame,
              'group block overflow-hidden bg-white shadow-jm-md ring-1 ring-white focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-jm-accent'
            )}
          >
            <ProductPhoto
              src={image}
              alt={product.name}
              // Foto principal visible al entrar: se pide de inmediato y con prioridad alta.
              priority
              data-testid="novelty-banner-image"
              className="h-full w-full"
              imgClassName="transition-transform duration-700 ease-jm-out group-hover:scale-[1.04]"
            />
          </Link>
        ) : (
          <div className={cn(frame, 'grid place-items-center bg-white/70')}>
            <Gem className="size-10 text-jm-accent" aria-hidden />
          </div>
        )}
      </div>
    </section>
  );
}
