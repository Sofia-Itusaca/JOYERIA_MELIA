import { Navigate, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/button';

/**
 * Protege las rutas administrativas.
 *
 * Es una protección de interfaz: la seguridad real la imponen las políticas RLS
 * del servidor (current_user_is_admin()). Aun así, el panel no se muestra hasta
 * que el servidor confirma que la sesión pertenece a un administrador.
 */
export function RequireAdmin() {
  const { initializing, session, adminStatus, error, retry, signOut } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  if (initializing || (session && (adminStatus === 'checking' || adminStatus === 'unknown'))) {
    return (
      <div role="status" aria-live="polite" className="min-h-[50vh] flex items-center justify-center text-gray-600">
        Verificando acceso…
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (adminStatus === 'error') {
    return (
      <div role="alert" className="min-h-[50vh] flex flex-col items-center justify-center gap-4 px-4 text-center">
        <h1 className="text-xl font-bold text-[#1a1f3a]">No se pudo verificar el acceso</h1>
        <p className="text-gray-600">{error ?? 'Ocurrió un error al comprobar tus permisos.'}</p>
        <div className="flex gap-3">
          <Button onClick={() => void retry()} className="bg-[#5b4c9f] hover:bg-[#4a3d85]">
            Reintentar
          </Button>
          <Button variant="outline" onClick={() => void signOut().then(() => navigate('/login'))}>
            Cerrar sesión
          </Button>
        </div>
      </div>
    );
  }

  if (adminStatus !== 'admin') {
    return (
      <div role="alert" className="min-h-[50vh] flex flex-col items-center justify-center gap-4 px-4 text-center">
        <h1 className="text-xl font-bold text-[#1a1f3a]">Acceso restringido</h1>
        <p className="text-gray-600">Tu cuenta no tiene permisos de administrador.</p>
        <Button onClick={() => navigate('/')} className="bg-[#5b4c9f] hover:bg-[#4a3d85]">
          Volver a la tienda
        </Button>
      </div>
    );
  }

  return <Outlet />;
}
