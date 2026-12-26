import { useApp } from '../context/AppContext';
import { MapPin, Phone, Facebook, Instagram, Twitter } from 'lucide-react';
import { BrandMark } from './shop/BrandMark';
import { FullCatalogLink } from '../navigation/fullCatalog';

const socialClass =
  'grid size-9 place-items-center rounded-full bg-white/10 text-white ring-1 ring-white/15 transition-colors duration-200 hover:bg-white hover:text-jm-primary';

export function Footer() {
  const { storeInfo } = useApp();
  const currentYear = new Date().getFullYear();
  // Solo se muestra la información real disponible; sin datos, se oculta la sección.
  const hasContact = Boolean(storeInfo.address || storeInfo.phone);
  const { facebook, instagram, twitter } = storeInfo.socialMedia;
  const hasSocial = Boolean(facebook || instagram || twitter);

  return (
    <footer className="jm-mesh relative mt-6 overflow-hidden text-white sm:mt-10 md:mt-12">
      <div className="jm-safe-bottom mx-auto max-w-7xl px-4 pt-3.5 sm:px-5 sm:pt-6 md:pt-7 lg:px-8">
        <div className="grid gap-3 pb-2.5 sm:gap-5 sm:pb-5 md:grid-cols-[1.4fr_1fr_1fr] md:gap-8">
          {/* Brand */}
          <div className="max-w-sm">
            <FullCatalogLink
              aria-label="Joyas Meliá, ver todo el catálogo"
              className="-m-1 inline-flex cursor-pointer rounded-full p-1 transition-opacity duration-200 hover:opacity-80"
            >
              <BrandMark tone="light" size="sm" />
            </FullCatalogLink>
            {/* Solo materiales que existen en el catálogo; sin antigüedad ni cifras sin confirmar. */}
            <p className="mt-1 text-[12px] leading-snug text-white/80 sm:mt-2 sm:text-[13px] sm:leading-relaxed">
              Oro 18k, plata 925, oro rosa y acero inoxidable.
            </p>
          </div>

          {/* Contact */}
          {hasContact && (
            <div>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-white/70">Contacto</h3>
              <ul className="space-y-1.5 text-[13px]">
                {storeInfo.address && (
                  <li className="flex items-start gap-2.5">
                    <MapPin className="mt-0.5 size-4 shrink-0 text-jm-accent" aria-hidden />
                    <span className="text-white/85">{storeInfo.address}</span>
                  </li>
                )}
                {storeInfo.phone && (
                  <li className="flex items-center gap-2.5">
                    <Phone className="size-4 shrink-0 text-jm-accent" aria-hidden />
                    <a href={`tel:${storeInfo.phone}`} className="text-white/85 underline-offset-4 hover:text-white hover:underline">
                      {storeInfo.phone}
                    </a>
                  </li>
                )}
              </ul>
            </div>
          )}

          {/* Social Media */}
          {hasSocial && (
          <div>
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.12em] text-white/70">Síguenos</h3>
            <div className="flex gap-2">
              {facebook && (
                <a href={facebook} target="_blank" rel="noopener noreferrer" aria-label="Facebook" className={socialClass}>
                  <Facebook className="size-4" />
                </a>
              )}
              {instagram && (
                <a href={instagram} target="_blank" rel="noopener noreferrer" aria-label="Instagram" className={socialClass}>
                  <Instagram className="size-4" />
                </a>
              )}
              {twitter && (
                <a href={twitter} target="_blank" rel="noopener noreferrer" aria-label="X (Twitter)" className={socialClass}>
                  <Twitter className="size-4" />
                </a>
              )}
            </div>
          </div>
          )}
        </div>

        {/* Bottom Bar */}
        {/* Los enlaces «Política de Cookies» y «Aviso Legal» se ocultan hasta que
            existan esas páginas (antes apuntaban a href="#"). */}
        <div className="border-t border-white/15 py-2 sm:py-3.5">
          <p className="text-center text-[10.5px] text-white/70 sm:text-[11px] md:text-left md:text-xs">
            © {currentYear} Joyas Meliá. Todos los derechos reservados.
          </p>
        </div>
      </div>
    </footer>
  );
}
