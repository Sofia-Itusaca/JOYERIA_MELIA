import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Loader2, MailCheck } from 'lucide-react';
import { AuthLayout } from '../components/shop/AuthLayout';
import { Field, FormAlert, StatusNotice, focusFirstError, textLinkClass } from '../components/auth/formParts';
import { Button, buttonVariants } from '../components/ui/button';
import { useAuth } from '../context/AuthContext';
import { PASSWORD_HINT, validateEmail, validateName, validatePassword, validateRepeat } from '../../lib/authForms';

type Errors = Partial<Record<'name' | 'email' | 'password' | 'repeat', string | null>>;

/**
 * Registro de clientes con Supabase Auth. El perfil lo crea un trigger del servidor y toda
 * cuenta nueva es de cliente: aquí no se envía ningún rol (los administradores solo existen
 * en private.admins, a la que el navegador no tiene acceso).
 */
export function RegisterPage() {
  const { session, signUp } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', password: '', repeat: '' });
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sentTo, setSentTo] = useState<string | null>(null);
  const busy = useRef(false);

  // Con sesión iniciada no hay nada que registrar.
  useEffect(() => {
    if (session) navigate('/', { replace: true });
  }, [session, navigate]);

  const bind = (key: keyof typeof form) => ({
    value: form[key],
    onChange: (e: { target: { value: string } }) => setForm((prev) => ({ ...prev, [key]: e.target.value })),
    error: errors[key],
    required: true,
  });

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy.current) return;

    const next: Errors = {
      name: validateName(form.name),
      email: validateEmail(form.email),
      password: validatePassword(form.password),
      repeat: validateRepeat(form.password, form.repeat),
    };
    setErrors(next);
    setFormError(null);
    if (Object.values(next).some(Boolean)) {
      return focusFirstError([
        ['register-name', next.name], ['register-email', next.email],
        ['register-password', next.password], ['register-repeat', next.repeat],
      ]);
    }

    busy.current = true;
    setSubmitting(true);
    const result = await signUp({ name: form.name, email: form.email, password: form.password });
    busy.current = false;
    setSubmitting(false);
    if (!result.ok) return setFormError(result.message);
    setSentTo(form.email.trim());
    setForm({ name: '', email: '', password: '', repeat: '' });
  };

  if (sentTo) {
    return (
      <AuthLayout title="Revisa tu correo">
        <StatusNotice icon={MailCheck}>
          <p>
            Para terminar, confirma tu cuenta con el enlace que enviamos a <strong>{sentTo}</strong>. Ábrelo en este mismo navegador.
          </p>
          <p>Si no llega en unos minutos, revisa la carpeta de spam. Si ya tenías una cuenta con ese correo, inicia sesión.</p>
        </StatusNotice>
        <div className="mt-6 flex flex-col gap-3 text-center text-sm">
          <Link to="/login" className={buttonVariants({ size: 'lg', className: 'w-full' })}>Ir a iniciar sesión</Link>
          <Link to="/confirmar-cuenta?reenviar=1" className={textLinkClass}>No recibí el correo</Link>
          <Link to="/recuperar-contrasena" className={textLinkClass}>Ya tenía cuenta y olvidé mi contraseña</Link>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Crear Cuenta" subtitle="Regístrate como cliente de Joyas Meliá">
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        <Field id="register-name" label="Nombre" autoComplete="name" placeholder="Tu nombre" {...bind('name')} />
        <Field id="register-email" label="Email" type="email" autoComplete="email" placeholder="tu@email.com" {...bind('email')} />
        <Field id="register-password" label="Contraseña" type="password" autoComplete="new-password" hint={PASSWORD_HINT} {...bind('password')} />
        <Field id="register-repeat" label="Repite la contraseña" type="password" autoComplete="new-password" {...bind('repeat')} />
        {formError && <FormAlert>{formError}</FormAlert>}
        <Button type="submit" size="lg" disabled={submitting} className="w-full">
          {submitting && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {submitting ? 'Creando cuenta…' : 'Crear cuenta'}
        </Button>
      </form>
      <p className="mt-6 text-center text-sm">
        <span className="text-jm-muted-strong">¿Ya tienes cuenta? </span>
        <Link to="/login" className={textLinkClass}>Inicia sesión</Link>
      </p>
    </AuthLayout>
  );
}
