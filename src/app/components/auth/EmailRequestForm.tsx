import { useRef, useState, type FormEvent } from 'react';
import { Loader2, MailCheck } from 'lucide-react';
import { Button } from '../ui/button';
import { validateEmail } from '../../../lib/authForms';
import type { AuthActionResult } from '../../context/AuthContext';
import { Field, FormAlert, StatusNotice, focusFirstError } from './formParts';

/** Pide un correo y envía un enlace. La respuesta es la misma exista o no la cuenta. */
export function EmailRequestForm({
  action, submitLabel, sentMessage,
}: {
  action: (email: string) => Promise<AuthActionResult>;
  submitLabel: string;
  sentMessage: string;
}) {
  const [email, setEmail] = useState('');
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);
  const busy = useRef(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy.current) return;
    const invalid = validateEmail(email);
    setFieldError(invalid);
    setFormError(null);
    if (invalid) return focusFirstError([['request-email', invalid]]);

    busy.current = true;
    setSubmitting(true);
    const result = await action(email);
    busy.current = false;
    setSubmitting(false);
    if (result.ok) setSent(true);
    else setFormError(result.message);
  };

  if (sent) {
    return (
      <StatusNotice icon={MailCheck}>
        <p>{sentMessage}</p>
        <p>Ábrelo en este mismo navegador. Si no llega en unos minutos, revisa la carpeta de spam.</p>
        <button type="button" className="font-medium text-jm-primary hover:underline" onClick={() => setSent(false)}>
          Volver a intentarlo
        </button>
      </StatusNotice>
    );
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-5">
      <Field
        id="request-email"
        label="Email"
        type="email"
        autoComplete="email"
        placeholder="tu@email.com"
        required
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        error={fieldError}
      />
      {formError && <FormAlert>{formError}</FormAlert>}
      <Button type="submit" size="lg" disabled={submitting} className="w-full">
        {submitting && <Loader2 className="size-4 animate-spin" aria-hidden />}
        {submitting ? 'Enviando…' : submitLabel}
      </Button>
    </form>
  );
}
