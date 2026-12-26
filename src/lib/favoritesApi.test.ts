import { beforeEach, describe, expect, it, vi } from 'vitest';

// Cliente Supabase SIMULADO: registra las llamadas, sin red.
const calls = vi.hoisted(() => ({ log: [] as Array<[string, ...unknown[]]>, result: { data: [] as unknown, error: null as unknown } }));
vi.mock('./supabase', () => {
  const chain = (): Record<string, unknown> => {
    const b: Record<string, unknown> = {};
    for (const m of ['select', 'upsert', 'delete', 'eq']) {
      b[m] = (...args: unknown[]) => {
        calls.log.push([m, ...args]);
        return b;
      };
    }
    b.then = (resolve: (v: unknown) => unknown) => Promise.resolve(calls.result).then(resolve);
    return b;
  };
  return {
    supabase: {
      from: (table: string) => {
        calls.log.push(['from', table]);
        return chain();
      },
    },
  };
});

import { addRemoteFavorites, fetchRemoteFavorites, FAVORITES_REMOTE_ENABLED, removeRemoteFavorite } from './favoritesApi';

beforeEach(() => {
  calls.log = [];
  calls.result = { data: [], error: null };
});

describe('favoritesApi (propuesta H1, desactivada)', () => {
  it('está desactivado hasta que se aplique H1', () => {
    expect(FAVORITES_REMOTE_ENABLED).toBe(false);
  });

  it('lee solo product_id y created_at de user_favorites', async () => {
    calls.result = { data: [{ product_id: 'p1', created_at: '2026-12-25T10:00:00Z' }], error: null };
    const r = await fetchRemoteFavorites();
    expect(calls.log).toEqual([['from', 'user_favorites'], ['select', 'product_id, created_at']]);
    expect(r).toEqual({ ok: true, value: [{ id: 'p1', addedAt: Date.parse('2026-12-25T10:00:00Z') }] });
  });

  it('añade ignorando duplicados (user_id + product_id) y quita filtrando por usuario y producto', async () => {
    await addRemoteFavorites('u1', [{ id: 'p1', addedAt: 1000 }]);
    expect(calls.log[1]).toEqual([
      'upsert',
      [{ user_id: 'u1', product_id: 'p1', created_at: new Date(1000).toISOString() }],
      { onConflict: 'user_id,product_id', ignoreDuplicates: true },
    ]);
    calls.log = [];
    await removeRemoteFavorite('u1', 'p1');
    expect(calls.log).toEqual([['from', 'user_favorites'], ['delete'], ['eq', 'user_id', 'u1'], ['eq', 'product_id', 'p1']]);
  });

  it('un error se informa sin datos técnicos', async () => {
    calls.result = { data: null, error: { code: '42P01', message: 'relation "user_favorites" does not exist' } };
    const r = await fetchRemoteFavorites();
    expect(r.ok).toBe(false);
    expect(r.ok === false && r.message).not.toMatch(/relation|42P01/);
  });
});
