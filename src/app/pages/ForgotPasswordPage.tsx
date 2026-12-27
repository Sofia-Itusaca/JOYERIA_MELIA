import { Link } from 'react-router-dom';
import { AuthLayout } from '../components/shop/AuthLayout';
import { EmailRequestForm } from '../components/auth/EmailRequestForm';
import { textLinkClass } from '../components/auth/formParts';
import { useAuth } from '../context/AuthContext';

export function ForgotPasswordPage() {
  const { requestPasswordReset } = useAuth();
  return (
    <AuthLayout title="Recuperar contraseña" subtitle="Te enviaremos un enlace para crear una contraseña nueva">
      <EmailRequestForm
        action={requestPasswordReset}
        submitLabel="Enviar enlace"
        sentMessage="Si hay una cuenta con ese correo, recibirás un enlace para restablecer tu contraseña."
      />
      <p className="mt-6 text-center text-sm">
        <Link to="/login" className={textLinkClass}>Volver a iniciar sesión</Link>
      </p>
    </AuthLayout>
  );
}
