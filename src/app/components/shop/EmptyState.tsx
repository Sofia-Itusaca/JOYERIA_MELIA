import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '../ui/utils';

type Props = {
  icon: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: ReactNode;
  className?: string;
};

/** Estado vacío con icono en halo lavanda, título, texto de ayuda y acción opcional. */
export function EmptyState({ icon: Icon, title, description, action, className }: Props) {
  return (
    <div className={cn('flex flex-col items-center justify-center text-center px-6 py-14', className)}>
      <div className="mb-5 grid size-16 place-items-center rounded-full bg-jm-lavender text-jm-primary">
        <Icon className="size-7" aria-hidden />
      </div>
      <p className="text-lg font-semibold text-jm-text">{title}</p>
      {description && <div className="mt-1.5 max-w-sm text-sm text-jm-muted-strong">{description}</div>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
