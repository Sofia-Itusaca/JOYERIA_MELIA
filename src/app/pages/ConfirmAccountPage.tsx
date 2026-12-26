import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Link2Off, LogIn, WifiOff } from 'lucide-react';
import { AuthLayout } from '../components/shop/AuthLayout';
import { EmailRequestForm } from '../components/auth/EmailRequestForm';
import { StatusNotice, textLinkClass } from '../components/auth/formParts';
import { buttonVariants } from '../components/ui/button';
import { useAuth } from '../context/AuthContext';
import { useAuthCallback } from '../context/useAuthCallback';

/** Resultado del enlace de confirmación. La confirmación la hace el servidor; aquí solo se informa. */
export function ConfirmAccountPage() {
  const { initializing, user, resendConfirmation } = useAuth();
  const { loading, outcome } = useAuthCallback();
  const [params] = useSearchParams();

  const resendForm = (
    <EmailRequestForm
      action={resendConfirmation}
      submitLabel="Reenviar correo de confirmación"
      sentMessage="Si hay una cuenta pendiente de confirmar con ese correo, recibirás un enlace nuevo."
    />
  );
  const loginLink = <Link to="/login" className={buttonVariants({ size: 'lg', className: 'mt-6 w-full' })}>Iniciar sesión</Link>;

  if (params.has('reenviar')) {
    return (
      <AuthLayout title="Reenviar confirmación" subtitle="Escribe el correo con el que te registraste">
        {resendForm}
        <p className="mt-6 text-center text-sm"><Link to="/login" className={textLinkClass}>Volver a iniciar sesión</Link></p>
      </AuthLayout>
    );
  }

  if (loading || initializing) {
    return (
      <AuthLayout title="Confirmar cuenta">
        <p role="status" className="text-sm text-jm-muted-strong">Comprobando el enlace…</p>
      </AuthLayout>
    );
  }

  // Sin enlace que procesar (visita directa o recarga).
  if (!outcome) return <Navigate to="/login" replace />;

  if (outcome.status === 'session' && user?.email_confirmed_at) {
    return (
      <AuthLayout title="¡Cuenta confirmada!">
        <StatusNotice icon={CheckCircle2}>
          <p>Tu correo está confirmado y ya tienes la sesión iniciada.</p>
        </StatusNotice>
        <Link to="/catalogo" className={buttonVariants({ size: 'lg', className: 'mt-6 w-full' })}>Ir al catálogo</Link>
      </AuthLayout>
    );
  }

  if (outcome.status === 'error') {
    return (
      <AuthLayout title="No se pudo completar el acceso">
        <StatusNotice icon={WifiOff}>
          <p>Hubo un problema de conexión. Tu correo puede haber quedado confirmado: prueba a iniciar sesión.</p>
        </StatusNotice>
        {loginLink}
      </AuthLayout>
    );
  }

  if (outcome.status === 'expired') {
    return (
      <AuthLayout title="Enlace no válido">
        <StatusNotice icon={Link2Off}>
          <p>El enlace caducó o ya se usó. Si ya confirmaste tu cuenta, inicia sesión; si no, solicita un correo nuevo.</p>
        </StatusNotice>
        <div className="mt-6">{resendForm}</div>
        <div className="mt-6 flex flex-col gap-3 text-center text-sm">
          <Link to="/login" className={textLinkClass}>Iniciar sesión</Link>
          <Link to="/recuperar-contrasena" className={textLinkClass}>Recuperar contraseña</Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Inicia sesión para continuar">
      <StatusNotice icon={LogIn}>
        <p>Recibimos tu enlace. Inicia sesión con tu correo y tu contraseña para entrar en tu cuenta.</p>
      </StatusNotice>
      {loginLink}
    </AuthLayout>
  );
}
