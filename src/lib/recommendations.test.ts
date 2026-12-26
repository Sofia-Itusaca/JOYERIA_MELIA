import { beforeEach, describe, expect, it } from 'vitest';
import type { Product } from '../app/types';
import { pickRecommendations, pickRecommendationsExcluding, RECOMMENDATIONS_SEED_KEY, sessionSeed } from './recommendations';

const product = (id: string, active = true): Product =>
  ({ id, name: `P${id}`, description: '', price: 100, category: 'rings', materials: [{ type: 'gold', images: [] }], stock: 1, active, targetGender: 'ella' }) as Product;

const catalog = Array.from({ length: 12 }, (_, i) => product(String(i + 1)));

beforeEach(() => sessionStorage.clear());

describe('Recomendados', () => {
  it('excluye el producto actual, los inactivos y no repite (aunque la lista traiga duplicados)', () => {
    const withNoise = [...catalog, product('3'), product('99', false), product('1')];
    for (let seed = 1; seed < 60; seed++) {
      const picks = pickRecommendations(withNoise, '1', seed, 8);
      const ids = picks.map((p) => p.id);
      expect(ids).not.toContain('1');
      expect(ids).not.toContain('99');
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids).toHaveLength(8);
    }
  });

  it('con la misma semilla la selección es estable (no cambia al volver a calcular ni con otro orden de filas)', () => {
    const a = pickRecommendations(catalog, '5', 1234).map((p) => p.id);
    const b = pickRecommendations([...catalog].reverse(), '5', 1234).map((p) => p.id);
    expect(b).toEqual(a);
  });

  it('varía entre sesiones (semillas distintas)', () => {
    const selections = new Set<string>();
    for (let seed = 1; seed <= 20; seed++) selections.add(pickRecommendations(catalog, '5', seed).map((p) => p.id).join(','));
    expect(selections.size).toBeGreaterThan(10);
  });

  it('si hay pocos productos muestra los que existen, sin duplicarlos', () => {
    const picks = pickRecommendations([product('1'), product('2'), product('3')], '1', 7, 8);
    expect(picks.map((p) => p.id).sort()).toEqual(['2', '3']);
    expect(pickRecommendations([product('1')], '1', 7, 8)).toEqual([]);
  });

  it('la semilla se guarda para la sesión de navegación y se reutiliza', () => {
    const first = sessionSeed(() => 0.5);
    expect(sessionStorage.getItem(RECOMMENDATIONS_SEED_KEY)).toBe(String(first));
    expect(sessionSeed(() => 0.9)).toBe(first);
    sessionStorage.clear();
    expect(sessionSeed(() => 0.9)).not.toBe(first);
  });
});

describe('También te puede gustar (exclusión de lo ya mostrado)', () => {
  it('excluye todos los indicados, los inactivos y no repite', () => {
    const noisy = [...catalog, product('2'), product('99', false)];
    for (let seed = 1; seed < 40; seed++) {
      const ids = pickRecommendationsExcluding(noisy, ['1', '2', '3'], seed, 'me-gustan', 10).map((p) => p.id);
      expect(ids.some((id) => ['1', '2', '3', '99'].includes(id))).toBe(false);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids).toHaveLength(9);
    }
  });

  it('si se excluye uno más (p. ej. al marcarlo favorito), sale de la lista y el resto conserva su orden', () => {
    const before = pickRecommendationsExcluding(catalog, ['1'], 77, 'me-gustan', 6).map((p) => p.id);
    const after = pickRecommendationsExcluding(catalog, ['1', before[2]], 77, 'me-gustan', 6).map((p) => p.id);
    expect(after).not.toContain(before[2]);
    expect(after.slice(0, 5)).toEqual(before.filter((id) => id !== before[2]));
  });

  it('estable con la misma semilla y vista; distinto entre vistas y sesiones; pocos productos → los disponibles', () => {
    const a = pickRecommendationsExcluding(catalog, [], 5, 'novedades').map((p) => p.id);
    expect(pickRecommendationsExcluding([...catalog].reverse(), [], 5, 'novedades').map((p) => p.id)).toEqual(a);
    const views = new Set<string>();
    for (let s = 1; s <= 10; s++) views.add(pickRecommendationsExcluding(catalog, [], s, 'novedades').map((p) => p.id).join());
    expect(views.size).toBeGreaterThan(5);
    expect(pickRecommendationsExcluding([product('1'), product('2')], ['1'], 5, 'x', 10).map((p) => p.id)).toEqual(['2']);
    expect(pickRecommendationsExcluding([product('1')], ['1'], 5, 'x', 10)).toEqual([]);
  });
});
