import { useCallback, type MouseEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';

/*
 * Acceso único al catálogo completo.
 * Navega a /catalogo con una marca de reinicio en el estado de la navegación;
 * CatalogPage la detecta y aplica su propio clearAll() (categoría, destinatario,
 * material y búsqueda). No hay una segunda implementación de filtros ni recarga de la app.
 */
export const FULL_CATALOG_PATH = '/catalogo';

type ResetState = { resetCatalog: number };

/** Devuelve la marca de reinicio si la navegación actual la trae. */
export function readCatalogReset(state: unknown): number | undefined {
  const value = (state as Partial<ResetState> | null)?.resetCatalog;
  return typeof value === 'number' ? value : undefined;
}

export function useOpenFullCatalog() {
  const navigate = useNavigate();
  return useCallback(() => {
    const state: ResetState = { resetCatalog: Date.now() };
    navigate(FULL_CATALOG_PATH, { state });
  }, [navigate]);
}

type LinkProps = {
  children: ReactNode;
  className?: string;
  'aria-label'?: string;
  onNavigate?: () => void;
  /** Al activarlo con ratón o toque, suelta el foco para que no quede un anillo persistente.
   *  Con teclado (Enter, `detail === 0`) conserva el foco y su indicador visible. Por defecto, desactivado. */
  blurOnPointer?: boolean;
};

/**
 * Enlace real (href, teclado, abrir en pestaña nueva) que, en un clic normal,
 * abre el catálogo completo con los filtros reiniciados.
 */
export function FullCatalogLink({ children, className, onNavigate, blurOnPointer = false, ...rest }: LinkProps) {
  const openFullCatalog = useOpenFullCatalog();
  const handleClick = (e: MouseEvent<HTMLAnchorElement>) => {
    // Respeta Ctrl/Cmd/Shift/clic central: el navegador abre la ruta tal cual.
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    if (blurOnPointer && e.detail > 0) e.currentTarget.blur();
    onNavigate?.();
    openFullCatalog();
  };
  return (
    <Link to={FULL_CATALOG_PATH} onClick={handleClick} className={className} aria-label={rest['aria-label']}>
      {children}
    </Link>
  );
}
