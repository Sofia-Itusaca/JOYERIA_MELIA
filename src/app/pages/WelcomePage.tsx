import { Link } from 'react-router-dom';
import { Button } from '../components/ui/button';
import { useApp } from '../context/AppContext';
import { mockProducts } from '../data/mock-data';
import { FullCatalogLink, useOpenFullCatalog } from '../navigation/fullCatalog';
import { MapPin, Phone, Clock, Facebook, Instagram, Twitter, ArrowUpRight, ArrowRight } from 'lucide-react';
import { cn } from '../components/ui/utils';

// Accesos a las categorías que ya existen en el catálogo (mismas rutas que el menú).
const collections = [
  { label: 'Anillos', path: '/catalogo?category=rings', tone: 'mesh', span: 'col-span-2 row-span-2' },
  { label: 'Collares', path: '/catalogo?category=necklaces', tone: 'lavender', span: 'col-span-2 md:col-span-1' },
  { label: 'Pulseras', path: '/catalogo?category=bracelets', tone: 'white', span: 'col-span-1' },
  { label: 'Aretes', path: '/catalogo?category=earrings', tone: 'white', span: 'col-span-1' },
  { label: 'Relojes', path: '/catalogo?category=watches', tone: 'lavender', span: 'col-span-2 md:col-span-1' },
] as const;

// Muestras de color de cada material confirmado (se pintan con CSS, no son fotos).
const materials = [
  { name: 'Oro 18k', swatch: 'linear-gradient(135deg,#f7e3a1 0%,#e2b955 45%,#b8862b 100%)' },
  { name: 'Plata 925', swatch: 'linear-gradient(135deg,#ffffff 0%,#d9dae1 45%,#9fa1ad 100%)' },
  { name: 'Oro Rosa', swatch: 'linear-gradient(135deg,#fbe0d6 0%,#e7ad9b 45%,#bf7e6d 100%)' },
  { name: 'Acero inoxidable', swatch: 'linear-gradient(135deg,#eef0f3 0%,#b5bbc3 45%,#6f7782 100%)' },
];

// Presentación visual del hero: fotos de producto de la colección de demostración
// (no fotos de un local), para no atribuir a la tienda un establecimiento ajeno.
const heroPieces = ['earrings', 'rings', 'necklaces']
  .map((category) => mockProducts.find((p) => p.category === category))
  .filter((p): p is (typeof mockProducts)[number] => Boolean(p?.materials?.[0]?.images?.[0]))
  .map((p) => ({ name: p.name, image: p.materials[0].images[0] }));

const socialClass =
  'grid size-11 place-items-center rounded-full bg-white/10 ring-1 ring-white/20 transition-colors duration-200 hover:bg-white hover:text-jm-primary';

export function WelcomePage() {
  const { storeInfo } = useApp();
  const openFullCatalog = useOpenFullCatalog();
  // Solo se muestra la información real disponible; los datos vacíos se ocultan.
  const { facebook, instagram, twitter } = storeInfo.socialMedia;
  const hasSocial = Boolean(facebook || instagram || twitter);
  const hasContact = Boolean(storeInfo.address || storeInfo.phone || storeInfo.whatsapp || hasSocial);
  // Con HashRouter, navegar a '/bienvenida#contact' no desplaza la página:
  // se desplaza directamente a la sección de contacto.
  const scrollToContact = () => document.getElementById('contact')?.scrollIntoView({ behavior: 'smooth' });

  return (
    <div className="w-full">
      {/* Hero Section */}
      <section className="jm-mesh relative overflow-hidden text-white">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 pb-14 pt-10 md:pb-20 md:pt-16 lg:grid-cols-[1.05fr_1fr] lg:gap-14 lg:px-8 lg:pb-24 lg:pt-20">
          <div className="max-w-2xl">
            <h1 className="animate-jm-rise text-[2.5rem] font-semibold leading-[1.05] tracking-[-0.03em] text-white sm:text-6xl lg:text-7xl">
              {storeInfo.welcomeTitle}
            </h1>
            <p
              className="mt-6 max-w-xl animate-jm-rise text-lg leading-relaxed text-white/85 md:text-xl"
              style={{ animationDelay: '90ms' }}
            >
              {storeInfo.welcomeText}
            </p>
            <div className="mt-9 flex animate-jm-rise flex-col gap-3 sm:flex-row" style={{ animationDelay: '180ms' }}>
              <Button
                size="lg"
                onClick={openFullCatalog}
                className="h-14 bg-white px-8 text-base text-jm-primary hover:bg-jm-lavender"
              >
                Explorar Colección
                <ArrowRight className="size-5" />
              </Button>
              {hasContact && (
                <Button
                  size="lg"
                  variant="outline"
                  onClick={scrollToContact}
                  className="jm-glass-dark h-14 !border-white/25 !bg-white/10 px-8 text-base !text-white shadow-none hover:!bg-white/20"
                >
                  Contáctanos
                </Button>
              )}
            </div>
          </div>

          <div className="relative animate-jm-rise" style={{ animationDelay: '120ms' }}>
            <div className="grid aspect-[4/3] grid-cols-[1.25fr_1fr] grid-rows-2 gap-3 lg:aspect-[4/5]">
              {heroPieces.map((piece, i) => (
                <div
                  key={piece.name}
                  className={cn(
                    'relative overflow-hidden rounded-[28px] bg-white/10 shadow-jm-lg ring-1 ring-white/25',
                    i === 0 && 'row-span-2'
                  )}
                >
                  <img src={piece.image} alt={piece.name} className="h-full w-full object-cover" />
                  <div className="absolute inset-0 bg-gradient-to-t from-jm-primary/35 via-transparent to-transparent" />
                </div>
              ))}
            </div>
            <div className="jm-glass absolute -bottom-5 left-4 right-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-2xl !bg-white/85 px-4 py-3 text-sm text-jm-text sm:left-6 sm:right-auto">
              <span className="size-2 rounded-full bg-jm-vibrant" aria-hidden />
              Oro 18k · Plata 925 · Oro rosa · Acero
            </div>
          </div>
        </div>
      </section>

      {/* Colecciones (bento) */}
      <section className="mx-auto max-w-7xl px-5 pt-16 md:pt-24 lg:px-8" aria-labelledby="collections-title">
        <div className="mb-8 flex items-end justify-between gap-4">
          <h2 id="collections-title" className="text-3xl font-semibold text-jm-text md:text-4xl">
            Colecciones
          </h2>
          <FullCatalogLink className="hidden items-center gap-1 text-sm font-medium text-jm-primary hover:underline sm:inline-flex">
            Ver todo el catálogo
            <ArrowRight className="size-4" />
          </FullCatalogLink>
        </div>
        <div className="grid auto-rows-[9.5rem] grid-cols-2 gap-3 md:auto-rows-[11rem] md:grid-cols-4 md:gap-4">
          {collections.map((c) => (
            <Link
              key={c.label}
              to={c.path}
              className={cn(
                'group relative flex flex-col justify-between overflow-hidden rounded-3xl p-5 transition-[translate,box-shadow] duration-300 ease-jm-out hover:-translate-y-1 hover:shadow-jm-md md:p-6',
                c.span,
                c.tone === 'mesh' && 'jm-mesh text-white',
                c.tone === 'lavender' && 'bg-jm-lavender text-jm-primary',
                c.tone === 'white' && 'border border-jm-border bg-white text-jm-text'
              )}
            >
              <span
                className={cn(
                  'grid size-10 place-items-center self-end rounded-full transition-colors duration-300',
                  c.tone === 'mesh' ? 'bg-white/15 group-hover:bg-jm-vibrant group-hover:text-jm-text' : 'bg-white group-hover:bg-jm-vibrant group-hover:text-jm-text'
                )}
              >
                <ArrowUpRight className="size-5" aria-hidden />
              </span>
              <span className={cn('font-semibold tracking-tight', c.tone === 'mesh' ? 'text-4xl md:text-5xl' : 'text-2xl md:text-[1.75rem]')}>
                {c.label}
              </span>
            </Link>
          ))}
        </div>
      </section>

      {/* Materials Section */}
      <section className="mx-auto max-w-7xl px-5 pt-16 md:pt-24 lg:px-8">
        <div className="jm-mesh-soft rounded-[32px] border border-jm-border px-5 py-12 md:px-12 md:py-16">
          <div className="mx-auto max-w-2xl text-center">
            <h2 className="mb-4 text-3xl font-semibold text-jm-text md:text-4xl">
              Nuestros materiales
            </h2>
            <p className="text-lg leading-relaxed text-jm-muted-strong">
              {storeInfo.materialsText}
            </p>
          </div>

          <ul className="mx-auto mt-10 grid max-w-4xl grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
            {materials.map((material) => (
              <li key={material.name} className="flex flex-col items-center rounded-3xl bg-white/85 p-5 text-center shadow-jm-sm md:p-6">
                <span
                  aria-hidden
                  className="mb-4 size-14 rounded-full shadow-[inset_0_2px_4px_rgb(255_255_255/0.7),0_6px_14px_-6px_rgb(36_29_45/0.35)] md:size-16"
                  style={{ background: material.swatch }}
                />
                <span className="font-semibold text-jm-text">{material.name}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Contact Section */}
      <section id="contact" className="mx-auto max-w-7xl scroll-mt-24 px-5 pt-16 md:pt-24 lg:px-8">
        <div className="jm-mesh overflow-hidden rounded-[32px] px-6 py-12 text-white md:px-12 md:py-14">
          <h2 className="mb-10 text-3xl font-semibold text-white md:text-4xl">
            Visítanos
          </h2>

          <div className="grid gap-10 md:grid-cols-2">
            <div className="space-y-6">
              {storeInfo.address && (
                <div className="flex items-start gap-4">
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white/10 ring-1 ring-white/20">
                    <MapPin className="size-5" aria-hidden />
                  </span>
                  <div>
                    <h3 className="mb-1 font-semibold text-white">Dirección</h3>
                    <p className="text-white/80">{storeInfo.address}</p>
                  </div>
                </div>
              )}

              {(storeInfo.phone || storeInfo.whatsapp) && (
                <div className="flex items-start gap-4">
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white/10 ring-1 ring-white/20">
                    <Phone className="size-5" aria-hidden />
                  </span>
                  <div>
                    <h3 className="mb-1 font-semibold text-white">Teléfono</h3>
                    {storeInfo.phone && <p className="text-white/80">{storeInfo.phone}</p>}
                    {storeInfo.whatsapp && <p className="text-white/80">WhatsApp: {storeInfo.whatsapp}</p>}
                  </div>
                </div>
              )}

              {storeInfo.schedule && (
                <div className="flex items-start gap-4">
                  <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white/10 ring-1 ring-white/20">
                    <Clock className="size-5" aria-hidden />
                  </span>
                  <div>
                    <h3 className="mb-1 font-semibold text-white">Horario</h3>
                    <p className="text-white/80">{storeInfo.schedule}</p>
                  </div>
                </div>
              )}

              {hasSocial && (
              <div className="pt-2">
                <h3 className="mb-3 font-semibold text-white">Síguenos</h3>
                <div className="flex gap-3">
                  {facebook && (
                    <a href={facebook} target="_blank" rel="noopener noreferrer" aria-label="Facebook" className={socialClass}>
                      <Facebook className="size-5" />
                    </a>
                  )}
                  {instagram && (
                    <a href={instagram} target="_blank" rel="noopener noreferrer" aria-label="Instagram" className={socialClass}>
                      <Instagram className="size-5" />
                    </a>
                  )}
                  {twitter && (
                    <a href={twitter} target="_blank" rel="noopener noreferrer" aria-label="X (Twitter)" className={socialClass}>
                      <Twitter className="size-5" />
                    </a>
                  )}
                </div>
              </div>
              )}
            </div>

            <div className="jm-glass-dark rounded-3xl p-7 md:p-8">
              <h3 className="mb-3 text-xl font-semibold text-white">¿Tienes preguntas?</h3>
              {/* El texto remite a canales de contacto: solo se muestra si existe alguno. */}
              {hasContact && (
                <p className="mb-6 text-white/80">
                  Nuestro equipo está listo para ayudarte. Contáctanos por teléfono, WhatsApp o visítanos en nuestra tienda.
                </p>
              )}
              <Button
                size="lg"
                onClick={openFullCatalog}
                className="mt-2 w-full bg-white text-jm-primary hover:bg-jm-lavender"
              >
                Explorar Colección
              </Button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
