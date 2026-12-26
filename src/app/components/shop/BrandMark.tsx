import { cn } from '../ui/utils';

type Props = { className?: string; tone?: 'dark' | 'light'; size?: 'sm' | 'md' };

/** Logo + nombre de la marca. El nombre usa Poppins semibold (.jm-wordmark) en toda la app. */
export function BrandMark({ className, tone = 'dark', size = 'md' }: Props) {
  const small = size === 'sm';
  return (
    <span className={cn('inline-flex items-center', small ? 'gap-2' : 'gap-2.5', className)}>
      <span
        className={cn(
          'grid shrink-0 place-items-center rounded-full bg-white ring-1 ring-jm-border',
          small ? 'size-8 shadow-jm-xs' : 'size-9 shadow-jm-sm'
        )}
      >
        <img src="/logo.png" alt="" className={small ? 'size-6 object-contain' : 'size-7 object-contain'} />
      </span>
      <span
        className={cn(
          'jm-wordmark',
          small ? 'text-[1.0625rem]' : 'text-[1.0625rem] md:text-[1.25rem]',
          tone === 'dark' ? 'text-jm-primary-deep' : 'text-white'
        )}
      >
        Joyas Meliá
      </span>
    </span>
  );
}
