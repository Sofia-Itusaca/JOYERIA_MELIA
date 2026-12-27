import { useState, useEffect } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { toast } from 'sonner';
import { Eye, EyeOff, AlertCircle, Loader2 } from "lucide-react";
import { AuthLayout } from '../components/shop/AuthLayout';

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { session, adminStatus, signIn } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [showPassword, setShowPassword] = useState(false);

  // Con sesión activa, se redirige cuando el servidor ya resolvió el permiso.
  useEffect(() => {
    if (!session) return;
    if (adminStatus === 'checking' || adminStatus === 'unknown') return;

    const from = (location.state as { from?: string } | null)?.from;
    if (from === '/checkout') {
      // Se pidió iniciar sesión a mitad de la compra: se vuelve a ella (el carrito se conserva).
      navigate(from, { replace: true });
    } else if (adminStatus === 'admin') {
      navigate(from && from.startsWith('/admin') ? from : '/admin', { replace: true });
    } else {
      navigate('/', { replace: true });
    }
  }, [session, adminStatus, navigate, location.state]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;

    setSubmitting(true);
    setFormError(null);
    const result = await signIn(email, password);
    setSubmitting(false);

    if (!result.ok) {
      setFormError(result.message);
      toast.error(result.message);
      return;
    }

    setPassword('');
    toast.success('¡Bienvenido de vuelta!');
  };
  return (
    <AuthLayout title="Iniciar Sesión" subtitle="Accede a tu cuenta de Joyas Meliá">
          <form onSubmit={handleSubmit} className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@email.com"
                required
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="password">Contraseña</Label>
              <div className="relative">
                <Input
                  id="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  required
                  className="pr-12"
                />

                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                  className="absolute right-1.5 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full text-jm-muted-strong transition-colors hover:bg-jm-lavender-soft hover:text-jm-primary"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
              <div className="text-right text-sm">
                <Link to="/recuperar-contrasena" className="font-medium text-jm-primary hover:underline">
                  ¿Olvidaste tu contraseña?
                </Link>
              </div>
            </div>

            {formError && (
              <p role="alert" className="flex items-start gap-2 rounded-xl bg-jm-danger-soft px-3.5 py-3 text-sm text-jm-danger">
                <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden />
                {formError}
              </p>
            )}

            <Button
              type="submit"
              size="lg"
              disabled={submitting}
              className="w-full"
            >
              {submitting && <Loader2 className="size-4 animate-spin" aria-hidden />}
              {submitting ? 'Iniciando sesión…' : 'Iniciar Sesión'}
            </Button>
          </form>

          <div className="mt-6 text-center text-sm">
            <span className="text-jm-muted-strong">¿No tienes cuenta? </span>
            <Link to="/registro" className="font-medium text-jm-primary hover:underline">
              Regístrate aquí
            </Link>
          </div>
    </AuthLayout>
  );
}
