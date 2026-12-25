import { createClient } from '@supabase/supabase-js';
import { readSupabaseConfig } from './supabaseConfig';

/**
 * Cliente Supabase único de la aplicación.
 * - La URL y la clave pública se leen de variables VITE_* (ver .env.example).
 * - Clave preferida: publishable (sb_publishable_…). La clave anon heredada solo
 *   se acepta como respaldo temporal: Supabase la mantiene hasta finales de 2026.
 * - main.tsx valida la configuración antes de cargar la app, así que este throw
 *   solo es una salvaguarda.
 */
const config = readSupabaseConfig(import.meta.env);

if (!config.ok) {
  throw new Error(`[Supabase] Configuración inválida: ${config.error}`);
}

export const supabaseKeyKind = config.keyKind;

export const supabase = createClient(config.url, config.key, {
  auth: {
    flowType: 'pkce',
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
});
