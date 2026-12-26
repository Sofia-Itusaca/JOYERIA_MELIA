import type { ReactNode } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { X } from 'lucide-react';
import { cn } from '../ui/utils';

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: ReactNode;
  description?: ReactNode;
  children: ReactNode;
  /** bottom: hoja inferior en móvil y modal centrado desde sm. center: siempre centrado. */
  variant?: 'bottom' | 'center';
  className?: string;
};

/**
 * Modal accesible compartido (foco atrapado, Escape, título anunciado).
 * En móvil se muestra como hoja inferior para usarlo con una sola mano.
 */
export function Sheet({ open, onOpenChange, title, description, children, variant = 'bottom', className }: Props) {
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-jm-text/45 backdrop-blur-[3px] animate-jm-fade" />
        <DialogPrimitive.Content
          className={cn(
            'fixed z-50 flex max-h-[88dvh] flex-col overflow-hidden bg-white shadow-jm-lg outline-none',
            variant === 'bottom'
              ? 'inset-x-0 bottom-0 rounded-t-[28px] animate-jm-sheet sm:inset-x-auto sm:bottom-auto sm:left-1/2 sm:top-1/2 sm:w-[calc(100%-2rem)] sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-[28px] sm:animate-jm-fade'
              : 'left-1/2 top-1/2 w-[calc(100%-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 rounded-[28px] animate-jm-fade',
            className
          )}
        >
          {variant === 'bottom' && (
            <span aria-hidden className="mx-auto mt-2.5 h-1.5 w-11 shrink-0 rounded-full bg-jm-border sm:hidden" />
          )}
          <div className="flex items-start justify-between gap-4 px-6 pt-5 pb-3">
            <div>
              <DialogPrimitive.Title className="text-lg font-semibold text-jm-text">{title}</DialogPrimitive.Title>
              {description ? (
                <DialogPrimitive.Description className="mt-1 text-sm text-jm-muted-strong">{description}</DialogPrimitive.Description>
              ) : (
                <DialogPrimitive.Description className="sr-only">{title}</DialogPrimitive.Description>
              )}
            </div>
            <DialogPrimitive.Close
              aria-label="Cerrar"
              className="-mr-2 grid size-10 shrink-0 place-items-center rounded-full text-jm-muted-strong transition-colors hover:bg-jm-lavender-soft hover:text-jm-primary"
            >
              <X className="size-5" />
            </DialogPrimitive.Close>
          </div>
          <div className="overflow-y-auto px-6 pb-[calc(1.5rem+env(safe-area-inset-bottom))]">{children}</div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
