import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { FavoritesProvider } from '../context/FavoritesContext';

// Sesiones simuladas (sin credenciales): visitante, cliente y administrador.
type Session = 'visitante' | 'cliente' | 'administrador';
const state = vi.hoisted(() => ({ session: 'visitante' as 'visitante' | 'cliente' | 'administrador', toggleCart: vi.fn() }));
vi.mock('../context/AppContext', () => ({
  useApp: () => ({
    currentUser: state.session === 'visitante' ? null : { id: 'u1' },
    cart: [{ quantity: 2 }],
    toggleCart: state.toggleCart,
  }),
}));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ isAdmin: state.session === 'administrador' }) }));

import { Header } from './Header';

function Where() {
  const loc = useLocation();
  return <output data-testid="where">{loc.pathname + loc.search}</output>;
}

function renderHeader(path = '/catalogo?vista=novedades') {
  render(
    <FavoritesProvider userId={null}><MemoryRouter initialEntries={[path]}>
      <Header />
      <Routes>
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter></FavoritesProvider>
  );
}

const SESSIONS: Session[] = ['visitante', 'cliente', 'administrador'];

beforeEach(() => state.toggleCart.mockClear());

describe('Encabezado: mismas acciones para todas las sesiones', () => {
  for (const session of SESSIONS) {
    describe(session, () => {
      it('muestra logo, Perfil, Carrito con contador y menú, una sola vez cada uno', () => {
        state.session = session;
        renderHeader();
        const header = screen.getByRole('banner');
        expect(within(header).getAllByRole('link', { name: /Joyas Meliá/ })).toHaveLength(1);
        const perfilName = session === 'visitante' ? 'Iniciar sesión' : 'Mi perfil';
        expect(within(header).getAllByRole('button', { name: perfilName })).toHaveLength(1);
        const cart = within(header).getByRole('button', { name: 'Abrir carrito (2 productos)' });
        expect(within(cart).getByText('2').className).toMatch(/bg-jm-vibrant-strong/);
        expect(within(header).getAllByRole('button', { name: 'Abrir menú' })).toHaveLength(1);
        // Orden: Perfil, Carrito, Menú.
        const labels = within(header).getAllByRole('button').map((b) => b.getAttribute('aria-label'));
        expect(labels).toEqual([perfilName, 'Abrir carrito (2 productos)', 'Abrir menú']);
      });

      it('Perfil navega según la sesión, sin enlaces administrativos en el encabezado', async () => {
        state.session = session;
        renderHeader();
        const user = userEvent.setup();
        await user.click(screen.getByRole('button', { name: session === 'visitante' ? 'Iniciar sesión' : 'Mi perfil' }));
        expect(screen.getByTestId('where')).toHaveTextContent(session === 'visitante' ? '/login' : '/perfil');
        // El encabezado nunca enlaza a /admin (los permisos siguen en RequireAdmin y en el servidor).
        expect(screen.getByRole('banner').querySelector('a[href^="/admin"]')).toBeNull();
      });

      it('el menú hamburguesa abre las colecciones públicas y se cierra', async () => {
        state.session = session;
        renderHeader();
        const user = userEvent.setup();
        await user.click(screen.getByRole('button', { name: 'Abrir menú' }));
        const menu = screen.getByRole('navigation', { name: 'Colecciones' });
        // «Me gustan» es el primer elemento, antes de las colecciones.
        const links = within(menu).getAllByRole('link');
        expect(links.map((a) => a.textContent)).toEqual(['Me gustan', 'Para ellas', 'Para ellos', 'Babys']);
        expect(links[0]).toHaveAttribute('href', '/me-gustan');
        expect(links[0].querySelector('svg')).not.toBeNull();
        await user.click(screen.getByRole('button', { name: 'Cerrar menú' }));
        expect(screen.queryByRole('navigation', { name: 'Colecciones' })).toBeNull();
      });

      it('el carrito se abre', async () => {
        state.session = session;
        renderHeader();
        await userEvent.setup().click(screen.getByRole('button', { name: 'Abrir carrito (2 productos)' }));
        expect(state.toggleCart).toHaveBeenCalledTimes(1);
      });
    });
  }
});

describe('Logo: sin anillo persistente tras tocar o hacer clic; foco accesible con teclado', () => {
  it('con ratón o toque navega al catálogo completo y suelta el foco', async () => {
    state.session = 'cliente';
    renderHeader();
    const logo = screen.getByRole('link', { name: /Joyas Meliá/ });
    await userEvent.setup().click(logo);
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/catalogo$/);
    expect(document.activeElement).not.toBe(logo);
  });

  it('con teclado (Tab + Enter) navega y conserva el foco en el logo, con indicador visible', async () => {
    state.session = 'cliente';
    renderHeader();
    const user = userEvent.setup();
    const logo = screen.getByRole('link', { name: /Joyas Meliá/ });
    await user.tab();
    expect(document.activeElement).toBe(logo);
    await user.keyboard('{Enter}');
    expect(screen.getByTestId('where')).toHaveTextContent(/^\/catalogo$/);
    expect(document.activeElement).toBe(logo);
    // El indicador de teclado se mantiene (solo se quita el contorno de :focus sin :focus-visible).
    expect(logo.className).toMatch(/focus-visible:outline-2/);
    // outline-none fija outline-style: none; sin restituir el estilo, el anillo de teclado sería invisible.
    expect(logo.className).toMatch(/focus-visible:outline-solid/);
    expect(logo.className).toMatch(/focus:outline-none/);
  });
});
