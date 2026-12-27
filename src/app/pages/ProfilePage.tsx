import { useEffect, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { useAuth } from '../context/AuthContext';
import { Button } from '../components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../components/ui/tabs';
import { Card, CardContent, CardHeader, CardTitle } from '../components/ui/card';
import { User, Package, MapPin, LogOut, Pencil, Plus, LayoutDashboard } from 'lucide-react';
import { mockOrders } from '../data/mock-data';
import { Badge } from '../components/ui/badge';
import { useState } from 'react';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { EmptyState } from '../components/shop/EmptyState';
import { Sheet } from '../components/shop/Sheet';
import { AddressSheet } from '../components/shop/AddressSheet';
import { Tooltip, TooltipContent, TooltipTrigger } from '../components/ui/tooltip';
import { useLocation } from "react-router-dom";
import { formatPEN } from '../../lib/products';

export function ProfilePage() {
  const { currentUser, logout, updateUser } = useApp();
  const { initializing, isAdmin } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  // Todos los hooks van antes de cualquier return condicional (reglas de hooks).
  const [showEdit, setShowEdit] = useState(
    location.search.includes("edit=true")
  );
  const [showAddress, setShowAddress] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formData, setFormData] = useState({ name: '', phone: '' });

  useEffect(() => {
    if (!initializing && !currentUser) {
      navigate('/login');
    }
  }, [initializing, currentUser, navigate]);

  // Al abrir el editor se cargan los valores actuales del perfil.
  useEffect(() => {
    if (showEdit && currentUser) {
      setFormData({ name: currentUser.name, phone: currentUser.phone });
    }
  }, [showEdit, currentUser?.name, currentUser?.phone]);

  if (!currentUser) {
    return null;
  }

  const handleLogout = async () => {
    await logout();
    navigate('/');
  };

  const handleSave = async () => {
    setSaving(true);
    const ok = await updateUser({ ...currentUser, ...formData });
    setSaving(false);
    if (ok) setShowEdit(false);
  };

  const userOrders = mockOrders.filter(order => order.userId === currentUser.id);

  const getStatusVariant = (status: string) => {
    switch (status) {
      case 'delivered':
        return 'success' as const;
      case 'processing':
        return 'info' as const;
      case 'shipped':
        return 'soft' as const;
      case 'pending':
        return 'warning' as const;
      case 'cancelled':
        return 'danger' as const;
      default:
        return 'neutral' as const;
    }
  };

  const getStatusText = (status: string) => {
    switch (status) {
      case 'delivered':
        return 'Entregado';
      case 'processing':
        return 'En proceso';
      case 'shipped':
        return 'Enviado';
      case 'pending':
        return 'Pendiente';
      case 'cancelled':
        return 'Cancelado';
      default:
        return status;
    }
  };

  const missing = (text: string) => <span className="font-normal text-jm-muted-strong">{text}</span>;
  const initial = (currentUser.name || currentUser.email || '?').trim().charAt(0).toUpperCase();
  // Compacto en móvil (menos relleno y letra) y como antes desde sm.
  const field = (label: string, value: ReactNode, className = '') => (
    <div data-profile-field className={`min-w-0 rounded-xl bg-jm-lavender-soft/70 px-3 py-2 sm:rounded-2xl sm:p-4 ${className}`}>
      <p className="mb-0.5 text-[10.5px] font-medium uppercase tracking-[0.08em] text-jm-muted-strong sm:mb-1 sm:text-xs">{label}</p>
      <div className="break-words text-sm font-medium text-jm-text sm:text-base">{value}</div>
    </div>
  );

  return (
    <div className="mx-auto max-w-5xl px-4 pb-10 pt-5 lg:px-8 lg:pt-8">
        {/* Cabecera del perfil */}
        <section className="jm-mesh relative mb-3 flex items-center overflow-hidden rounded-3xl p-3.5 pr-16 text-white sm:mb-6 sm:rounded-[28px] sm:p-6 sm:pr-20 md:p-8 md:pr-24">
          <div className="flex min-w-0 items-center gap-3 sm:gap-4">
            <span className="grid size-11 shrink-0 place-items-center rounded-full bg-white text-lg font-semibold text-jm-primary shadow-jm-md sm:size-16 sm:text-2xl" aria-hidden>
              {initial}
            </span>
            <div className="min-w-0">
              <h1 className="text-lg font-semibold leading-tight text-white sm:text-2xl md:text-3xl">Mi Perfil</h1>
              <p className="truncate text-xs text-white/80 sm:text-sm">{currentUser.email}</p>
            </div>
          </div>
          {/* Cerrar sesión: solo icono, con nombre accesible y tooltip; misma acción que antes. */}
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={() => void handleLogout()}
                aria-label="Cerrar sesión"
                className="jm-glass-dark absolute right-2.5 top-2.5 grid size-11 place-items-center rounded-full border border-white/25 bg-white/10 text-white transition-colors duration-200 hover:bg-white/20 sm:right-4 sm:top-4 md:right-5 md:top-5"
              >
                <LogOut className="size-[18px]" aria-hidden />
              </button>
            </TooltipTrigger>
            <TooltipContent side="left">Cerrar sesión</TooltipContent>
          </Tooltip>
        </section>

        <Tabs defaultValue="info" className="space-y-3 sm:space-y-5">
          <TabsList className="jm-scroll-x w-full max-w-full justify-start sm:w-fit">
            
            <TabsTrigger value="info" className="flex-none">
              <User className="size-4" />
              Información
            </TabsTrigger>

            {!isAdmin && (
              <>
                <TabsTrigger value="orders" className="flex-none">
                  <Package className="size-4" />
                  Mis Pedidos
                </TabsTrigger>

                <TabsTrigger value="address" className="flex-none">
                  <MapPin className="size-4" />
                  Dirección
                </TabsTrigger>
              </>
            )}

          </TabsList>

          <TabsContent value="info">
            <Card className="gap-3 sm:gap-6">
              <CardHeader className="flex flex-row items-center justify-between gap-3 px-4 pt-3.5 sm:px-6 sm:pt-6">
                <CardTitle className="text-base sm:text-lg">Información personal</CardTitle>

                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setShowEdit(true)}
                  className="h-8 px-3 sm:h-9"
                >
                  <Pencil className="size-3.5" />
                  Editar
                </Button>
              </CardHeader>
              <CardContent className="space-y-4 px-4 [&:last-child]:pb-4 sm:px-6 sm:[&:last-child]:pb-6">
                {/* Móvil: Nombre | Teléfono, Email a todo el ancho, Tipo de cuenta. Desde md, el orden de siempre. */}
                <div className="grid grid-cols-2 gap-2 sm:gap-3">
                  {field('Nombre', currentUser.name || missing('Sin registrar'), 'order-1')}
                  {field('Email', currentUser.email, 'order-3 col-span-2 md:order-2 md:col-span-1')}
                  {field('Teléfono', currentUser.phone || missing('Sin registrar'), 'order-2 md:order-3')}
                  {field(
                    'Tipo de cuenta',
                    <Badge variant={isAdmin ? 'default' : 'soft'}>
                        {isAdmin ? 'Administrador' : 'Cliente'}
                      </Badge>,
                    'order-4 col-span-2 md:col-span-1'
                  )}
                </div>

                {isAdmin && (
                  <div className="mt-4 border-t border-jm-border pt-4 sm:mt-6 sm:pt-6">
                    <Button
                      onClick={() => navigate('/admin')}
                    >
                      <LayoutDashboard className="size-4" />
                      Ir al Panel de Administrador
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="orders">
            <Card>
              <CardHeader>
                <CardTitle>Historial de Pedidos</CardTitle>
              </CardHeader>
              <CardContent>
                {userOrders.length === 0 ? (
                  <EmptyState
                    icon={Package}
                    title="No tienes pedidos todavía"
                    action={
                      <Button onClick={() => navigate('/catalogo')}>
                        Explorar productos
                      </Button>
                    }
                  />
                ) : (
                  <ul className="space-y-3">
                    {userOrders.map((order) => (
                      <li
                        key={order.id}
                        className="rounded-2xl border border-jm-border p-4 transition-shadow duration-200 hover:shadow-jm-sm"
                      >
                        <div className="mb-3 flex items-start justify-between gap-3">
                          <div>
                            <p className="font-semibold text-jm-text">
                              Pedido #{order.id.slice(0, 8).toUpperCase()}
                            </p>
                            <p className="mt-0.5 text-sm text-jm-muted-strong">{order.date}</p>
                          </div>
                          <Badge variant={getStatusVariant(order.status)}>
                            {getStatusText(order.status)}
                          </Badge>
                        </div>

                        <div className="mb-3 space-y-2">
                          {order.items.map((item, index) => (
                            <div key={index} className="flex items-center gap-3 text-sm">
                              <img
                                src={item.product.materials[0].images[0]}
                                alt={item.product.name}
                                className="size-12 rounded-xl bg-jm-lavender-soft object-cover"
                              />
                              <div className="flex-1">
                                <p className="font-semibold text-jm-text">{item.product.name}</p>
                                <p className="text-jm-muted-strong">Cantidad: {item.quantity}</p>
                              </div>
                            </div>
                          ))}
                        </div>

                        <div className="flex items-center justify-between border-t border-jm-border pt-3">
                          <span className="text-sm text-jm-muted-strong">Total</span>
                          <span className="text-lg font-semibold text-jm-primary tabular">
                            {formatPEN(order.total)}
                          </span>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="address">
            <Card className="gap-3 sm:gap-6">
              <CardHeader className="flex flex-row items-center justify-between gap-3 px-4 pt-3.5 sm:px-6 sm:pt-6">
                <CardTitle className="text-base sm:text-lg">Dirección</CardTitle>

                <Button
                  variant={currentUser.address ? 'secondary' : 'default'}
                  size="sm"
                  onClick={() => setShowAddress(true)}
                  className="h-8 px-3 sm:h-9"
                >
                  {currentUser.address ? <Pencil className="size-3.5" /> : <Plus className="size-3.5" />}
                  {currentUser.address ? 'Editar' : 'Agregar dirección'}
                </Button>
              </CardHeader>
              <CardContent className="px-4 [&:last-child]:pb-4 sm:px-6 sm:[&:last-child]:pb-6">
                <div className="grid gap-2 sm:gap-3 md:grid-cols-2">
                  {field('Dirección registrada', currentUser.address || missing('Aún no disponible'))}
                  {field('Teléfono de contacto', currentUser.phone || missing('Sin registrar'))}
                </div>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {showAddress && <AddressSheet onClose={() => setShowAddress(false)} />}

        <Sheet open={showEdit} onOpenChange={setShowEdit} title="Editar Información">
              <div className="space-y-4">

                <div className="space-y-2">
                <Label htmlFor="profile-name">Nombre</Label>
                <Input
                  id="profile-name"
                  placeholder="Nombre"
                  autoComplete="name"
                  value={formData.name}
                  onChange={(e) =>
                    setFormData({ ...formData, name: e.target.value })
                  }
                />
                </div>

                {/* El correo pertenece a la cuenta de Supabase Auth y no se edita aquí. */}
                <div className="space-y-2">
                <Label htmlFor="profile-email">Email</Label>
                <Input
                  id="profile-email"
                  aria-label="Email"
                  value={currentUser.email}
                  readOnly
                  disabled
                />
                </div>

                <div className="space-y-2">
                <Label htmlFor="profile-phone">Teléfono</Label>
                <Input
                  id="profile-phone"
                  placeholder="Teléfono"
                  autoComplete="tel"
                  inputMode="tel"
                  value={formData.phone}
                  onChange={(e) =>
                    setFormData({ ...formData, phone: e.target.value })
                  }
                />
                </div>

                <Button
                  size="lg"
                  className="w-full"
                  disabled={saving}
                  onClick={() => void handleSave()}
                >
                  {saving ? 'Guardando…' : 'Guardar'}
                </Button>

              </div>
        </Sheet>
    </div>
  );
}
