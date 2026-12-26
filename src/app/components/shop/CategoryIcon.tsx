import type { SVGProps } from 'react';
import { Watch } from 'lucide-react';
import { cn } from '../ui/utils';

/*
 * Iconos de categoría. Lucide no incluye anillo, collar, pulsera ni aretes,
 * así que se dibujan aquí con el mismo trazo que Lucide (24×24, stroke 2, extremos redondeados)
 * para que convivan con Watch sin diferencias de estilo.
 */
type IconProps = SVGProps<SVGSVGElement>;

const base = (props: IconProps) => ({
  xmlns: 'http://www.w3.org/2000/svg',
  viewBox: '0 0 24 24',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 2,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
  ...props,
});

function RingIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="12" cy="15" r="6" />
      <path d="M10 3h4l1.5 2L12 9 8.5 5z" />
    </svg>
  );
}

function NecklaceIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <path d="M4 3c0 6.5 3.6 10.5 8 10.5S20 9.5 20 3" />
      <path d="m12 15.5-2.2 2.75L12 21l2.2-2.75z" />
    </svg>
  );
}

function BraceletIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <ellipse cx="12" cy="12" rx="9.5" ry="5.5" />
      <ellipse cx="12" cy="11" rx="6.5" ry="3" />
    </svg>
  );
}

function EarringsIcon(props: IconProps) {
  return (
    <svg {...base(props)}>
      <circle cx="6.5" cy="4" r="1.5" />
      <path d="M6.5 5.5V9" />
      <path d="M6.5 9C4.8 11.4 4 13 4 14.4a2.5 2.5 0 0 0 5 0C9 13 8.2 11.4 6.5 9z" />
      <circle cx="17.5" cy="4" r="1.5" />
      <path d="M17.5 5.5V9" />
      <path d="M17.5 9c-1.7 2.4-2.5 4-2.5 5.4a2.5 2.5 0 0 0 5 0c0-1.4-.8-3-2.5-5.4z" />
    </svg>
  );
}

const icons = {
  rings: RingIcon,
  necklaces: NecklaceIcon,
  bracelets: BraceletIcon,
  earrings: EarringsIcon,
  watches: Watch,
} as const;

/** Icono decorativo de una categoría del catálogo (el texto del botón da el nombre accesible). */
export function CategoryIcon({ category, className }: { category: string; className?: string }) {
  const Icon = icons[category as keyof typeof icons];
  if (!Icon) return null;
  return <Icon aria-hidden className={cn('size-4 shrink-0', className)} />;
}
