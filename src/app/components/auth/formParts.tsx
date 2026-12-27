import { useState, type ComponentProps, type ReactNode } from 'react';
import { AlertCircle, Eye, EyeOff, type LucideIcon } from 'lucide-react';
import { Input } from '../ui/input';
import { Label } from '../ui/label';

type FieldProps = Omit<ComponentProps<typeof Input>, 'id'> & { id: string; label: string; error?: string | null; hint?: string };

/** Campo con etiqueta, ayuda y error asociados para lectores de pantalla. */
export function Field({ id, label, error, hint, type = 'text', className, ...props }: FieldProps) {
  const [visible, setVisible] = useState(false);
  const isPassword = type === 'password';
  const describedBy = [error && `${id}-error`, hint && `${id}-hint`].filter(Boolean).join(' ') || undefined;
  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          id={id}
          type={isPassword && visible ? 'text' : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          className={isPassword ? 'pr-12' : className}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            aria-controls={id}
            className="absolute right-1.5 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full text-jm-muted-strong transition-colors hover:bg-jm-lavender-soft hover:text-jm-primary"
          >
            {visible ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
          </button>
        )}
      </div>
      {error && <p id={`${id}-error`} className="text-sm text-jm-danger">{error}</p>}
      {hint && <p id={`${id}-hint`} className="text-xs text-jm-muted-strong">{hint}</p>}
    </div>
  );
}

export function FormAlert({ children }: { children: ReactNode }) {
  return (
    <p role="alert" className="flex items-start gap-2 rounded-xl bg-jm-danger-soft px-3.5 py-3 text-sm text-jm-danger">
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
      <span>{children}</span>
    </p>
  );
}

/** Estado final de un paso (correo enviado, cuenta confirmada, enlace caducado…). */
export function StatusNotice({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return (
    <div role="status" className="flex items-start gap-3 rounded-2xl bg-jm-lavender-soft p-4">
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-jm-lavender text-jm-primary">
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 space-y-2 break-words text-sm leading-relaxed text-jm-text">{children}</div>
    </div>
  );
}

export const textLinkClass = 'font-medium text-jm-primary hover:underline';

/** Lleva el foco al primer campo con error. */
export function focusFirstError(ids: Array<[string, unknown]>) {
  const first = ids.find(([, error]) => error);
  if (first) document.getElementById(first[0])?.focus();
}
