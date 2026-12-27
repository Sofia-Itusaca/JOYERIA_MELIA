import { useRef, useState, type FormEvent } from 'react';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { Field, FormAlert, focusFirstError } from '../auth/formParts';
import { Button } from '../ui/button';
import { Sheet } from './Sheet';
import { ADDRESS_LIMITS, validateAddressLine, validateDistrict, validatePhone } from '../../../lib/address';

type Values = { line: string; district: string; reference: string; phone: string };

/**
 * Alta y edición de la dirección del cliente (perfil y checkout). Se monta solo mientras está
 * abierta, así que siempre parte de los datos guardados. Escribe en la cuenta de la sesión actual.
 */
export function AddressSheet({ onClose }: { onClose: () => void }) {
  const { address, profile, updateAddress, updateProfile } = useAuth();
  const [form, setForm] = useState<Values>({
    line: address?.line ?? '',
    district: address?.district ?? '',
    reference: address?.reference ?? '',
    phone: profile?.phone ?? '',
  });
  const [errors, setErrors] = useState<Partial<Record<keyof Values, string | null>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false);

  const bind = (key: keyof Values) => ({
    value: form[key],
    onChange: (e: { target: { value: string } }) => setForm((prev) => ({ ...prev, [key]: e.target.value })),
    error: errors[key],
  });

  const save = async (): Promise<string | null> => {
    // Primero el teléfono: si falla, el formulario sigue abierto y se puede reintentar todo.
    if (form.phone.trim() !== (profile?.phone ?? '').trim()) {
      const phoneResult = await updateProfile({ phone: form.phone });
      if (!phoneResult.ok) return 'No se pudo guardar el teléfono. Inténtalo de nuevo.';
    }
    const result = await updateAddress(form);
    return result.ok ? null : result.message;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy.current) return;
    const next = { line: validateAddressLine(form.line), district: validateDistrict(form.district), phone: validatePhone(form.phone) };
    setErrors(next);
    setFormError(null);
    if (Object.values(next).some(Boolean)) {
      return focusFirstError([['address-line', next.line], ['address-district', next.district], ['address-phone', next.phone]]);
    }

    busy.current = true;
    setSaving(true);
    const failure = await save();
    busy.current = false;
    setSaving(false);
    if (failure) return setFormError(failure);
    toast.success('Dirección guardada');
    onClose();
  };

  return (
    <Sheet
      open
      // Mientras se guarda no se cierra: el resultado debe verse.
      onOpenChange={(open) => { if (!open && !busy.current) onClose(); }}
      title={address ? 'Editar dirección' : 'Agregar dirección'}
    >
      <form onSubmit={handleSubmit} noValidate className="space-y-4 pt-1">
        <Field id="address-line" label="Dirección (calle y número)" autoComplete="street-address" maxLength={ADDRESS_LIMITS.line} required {...bind('line')} />
        <Field id="address-district" label="Distrito y ciudad" autoComplete="address-level2" maxLength={ADDRESS_LIMITS.district} required {...bind('district')} />
        <Field id="address-reference" label="Referencia (opcional)" autoComplete="off" maxLength={ADDRESS_LIMITS.reference} {...bind('reference')} />
        <Field id="address-phone" label="Teléfono de contacto (opcional)" type="tel" inputMode="tel" autoComplete="tel" maxLength={20} {...bind('phone')} />
        {formError && <FormAlert>{formError}</FormAlert>}
        <Button type="submit" size="lg" disabled={saving} className="w-full">
          {saving && <Loader2 className="size-4 animate-spin" aria-hidden />}
          {saving ? 'Guardando…' : 'Guardar dirección'}
        </Button>
      </form>
    </Sheet>
  );
}
