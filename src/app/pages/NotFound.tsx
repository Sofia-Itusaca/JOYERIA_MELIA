import { useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/button';
import { Home } from 'lucide-react';

export function NotFound() {
  const navigate = useNavigate();

  return (
    <div className="flex min-h-[70vh] items-center justify-center px-4 py-16">
      <div className="text-center">
        <div className="mb-8">
          <p aria-hidden className="jm-mesh mx-auto grid size-40 place-items-center rounded-full text-6xl font-semibold text-white shadow-jm-lg md:size-48 md:text-7xl">
            404
          </p>
          <h1 className="mt-8 text-2xl font-semibold text-jm-text md:text-3xl">
            Página no encontrada
          </h1>
          <p className="mt-2 text-jm-muted-strong">
            Lo sentimos, la página que buscas no existe.
          </p>
        </div>
        
        <Button size="lg" onClick={() => navigate('/')}>
          <Home className="size-4" />
          Volver al inicio
        </Button>
      </div>
    </div>
  );
}
