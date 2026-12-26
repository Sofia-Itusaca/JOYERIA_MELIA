import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { mockOrders } from '../data/mock-data';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { ArrowLeft, Package, Search } from 'lucide-react';
import { Input } from '../components/ui/input';
import { AdminShell } from '../components/admin/AdminShell';
import { EmptyState } from '../components/shop/EmptyState';
import { formatPEN, materialLabel } from '../../lib/products';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import { toast } from 'sonner';

export function AdminOrders() {
  // El acceso lo controla RequireAdmin (verificación en el servidor).
  const navigate = useNavigate();
  const [selectedStatus, setSelectedStatus] = useState<string>('all');


  const filteredOrders = selectedStatus === 'all' 
    ? mockOrders 
    : mockOrders.filter(order => order.status === selectedStatus);


  const totalOrders = mockOrders.length;
  const pendingOrders = 0;
const processingOrders = 0;
  const totalRevenue = mockOrders.reduce((sum, o) => sum + o.total, 0);

  return (
    <AdminShell
      title="Gestión de Pedidos"
      description="Pedidos de demostración mientras se conecta el registro real de pedidos."
      eyebrow={
        <Button variant="ghost" size="sm" onClick={() => navigate('/admin')} className="-ml-2 mb-1 text-jm-muted-strong">
          <ArrowLeft className="size-4" />
          Volver al panel
        </Button>
      }
    >
        {/* Stats Cards (bento) */}
        <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
          <div className="jm-mesh col-span-2 flex flex-col justify-between rounded-3xl p-5 text-white md:col-span-1 md:row-span-1">
            <p className="text-sm text-white/80">Ingresos Totales</p>
            <p className="mt-3 text-3xl font-semibold tracking-tight text-white tabular">
              {formatPEN(totalRevenue)}
            </p>
          </div>
          <div className="jm-card p-4 md:p-5">
            <p className="text-xs text-jm-muted-strong md:text-sm">Total Pedidos</p>
            <p className="mt-2 text-2xl font-semibold text-jm-text tabular md:text-3xl">{totalOrders}</p>
          </div>
          <div className="rounded-[calc(var(--radius)+4px)] border border-jm-border bg-jm-warning-soft p-4 md:p-5">
            <p className="text-xs text-jm-warning md:text-sm">Pendientes</p>
            <p className="mt-2 text-2xl font-semibold text-jm-text tabular md:text-3xl">{pendingOrders}</p>
          </div>
          <div className="rounded-[calc(var(--radius)+4px)] border border-jm-border bg-jm-info-soft p-4 md:p-5">
            <p className="text-xs text-jm-info md:text-sm">En Proceso</p>
            <p className="mt-2 text-2xl font-semibold text-jm-text tabular md:text-3xl">{processingOrders}</p>
          </div>
        </div>

        {/* Filter */}
        <div className="jm-card mb-5 p-4">
          <div className="flex flex-col gap-3 md:flex-row md:items-center">

            <div className="relative w-full flex-1">
              <label htmlFor="orders-search" className="sr-only">Buscar pedidos</label>
              <Search className="pointer-events-none absolute left-3.5 top-1/2 z-10 size-4 -translate-y-1/2 text-jm-muted-strong" aria-hidden />
              <Input
                id="orders-search"
                type="text"
                placeholder="Buscar por ID, cliente..."
                className="pl-10"
              />
            </div>

            <div className="flex items-center gap-3">
              <label id="orders-filter-label" className="whitespace-nowrap text-sm font-medium text-jm-text">
                Filtrar:
              </label>

              <Select value={selectedStatus} onValueChange={setSelectedStatus}>
                <SelectTrigger className="w-44" aria-labelledby="orders-filter-label">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos</SelectItem>
                  <SelectItem value="pending">Pendientes</SelectItem>
                  <SelectItem value="processing">En proceso</SelectItem>
                  <SelectItem value="shipped">Enviados</SelectItem>
                  <SelectItem value="delivered">Entregados</SelectItem>
                  <SelectItem value="cancelled">Cancelados</SelectItem>
                </SelectContent>
              </Select>

            </div>

          </div>
        </div>

        {/* Orders List */}
        <div className="space-y-4">
          {filteredOrders.length === 0 ? (
            <div className="jm-card">
              <EmptyState icon={Package} title="No hay pedidos con este estado" />
            </div>
          ) : (
            filteredOrders.map((order) => (
              <article key={order.id} className="jm-card p-5 md:p-6">

  {/* Encabezado del pedido */}
    <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
    <div>
      <h3 className="mb-0.5 text-lg font-semibold text-jm-text">
        Pedido #{order.id.slice(0, 8).toUpperCase()}
      </h3>

      <p className="text-sm text-jm-muted-strong">
        {order.date}
      </p>
    </div>

    {/* Estados del pedido */}
    <div className="flex flex-wrap items-center gap-2">
      <Badge variant="success">
        Pagado
      </Badge>

      <Badge variant="neutral">
        Recojo en tienda
      </Badge>
    </div>
  </div>

  {/* Información del cliente - ANCHO COMPLETO */}
  <dl className="mb-5 grid gap-3 rounded-2xl bg-jm-lavender-soft/70 p-4 md:grid-cols-3">
    
    <div>
      <dt className="mb-0.5 text-xs text-jm-muted-strong">
        Cliente
      </dt>

      <dd className="font-medium text-jm-text">
        {order.userName}
      </dd>
    </div>

    <div>
      <dt className="mb-0.5 text-xs text-jm-muted-strong">
        Teléfono
      </dt>

      <dd className="font-medium text-jm-text">
        {order.userPhone}
      </dd>
    </div>

    <div>
      <dt className="mb-0.5 text-xs text-jm-muted-strong">
        Dirección
      </dt>

      <dd className="font-medium text-jm-text">
        {order.userAddress}
      </dd>
    </div>

  </dl>

  {/* Productos + Total */}
  <div className="grid items-end gap-5 md:grid-cols-[1fr_240px]">

    {/* PRODUCTOS */}
    <div className="space-y-3">

      <h4 className="text-sm font-semibold text-jm-text">
        Productos
      </h4>

      {order.items.map((item, index) => (
        <div
          key={index}
          className="flex items-center gap-4"
        >

          <img
            src={item.product.materials[0].images[0]}
            alt={item.product.name}
            className="size-16 rounded-xl bg-jm-lavender-soft object-cover"
          />

          <div className="flex-1">

            <p className="font-semibold text-jm-text">
              {item.product.name}
            </p>

            <p className="text-sm text-jm-muted-strong">
              {materialLabel(item.selectedMaterial)}

              {item.selectedSize &&
                ` • Talla ${item.selectedSize}`}

              {item.selectedLength &&
                ` • ${item.selectedLength}cm`}
            </p>

            <p className="text-sm text-jm-muted-strong">
              Cantidad: {item.quantity}
            </p>

          </div>

        </div>
      ))}

    </div>

    {/* TOTAL */}
    <div className="rounded-2xl bg-jm-lavender p-4 md:text-right">

      <p className="mb-0.5 text-sm text-jm-primary">
        Total
      </p>

      <p className="text-2xl font-semibold text-jm-primary tabular">
        {formatPEN(order.total)}
      </p>

    </div>

  </div>

              </article>
            ))
          )}
        </div>
    </AdminShell>
  );
}
