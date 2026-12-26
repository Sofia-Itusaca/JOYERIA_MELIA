import type { ReactNode } from 'react';
import { BrandMark } from './BrandMark';
import { FullCatalogLink } from '../../navigation/fullCatalog';

const brandLinkClass =
  '-m-1 inline-flex cursor-pointer self-start rounded-full p-1 transition-opacity duration-200 hover:opacity-80';

/** Marco común de acceso: panel de marca con gradient mesh + tarjeta del formulario. */
export function AuthLayout({ title, subtitle, children }: { title: string; subtitle?: ReactNode; children: ReactNode }) {
  return (
    <div className="mx-auto flex w-full max-w-5xl items-start justify-center px-4 pb-16 pt-6 md:pt-12">
      <div className="grid w-full overflow-hidden rounded-[28px] border border-jm-border bg-white shadow-jm-lg md:grid-cols-[1fr_1.05fr]">
        <div className="jm-mesh relative hidden flex-col justify-between p-10 text-white md:flex">
          <FullCatalogLink aria-label="Joyas Meliá, ver todo el catálogo" className={brandLinkClass}>
            <BrandMark tone="light" />
          </FullCatalogLink>
          <div>
            <p className="text-3xl font-semibold leading-tight text-balance">
              Oro 18k, plata 925, oro rosa y acero inoxidable.
            </p>
            <p className="mt-3 text-sm text-white/80">Elige tu pieza desde el celular y paga cuando llegue.</p>
          </div>
        </div>
        <div className="p-6 sm:p-10">
          <div className="jm-mesh -mx-6 -mt-6 mb-7 flex items-center px-6 py-5 sm:-mx-10 sm:-mt-10 sm:px-10 md:hidden">
            <FullCatalogLink aria-label="Joyas Meliá, ver todo el catálogo" className={brandLinkClass}>
            <BrandMark tone="light" />
          </FullCatalogLink>
          </div>
          <h1 className="text-2xl font-semibold text-jm-text md:text-3xl">{title}</h1>
          {subtitle && <div className="mt-2 text-sm text-jm-muted-strong">{subtitle}</div>}
          <div className="mt-7">{children}</div>
        </div>
      </div>
    </div>
  );
}
