import type { ComponentProps } from 'react';
import * as PopoverPrimitive from '@radix-ui/react-popover';
import { X } from 'lucide-react';
import { cn } from './utils';

export const Popover = PopoverPrimitive.Root;
export const PopoverTrigger = PopoverPrimitive.Trigger;

/** Ventanita de ayuda: se cierra con la X, tocando fuera o con Escape, y se mantiene dentro de la pantalla. */
export function PopoverContent({ className, children, ...props }: ComponentProps<typeof PopoverPrimitive.Content>) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        side="top"
        align="end"
        sideOffset={8}
        // Deja libres la cabecera y la barra inferior fijas.
        collisionPadding={{ top: 72, right: 12, bottom: 96, left: 12 }}
        className={cn(
          'z-40 flex w-[min(20rem,calc(100vw-1.5rem))] items-start gap-2 rounded-2xl border border-jm-border bg-white py-3 pl-4 pr-2 text-[13px] leading-relaxed text-jm-text shadow-jm-lg outline-none animate-jm-fade',
          className
        )}
        {...props}
      >
        <div className="min-w-0 flex-1 py-1">{children}</div>
        <PopoverPrimitive.Close
          aria-label="Cerrar ayuda"
          className="grid size-9 shrink-0 place-items-center rounded-full text-jm-muted-strong transition-colors hover:bg-jm-lavender-soft hover:text-jm-primary"
        >
          <X className="size-4" aria-hidden />
        </PopoverPrimitive.Close>
      </PopoverPrimitive.Content>
    </PopoverPrimitive.Portal>
  );
}
