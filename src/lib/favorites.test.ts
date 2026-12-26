import { describe, expect, it } from 'vitest';
import {
  favoritesKey,
  GUEST_FAVORITES_KEY,
  mergeFavorites,
  parseFavorites,
  readFavorites,
  serializeFavorites,
  toggleFavoriteEntry,
  writeFavorites,
} from './favorites';

describe('favoritos: almacenamiento local', () => {
  it('cada cuenta tiene su propia clave, distinta de la de invitado', () => {
    expect(favoritesKey(null)).toBe(GUEST_FAVORITES_KEY);
    expect(favoritesKey('a')).not.toBe(favoritesKey('b'));
    expect(favoritesKey('a')).not.toBe(GUEST_FAVORITES_KEY);
  });

  it('marcar y desmarcar: el nuevo va primero; desmarcar lo quita', () => {
    let r = toggleFavoriteEntry([], 'p1', 1);
    expect(r).toEqual({ entries: [{ id: 'p1', addedAt: 1 }], added: true });
    r = toggleFavoriteEntry(r.entries, 'p2', 2);
    expect(r.entries.map((e) => e.id)).toEqual(['p2', 'p1']);
    r = toggleFavoriteEntry(r.entries, 'p1', 3);
    expect(r).toEqual({ entries: [{ id: 'p2', addedAt: 2 }], added: false });
  });

  it('fusionar no duplica ni pierde favoritos (queda la marca más reciente)', () => {
    const merged = mergeFavorites(
      [{ id: 'a', addedAt: 5 }, { id: 'b', addedAt: 1 }],
      [{ id: 'b', addedAt: 9 }, { id: 'c', addedAt: 3 }]
    );
    expect(merged).toEqual([{ id: 'b', addedAt: 9 }, { id: 'a', addedAt: 5 }, { id: 'c', addedAt: 3 }]);
  });

  it('solo guarda identificadores y fechas; ignora datos dañados o ajenos', () => {
    const raw = serializeFavorites([{ id: 'p1', addedAt: 2 }]);
    expect(JSON.parse(raw)).toEqual({ v: 1, items: [{ id: 'p1', addedAt: 2 }] });
    expect(parseFavorites('no es json')).toEqual([]);
    expect(parseFavorites(JSON.stringify({ items: [{ id: 'p1', addedAt: 1, price: 99, name: 'X' }, { nope: 1 }, null] }))).toEqual([
      { id: 'p1', addedAt: 1 },
    ]);
  });

  it('escribe y lee de localStorage; una lista vacía borra la clave', () => {
    writeFavorites('k', [{ id: 'p1', addedAt: 1 }]);
    expect(readFavorites('k')).toEqual([{ id: 'p1', addedAt: 1 }]);
    writeFavorites('k', []);
    expect(localStorage.getItem('k')).toBeNull();
  });
});
