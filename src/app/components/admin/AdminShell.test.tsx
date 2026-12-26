import { describe, it, expect } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { AdminShell } from './AdminShell';

function renderShell(path = '/admin') {
  const router = createMemoryRouter(
    [{ path: '*', element: <AdminShell title="Panel de Administrador">contenido</AdminShell> }],
    { initialEntries: [path] }
  );
  render(<RouterProvider router={router} />);
}

describe('AdminShell', () => {
  it('ya no ofrece «Ver tienda» en la barra lateral ni en la navegación móvil', () => {
    renderShell();
    expect(screen.queryByRole('link', { name: 'Ver tienda' })).not.toBeInTheDocument();
    expect(screen.queryByText('Ver tienda')).not.toBeInTheDocument();
    expect(document.querySelector('a[href="/bienvenida"], a[href="#/bienvenida"]')).toBeNull();
  });

  it('conserva Productos, Nuevo producto, Pedidos y Mi perfil', () => {
    renderShell();
    const sidebar = screen.getByRole('complementary', { name: 'Panel de administración' });
    for (const name of ['Productos', 'Nuevo producto', 'Pedidos', 'Mi perfil']) {
      expect(within(sidebar).getByRole('link', { name })).toBeInTheDocument();
    }
    expect(within(sidebar).getByRole('link', { name: 'Productos' })).toHaveAttribute('aria-current', 'page');
    const mobile = screen.getByRole('navigation', { name: 'Panel de administración' });
    expect(within(mobile).getAllByRole('link').map((a) => a.textContent)).toEqual(['Productos', 'Nuevo producto', 'Pedidos']);
  });
});
