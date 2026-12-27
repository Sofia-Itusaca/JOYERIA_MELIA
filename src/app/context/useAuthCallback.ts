import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { resolveAuthCallback, type AuthOutcome } from '../../lib/authCallback';

/** Resultado del enlace de correo con el que se abrió la app (null si no hubo enlace). */
export function useAuthCallback(): { loading: boolean; outcome: AuthOutcome | null } {
  const [state, setState] = useState<{ loading: boolean; outcome: AuthOutcome | null }>({ loading: true, outcome: null });
  useEffect(() => {
    let active = true;
    void resolveAuthCallback(supabase).then((outcome) => {
      if (active) setState({ loading: false, outcome });
    });
    return () => {
      active = false;
    };
  }, []);
  return state;
}
