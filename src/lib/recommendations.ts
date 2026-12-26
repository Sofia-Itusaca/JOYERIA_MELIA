import type { Product } from '../app/types';
import { shuffle } from './novelty';

/**
 * Productos «Recomendados» de la ficha.
 *
 * - Solo productos reales y activos del catálogo, sin el que se está viendo y sin repetidos.
 * - Aleatorios, pero estables: la semilla dura lo que la sesión de navegación (sessionStorage),
 *   así que volver a la misma ficha o volver a renderizar no cambia la selección, y una visita
 *   nueva (otra pestaña u otra sesión) sí la cambia.
 */

export const RECOMMENDATIONS_SEED_KEY = 'joyasMeliaRecSeed';
/** Máximo de recomendaciones; la vista muestra menos en pantallas estrechas. */
export const RECOMMENDATIONS_MAX = 8;

let memorySeed: number | null = null;

export function sessionSeed(random: () => number = Math.random): number {
  try {
    const stored = Number(sessionStorage.getItem(RECOMMENDATIONS_SEED_KEY));
    if (Number.isInteger(stored) && stored > 0) return stored;
    const seed = Math.floor(random() * 2 ** 31) + 1;
    sessionStorage.setItem(RECOMMENDATIONS_SEED_KEY, String(seed));
    return seed;
  } catch {
    // Sin sessionStorage: semilla en memoria (estable mientras la página siga abierta).
    memorySeed ??= Math.floor(random() * 2 ** 31) + 1;
    return memorySeed;
  }
}

function hashString(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Generador pseudoaleatorio determinista (mulberry32). */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function pickRecommendations(
  products: readonly Product[],
  currentId: string | undefined,
  seed: number,
  count: number = RECOMMENDATIONS_MAX
): Product[] {
  const seen = new Set<string>();
  const candidates: Product[] = [];
  for (const p of products) {
    if (!p || p.active === false || p.id === currentId || seen.has(p.id)) continue;
    seen.add(p.id);
    candidates.push(p);
  }
  // Se ordena por id antes de barajar: el resultado no depende del orden en que llegan las filas.
  candidates.sort(byId);
  return shuffle(candidates, seededRandom(seed ^ hashString(currentId ?? ''))).slice(0, Math.max(0, count));
}

const byId = (a: Product, b: Product) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

/**
 * «También te puede gustar» («Me gustan» y «Novedades»): excluye todos los productos que la
 * vista ya muestra.
 *
 * Primero se baraja el catálogo activo completo con la semilla de la sesión y el contexto, y
 * después se quitan los excluidos. Así, cuando la lista de excluidos cambia (por ejemplo, al
 * marcar un recomendado como favorito), ese producto sale de las recomendaciones, entra el
 * siguiente y los demás conservan su sitio: la selección no se rebaraja.
 */
export function pickRecommendationsExcluding(
  products: readonly Product[],
  excludeIds: Iterable<string>,
  seed: number,
  context: string,
  count: number = RECOMMENDATIONS_MAX
): Product[] {
  const excluded = new Set(excludeIds);
  const seen = new Set<string>();
  const active: Product[] = [];
  for (const p of products) {
    if (!p || p.active === false || seen.has(p.id)) continue;
    seen.add(p.id);
    active.push(p);
  }
  active.sort(byId);
  return shuffle(active, seededRandom(seed ^ hashString(`ctx:${context}`)))
    .filter((p) => !excluded.has(p.id))
    .slice(0, Math.max(0, count));
}
