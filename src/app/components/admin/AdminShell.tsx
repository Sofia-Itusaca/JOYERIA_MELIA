import type { ReactNode } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { LayoutGrid, PlusCircle, Receipt, UserRound } from 'lucide-react';
import { cn } from '../ui/utils';

type Props = {
  title: string;
  description?: ReactNode;
  /** Acciones a la derecha del título (botones). */
  actions?: ReactNode;
  /** Elemento encima del título (p. ej. «Volver al panel»). */
  eyebrow?: ReactNode;
  children: ReactNode;
};

const mainNav = [
  { to: '/admin', label: 'Productos', icon: LayoutGrid, match: (p: string) => p === '/admin' || p.startsWith('/admin/producto') },
  { to: '/admin/crear-producto', label: 'Nuevo producto', icon: PlusCircle, match: (p: string) => p.startsWith('/admin/crear-producto') },
  { to: '/admin/pedidos', label: 'Pedidos', icon: Receipt, match: (p: string) => p.startsWith('/admin/pedidos') },
];

// «Ver tienda» se retiró: la tienda sigue accesible desde el logo y el menú del encabezado.
const secondaryNav = [{ to: '/perfil', label: 'Mi perfil', icon: UserRound }];

/**
 * Armazón visual del panel de administración. Solo navegación entre rutas que ya
 * existen; el acceso lo sigue controlando RequireAdmin.
 */
export function AdminShell({ title, description, actions, eyebrow, children }: Props) {
  const { pathname } = useLocation();

  return (
    <div className="mx-auto w-full max-w-[1600px] px-4 pb-10 pt-4 lg:grid lg:grid-cols-[208px_minmax(0,1fr)] lg:gap-5 lg:px-5 lg:pt-6 xl:grid-cols-[224px_minmax(0,1fr)] xl:gap-6 xl:px-6 2xl:px-8">
      {/* Sidebar (escritorio) */}
      <aside className="hidden lg:block" aria-label="Panel de administración">
        <div className="jm-card sticky top-24 flex flex-col gap-1 p-3">
          <p className="px-3 pb-2 pt-1 text-xs font-semibold uppercase tracking-[0.12em] text-jm-muted-strong">Administración</p>
          {mainNav.map((item) => {
            const active = item.match(pathname);
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-medium transition-colors duration-200',
                  active ? 'bg-jm-primary text-white shadow-jm-sm' : 'text-jm-text hover:bg-jm-lavender-soft hover:text-jm-primary'
                )}
              >
                <Icon className="size-[18px]" aria-hidden />
                {item.label}
              </NavLink>
            );
          })}
          <div className="my-2 h-px bg-jm-border" />
          {secondaryNav.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className="flex h-10 items-center gap-3 rounded-xl px-3 text-sm text-jm-muted-strong transition-colors duration-200 hover:bg-jm-lavender-soft hover:text-jm-primary"
              >
                <Icon className="size-4" aria-hidden />
                {item.label}
              </NavLink>
            );
          })}
        </div>
      </aside>

      <div className="min-w-0">
        {/* Navegación (móvil y tablet) */}
        <nav aria-label="Panel de administración" className="jm-scroll-x -mx-4 mb-4 flex gap-2 px-4 pb-1 lg:hidden">
          {mainNav.map((item) => {
            const active = item.match(pathname);
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors',
                  active ? 'border-jm-primary bg-jm-primary text-white' : 'border-jm-border bg-white text-jm-text hover:border-jm-accent'
                )}
              >
                <Icon className="size-4" aria-hidden />
                {item.label}
              </NavLink>
            );
          })}
        </nav>

        <header className="mb-6 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div className="min-w-0">
            {eyebrow}
            <h1 className="text-[1.75rem] font-semibold leading-tight text-jm-text md:text-[2rem]">{title}</h1>
            {description && <div className="mt-1 text-sm text-jm-muted-strong">{description}</div>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2.5">{actions}</div>}
        </header>

        {children}
      </div>
    </div>
  );
}
