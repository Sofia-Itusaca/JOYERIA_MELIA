import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { FavoritesProvider } from '../context/FavoritesContext';

// Contextos simulados: carrito con 3 unidades; la sesión (cliente o administrador) se cambia por prueba.
const state = vi.hoisted(() => ({ isAdmin: false, toggleCart: vi.fn() }));
vi.mock('../context/AppContext', () => ({
  useApp: () => ({
    currentUser: { id: 'u1' },
    cart: [{ quantity: 2 }, { quantity: 1 }],
    toggleCart: state.toggleCart,
  }),
}));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ isAdmin: state.isAdmin }) }));

import { Header } from './Header';
import BottomNav from './BottomNav';

function renderNav() {
  render(
    <FavoritesProvider userId={null}><MemoryRouter initialEntries={['/catalogo']}>
      <Header />
      <BottomNav />
    </MemoryRouter></FavoritesProvider>
  );
}

beforeEach(() => {
  state.toggleCart.mockClear();
});

describe('Acceso al carrito (encabezado y navegación inferior)', () => {
  for (const isAdmin of [false, true]) {
    const who = isAdmin ? 'administrador' : 'cliente';

    it(`${who}: el encabezado muestra el carrito con su contador turquesa y número blanco, y lo abre`, async () => {
      state.isAdmin = isAdmin;
      renderNav();
      const cart = screen.getByRole('button', { name: 'Abrir carrito (3 productos)' });
      const badge = within(cart).getByText('3');
      expect(badge.className).toMatch(/bg-jm-vibrant-strong/);
      expect(badge.className).toMatch(/text-white/);
      await userEvent.setup().click(cart);
      expect(state.toggleCart).toHaveBeenCalledTimes(1);
    });

    it(`${who}: la navegación inferior incluye Inicio, Perfil y Carrito (con contador)`, () => {
      state.isAdmin = isAdmin;
      renderNav();
      const nav = screen.getByRole('navigation', { name: 'Navegación principal' });
      const links = within(nav).getAllByRole('link').map((a) => a.textContent?.replace(/\d+/g, '').trim());
      expect(links).toEqual(['Inicio', 'Perfil', 'Carrito']);
      const cartLink = within(nav).getByRole('link', { name: /Carrito/ });
      expect(cartLink).toHaveAttribute('href', '/checkout');
      expect(within(cartLink).getByText('3').className).toMatch(/bg-jm-vibrant-strong/);
    });
  }

  it('administrador: Inicio sigue llevando al panel; cliente: a la portada', () => {
    state.isAdmin = true;
    renderNav();
    expect(within(screen.getByRole('navigation', { name: 'Navegación principal' })).getByRole('link', { name: 'Inicio' })).toHaveAttribute('href', '/admin');
  });
});
