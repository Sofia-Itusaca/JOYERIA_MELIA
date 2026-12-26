import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Link2Off, Loader2, WifiOff } from 'lucide-react';
import { AuthLayout } from '../components/shop/AuthLayout';
import { Field, FormAlert, StatusNotice, focusFirstError } from '../components/auth/formParts';
import { Button, buttonVariants } from '../components/ui/button';
import { useAuth } from '../context/AuthContext';
import { useAuthCallback } from '../context/useAuthCallback';
import { clearAuthCallback, isRecoverySession } from '../../lib/authCallback';
import { PASSWORD_HINT, validatePassword, validateRepeat } from '../../lib/authForms';

/** Solo permite cambiar la contraseña si la sesión viene de un enlace de recuperación. */
export function ResetPasswordPage() {
  const { initializing, user, updatePassword } = useAuth();
  const { loading, outcome } = useAuthCallback();
  const [password, setPassword] = useState('');
  const [repeat, setRepeat] = useState('');
  const [errors, setErrors] = useState<{ password?: string | null; repeat?: string | null }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [state, setState] = useState<'form' | 'done' | 'expired'>('form');
  const busy = useRef(false);

  // Al salir de la pantalla con la contraseña ya cambiada, el enlace no se puede reutilizar.
  useEffect(() => {
    if (state === 'done') clearAuthCallback();
  }, [state]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy.current) return;
    const next = { password: validatePassword(password), repeat: validateRepeat(password, repeat) };
    setErrors(next);
    setFormError(null);
    if (next.password || next.repeat) {
      return focusFirstError([['reset-password', next.password], ['reset-repeat', next.repeat]]);
    }
    busy.current = true;
    setSubmitting(true);
    const result = await updatePassword(password);
    busy.current = false;
    setSubmitting(false);
    if (result.ok) {
      setPassword('');
      setRepeat('');
      setState('done');
    } else if (result.expired) setState('expired');
    else setFormError(result.message);
  };

  if (state === 'done') {
    return (
      <AuthLayout title="Contraseña actualizada">
        <StatusNotice icon={CheckCircle2}>
          <p>Tu contraseña se cambió correctamente y ya tienes la sesión iniciada.</p>
        </StatusNotice>
        <Link to="/perfil" className={buttonVariants({ size: 'lg', className: 'mt-6 w-full' })}>Ir a mi perfil</Link>
      </AuthLayout>
    );
  }

  if (loading || initializing) {
    return (
      <AuthLayout title="Restablecer contraseña">
        <p role="status" className="text-sm text-jm-muted-strong">Comprobando el enlace…</p>
      </AuthLayout>
    );
  }

  if (state === 'expired' || !isRecoverySession(user?.id)) {
    const temporary = state !== 'expired' && outcome?.status === 'error';
    return (
      <AuthLayout title={temporary ? 'No se pudo comprobar el enlace' : 'Enlace no válido'}>
        <StatusNotice icon={temporary ? WifiOff : Link2Off}>
          <p>
            {temporary
              ? 'Hubo un problema de conexión. Revisa tu conexión y solicita un enlace nuevo.'
              : 'El enlace caducó, ya se usó o se abrió en un navegador distinto al que hizo la solicitud. Solicita uno nuevo.'}
          </p>
        </StatusNotice>
        <Link to="/recuperar-contrasena" className={buttonVariants({ size: 'lg', className: 'mt-6 w-full' })}>
          Solicitar un enlace nuevo
        </Link>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Restablecer contraseña" subtitle="Crea una contraseña nueva para tu cuenta">
      <form onSubmit={handleSubmit} noValidate className="space-y-5">
        {/* Ayuda a los gestores de contraseñas a asociar la nueva clave con la cuenta. */}
        <input type="email" autoComplete="username" value={user?.email ?? ''} readOnly hidden />
        <Field
          id="reset-password" label="Nueva contraseña" type="password" autoComplete="new-password" required
          hint={PASSWORD_HINT} value={password} onChange={(e) => setPassword(e.target.value)} error={errors.password}
        />
        <Field
          id="reset-repeat" label="Repite la contraseña" type="password" autoComplete="new-password" required
          value={repeat} onChange={(e) => setRepeat(e.target.value)} error={errors.repeat}
        />
        {formError && <FormAlert>{formError}</FormAlert>}
        <Button type="submit" size="lg" disabled={submitting} className="w-full">
          {submitting && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {submitting ? 'Guardando…' : 'Guardar contraseña'}
        </Button>
      </form>
    </AuthLayout>
  );
}
