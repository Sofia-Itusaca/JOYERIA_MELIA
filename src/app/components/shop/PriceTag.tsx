import { cn } from '../ui/utils';
import { formatPEN } from '../../../lib/products';
import { formatUSD } from '../../../lib/pricing';

type Props = {
  /** Precio de venta en soles, ya calculado con la cotización vigente. null = sin cotización. */
  pen: number | null;
  /** Precio base en dólares (referencia secundaria). */
  usd?: number;
  size?: 'sm' | 'md' | 'lg';
  align?: 'start' | 'end';
  className?: string;
};

const penSize = { sm: 'text-base', md: 'text-lg', lg: 'text-3xl md:text-4xl' } as const;
const usdSize = { sm: 'text-[11px]', md: 'text-xs', lg: 'text-sm' } as const;

/** Precio en soles (S/) con la referencia en dólares debajo. No calcula: solo presenta. */
export function PriceTag({ pen, usd, size = 'md', align = 'start', className }: Props) {
  return (
    <div className={cn('flex flex-col gap-0.5 leading-none', align === 'end' && 'items-end', className)}>
      {pen === null ? (
        <span className={cn('font-medium text-jm-muted-strong', usdSize[size === 'lg' ? 'lg' : 'md'])}>Precio no disponible</span>
      ) : (
        <span data-price className={cn('font-semibold text-jm-primary-deep tracking-tight', penSize[size])}>
          {formatPEN(pen)}
        </span>
      )}
      {usd !== undefined ? (
        <span data-price className={cn('font-medium text-jm-muted-strong', usdSize[size])}>
          {formatUSD(usd)}
        </span>
      ) : null}
    </div>
  );
}
