import { Link } from 'react-router-dom';
import { Clock } from 'lucide-react';
import { AuthLayout } from '../components/shop/AuthLayout';
import { buttonVariants } from '../components/ui/button';

/**
 * El registro público aún NO está habilitado.
 *
 * El formulario anterior creaba un usuario ficticio solo en el navegador (sin
 * cuenta real). Se sustituye por este aviso hasta implementar el registro con
 * Supabase Auth (signUp + confirmación por correo), que requiere decisiones y
 * configuración pendientes: activar el proveedor de registro y configurar SMTP.
 */
export function RegisterPage() {
  return (
    <AuthLayout title="Crear Cuenta">
      <div className="flex items-start gap-3 rounded-2xl bg-jm-lavender-soft p-4">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-jm-lavender text-jm-primary">
          <Clock className="size-5" aria-hidden />
        </span>
        <p className="text-sm leading-relaxed text-jm-text">
          El registro de nuevas cuentas todavía no está disponible. Muy pronto podrás crear tu cuenta aquí.
        </p>
      </div>
      <div className="mt-6 flex flex-col gap-3">
        <Link to="/catalogo" className={buttonVariants({ size: 'lg', className: 'w-full' })}>
          Ir al catálogo
        </Link>
        <Link to="/login" className="text-center text-sm font-medium text-jm-primary hover:underline">
          ¿Ya tienes cuenta? Inicia sesión
        </Link>
      </div>
    </AuthLayout>
  );
}
