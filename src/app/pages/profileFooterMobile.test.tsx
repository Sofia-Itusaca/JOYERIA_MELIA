import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { mockStoreInfo } from '../data/mock-data';

// jsdom no implementa ResizeObserver (lo usa el tooltip de Radix al posicionarse).
globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;

const app = vi.hoisted(() => ({ logout: vi.fn(async () => undefined), updateUser: vi.fn(async () => true) }));
vi.mock('../context/AppContext', () => ({
  useApp: () => ({
    currentUser: { id: 'u1', name: 'Cliente Demo', email: 'demo@ejemplo.test', phone: '999 000 000', address: '' },
    logout: app.logout,
    updateUser: app.updateUser,
    storeInfo: mockStoreInfo,
  }),
}));
vi.mock('../context/AuthContext', () => ({ useAuth: () => ({ initializing: false, isAdmin: false }) }));

import { ProfilePage } from './ProfilePage';
import { Footer } from '../components/Footer';

function renderProfile() {
  const router = createMemoryRouter(
    [
      { path: '/perfil', element: <ProfilePage /> },
      { path: '/', element: <p>Inicio</p> },
    ],
    { initialEntries: ['/perfil'] }
  );
  render(<RouterProvider router={router} />);
  return router;
}

beforeEach(() => app.logout.mockClear());

describe('Perfil compacto', () => {
  it('cerrar sesión es un botón de solo icono, con nombre accesible, que ejecuta el mismo cierre de sesión', async () => {
    const router = renderProfile();
    const header = screen.getByRole('heading', { level: 1, name: 'Mi Perfil' }).closest('section')!;
    const btn = within(header).getByRole('button', { name: 'Cerrar sesión' });
    expect(btn).toHaveTextContent(''); // sin texto visible
    expect(screen.queryByText('Cerrar Sesión')).not.toBeInTheDocument();
    expect(btn.className).toMatch(/size-11/); // zona táctil de 44 px
    await userEvent.setup().click(btn);
    expect(app.logout).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(router.state.location.pathname).toBe('/'));
  });

  it('mantiene los datos y el botón Editar junto al título de Información personal', async () => {
    renderProfile();
    const title = screen.getByText('Información personal');
    const header = title.parentElement!;
    const edit = within(header).getByRole('button', { name: 'Editar' });
    for (const label of ['Nombre', 'Email', 'Teléfono', 'Tipo de cuenta']) expect(screen.getByText(label)).toBeInTheDocument();
    expect(screen.getByText('Cliente Demo')).toBeInTheDocument();
    expect(screen.getByText('999 000 000')).toBeInTheDocument();
    await userEvent.setup().click(edit);
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    expect(screen.getByLabelText('Teléfono')).toHaveValue('999 000 000');
  });
});

describe('Footer compacto', () => {
  it('conserva el texto de materiales, el copyright y el espacio seguro de la barra inferior', () => {
    const router = createMemoryRouter([{ path: '/', element: <Footer /> }]);
    render(<RouterProvider router={router} />);
    expect(screen.getByText('Oro 18k, plata 925, oro rosa y acero inoxidable.')).toBeInTheDocument();
    expect(screen.getByText(new RegExp(`© ${new Date().getFullYear()} Joyas Meliá. Todos los derechos reservados.`))).toBeInTheDocument();
    expect(document.querySelector('footer .jm-safe-bottom')).not.toBeNull();
  });
});
