import { Link, useNavigate } from 'react-router-dom';
import { ShoppingCart, User, Menu, X, Heart } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useState } from 'react';
import { createPortal } from 'react-dom';
import { BrandMark } from './shop/BrandMark';
import { cn } from './ui/utils';
import { FullCatalogLink } from '../navigation/fullCatalog';
import { useFavorites } from '../context/FavoritesContext';

// Colecciones del menú hamburguesa (debajo de «Me gustan»).
const menuLinks = [
  { name: 'Para ellas', path: '/catalogo?gender=ella' },
  { name: 'Para ellos', path: '/catalogo?gender=ellos' },
  { name: 'Babys', path: '/catalogo?gender=babys' },
];

const iconButton =
  'relative grid size-10 place-items-center rounded-full text-jm-text transition-colors duration-200 hover:bg-jm-lavender-soft hover:text-jm-primary';

/**
 * Encabezado minimalista, igual en móvil, tablet y escritorio:
 * marca a la izquierda; cuenta, carrito y menú a la derecha.
 * La búsqueda, las categorías y los filtros viven en el catálogo.
 */
export function Header() {
  const { currentUser, cart, toggleCart } = useApp();
  const navigate = useNavigate();
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const { count: favoritesCount } = useFavorites();

  const cartItemsCount = cart.reduce((sum, item) => sum + item.quantity, 0);

  return (
    <header className="jm-glass sticky top-0 z-40 w-full !rounded-none !border-x-0 !border-t-0 !border-b-jm-border/80">
      <div className="relative mx-auto flex h-14 w-full max-w-[1600px] items-center justify-between gap-3 px-3 sm:px-4 lg:h-16 lg:px-8 2xl:px-12">
        {/* Logo: para cualquier usuario (también el administrador) abre el catálogo completo
            con búsqueda y filtros reiniciados. Solo navega: no toca la sesión ni los permisos. */}
        <FullCatalogLink
          aria-label="Joyas Meliá, ver todo el catálogo"
          // Sin anillo al tocar o hacer clic (suelta el foco); con teclado conserva el foco visible.
          blurOnPointer
          className="-m-1 shrink-0 cursor-pointer rounded-full p-1 transition-opacity duration-200 [-webkit-tap-highlight-color:transparent] hover:opacity-80 focus:outline-none focus-visible:outline-2 focus-visible:outline-solid focus-visible:outline-offset-2 focus-visible:outline-jm-secondary"
          onNavigate={() => setIsMenuOpen(false)}
        >
          <BrandMark size="sm" className="lg:hidden" />
          <BrandMark className="hidden lg:inline-flex" />
        </FullCatalogLink>

        <div className="-mr-1 flex items-center gap-1 lg:gap-1.5">
          {/* Perfil, carrito y menú son iguales para visitante, cliente y administrador.
              Perfil solo navega: /perfil decide qué mostrar según el rol y las rutas /admin
              siguen protegidas por RequireAdmin (permisos sin cambios). */}
          <button
            onClick={() => navigate(currentUser ? '/perfil' : '/login')}
            aria-label={currentUser ? 'Mi perfil' : 'Iniciar sesión'}
            className={iconButton}
          >
            <User className="size-5" />
          </button>

          <button onClick={toggleCart} aria-label={`Abrir carrito (${cartItemsCount} productos)`} className={iconButton}>
            <ShoppingCart className="size-5" />
            {cartItemsCount > 0 && (
              <span className="absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-jm-vibrant-strong px-1 text-[10.5px] font-medium leading-none text-white shadow-jm-xs ring-2 ring-white tabular">
                {cartItemsCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setIsMenuOpen(!isMenuOpen)}
            aria-label={isMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={isMenuOpen}
            aria-controls="site-menu"
            className={cn(iconButton, isMenuOpen && 'bg-jm-lavender-soft text-jm-primary')}
          >
            {isMenuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>

        {/* Menú hamburguesa */}
        {isMenuOpen && (
          <>
            {/* El fondo va al body: el desenfoque del header (backdrop-filter) encerraría
                un elemento fixed dentro de su propia caja y no cubriría la página. */}
            {createPortal(
              <button
                aria-hidden
                tabIndex={-1}
                className="fixed inset-0 top-14 z-30 cursor-default bg-jm-text/20 animate-jm-fade lg:top-16"
                onClick={() => setIsMenuOpen(false)}
              />,
              document.body
            )}
            <div
              id="site-menu"
              className="jm-glass absolute right-3 top-full z-50 mt-2 w-[min(280px,calc(100vw-1.5rem))] overflow-hidden rounded-3xl !bg-white/90 p-2 shadow-jm-lg animate-jm-rise sm:right-4 lg:right-8 2xl:right-12"
            >
              <nav aria-label="Colecciones" className="flex flex-col">
                {/* Primer elemento: favoritos del cliente */}
                <Link
                  to="/me-gustan"
                  onClick={() => setIsMenuOpen(false)}
                  className="flex h-12 items-center gap-2.5 rounded-2xl px-4 text-[15px] font-medium text-jm-text transition-colors hover:bg-jm-lavender-soft hover:text-jm-primary"
                >
                  <Heart className="size-[18px] text-jm-primary" aria-hidden />
                  Me gustan
                  {favoritesCount > 0 && (
                    <span className="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-jm-lavender px-1.5 text-[11px] font-semibold text-jm-primary tabular">
                      <span className="sr-only">(</span>{favoritesCount}<span className="sr-only"> guardados)</span>
                    </span>
                  )}
                </Link>
                {menuLinks.map((link) => (
                  <Link
                    key={link.path}
                    to={link.path}
                    onClick={() => setIsMenuOpen(false)}
                    className="flex h-12 items-center rounded-2xl px-4 text-[15px] font-medium text-jm-text transition-colors hover:bg-jm-lavender-soft hover:text-jm-primary"
                  >
                    {link.name}
                  </Link>
                ))}
              </nav>
            </div>
          </>
        )}
      </div>
    </header>
  );
}
