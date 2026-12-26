import type { ComponentProps } from 'react';
import { cn } from '../ui/utils';

type Props = ComponentProps<'button'> & { selected: boolean; size?: 'sm' | 'md' };

/** Opción seleccionable (material, talla, largo, filtro). Expone su estado con aria-pressed. */
export function OptionChip({ selected, size = 'md', className, type = 'button', ...props }: Props) {
  return (
    <button
      type={type}
      aria-pressed={selected}
      className={cn(
        'inline-flex items-center justify-center gap-1.5 rounded-full border font-medium whitespace-nowrap capitalize',
        'transition-[background-color,border-color,color,box-shadow,transform] duration-200 ease-jm-out active:scale-[0.97]',
        size === 'sm' ? 'h-9 px-3.5 text-sm' : 'h-11 min-w-11 px-4 text-sm',
        selected
          ? 'border-jm-primary bg-jm-primary text-white shadow-jm-sm'
          : 'border-jm-border bg-white text-jm-text hover:border-jm-accent hover:bg-jm-lavender-soft hover:text-jm-primary',
        className
      )}
      {...props}
    />
  );
}
