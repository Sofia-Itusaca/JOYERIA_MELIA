import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import { Badge } from '../components/ui/badge';
import { Search, Plus, ArrowLeft, Power, PowerOff, Pencil, Wallet, Boxes, AlertTriangle, Receipt, ImageOff, PackageSearch } from 'lucide-react';
import { AdminShell } from '../components/admin/AdminShell';
import { OptionChip } from '../components/shop/OptionChip';
import { EmptyState } from '../components/shop/EmptyState';
import { cn } from '../components/ui/utils';
import { CATEGORY_OPTIONS, formatPEN, isBrokenImageUrl, normalizeProduct, type ProductRow } from '../../lib/products';
import { fetchAdminProducts, setProductActive } from '../../lib/productApi';
import { formatUSD } from '../../lib/pricing';
import { usePricing } from '../context/ExchangeRateContext';

const categories = [{ value: 'all', label: 'Todos' }, ...CATEGORY_OPTIONS];
const categoryLabel = (value: string) => CATEGORY_OPTIONS.find((c) => c.value === value)?.label ?? value;

export function AdminDashboard() {
  // El acceso lo controla RequireAdmin (verificación en el servidor).
  const navigate = useNavigate();
  // Tras crear o editar, el formulario vuelve aquí con el producto guardado para resaltarlo.
  const location = useLocation();
  const highlightId = (location.state as { highlightId?: string } | null)?.highlightId ?? null;

  const [rows, setRows] = useState<ProductRow[]>([]);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [pendingId, setPendingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setStatus('loading');
    try {
      setRows(await fetchAdminProducts());
      setStatus('ready');
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'No se pudieron cargar los productos.');
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const products = useMemo(() => rows.map(normalizeProduct), [rows]);

  useEffect(() => {
    if (status !== 'ready' || !highlightId) return;
    document.getElementById(`product-row-${highlightId}`)?.scrollIntoView?.({ block: 'center' });
  }, [status, highlightId]);

  const filteredProducts = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return products.filter((p) => {
      if (selectedCategory !== 'all' && p.category !== selectedCategory) return false;
      if (!query) return true;
      return p.name.toLowerCase().includes(query) || (p.sku ?? '').toLowerCase().includes(query);
    });
  }, [products, searchQuery, selectedCategory]);

  const totalProducts = products.length;
  const activeProducts = products.filter((p) => p.active).length;
  // Misma cotización y fórmula que la tienda: precio de venta vigente × stock.
  const { fx, priceOf } = usePricing();
  const totalInventoryValue = fx.quote
    ? products.reduce((sum, p) => sum + Math.round((priceOf(p).pen ?? 0) * 100) * p.stock, 0) / 100
    : null;

  const toggleActive = async (id: string, active: boolean) => {
    if (pendingId) return;
    setPendingId(id);
    try {
      const updated = await setProductActive(id, !active);
      setRows((current) => current.map((r) => (r.id === id ? updated : r)));
      toast.success(updated.active === false ? 'Producto desactivado' : 'Producto activado');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo cambiar el estado.');
    } finally {
      setPendingId(null);
    }
  };

  const lowStock = products.filter((p) => p.stock < 10).length;

  return (
    <AdminShell
      title="Panel de Administrador"
      description="Gestiona el catálogo: precios, stock y visibilidad de cada pieza."
      eyebrow={
        <Button variant="ghost" size="sm" onClick={() => navigate('/perfil')} className="-ml-2 mb-1 text-jm-muted-strong">
          <ArrowLeft className="size-4" />
          Volver al perfil
        </Button>
      }
      actions={
        <Button onClick={() => navigate('/admin/crear-producto')}>
          <Plus className="size-4" />
          Nuevo Producto
        </Button>
      }
    >
        {/* Resumen (bento) */}
        <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4 xl:grid-cols-[minmax(0,1.55fr)_repeat(3,minmax(0,1fr))_minmax(0,1.15fr)]">
          <div data-admin-stat="inventario" className="jm-mesh col-span-2 flex flex-col justify-between rounded-3xl p-5 text-white md:p-6 xl:col-span-1 xl:p-5">
            <span className="grid size-11 place-items-center rounded-2xl bg-white/15 ring-1 ring-white/20">
              <Wallet className="size-5" aria-hidden />
            </span>
            <div className="mt-4">
              <p className="text-sm text-white/80">Valor Inventario</p>
              <p className="mt-1 text-3xl font-semibold tracking-tight text-white tabular md:text-4xl">{totalInventoryValue === null ? '—' : formatPEN(totalInventoryValue)}</p>
              <p className="mt-1 text-xs text-white/75">
                {fx.quote
                  ? `Precio de venta × stock · TC BCRP ${fx.quote.date.split('-').reverse().join('/')}: S/ ${fx.quote.rate.toFixed(3)}`
                  : 'Sin cotización oficial disponible'}
              </p>
            </div>
          </div>
          <div data-admin-stat="total" className="jm-card flex flex-col justify-between p-4 md:p-5">
            <span className="grid size-9 place-items-center rounded-xl bg-jm-lavender text-jm-primary">
              <Boxes className="size-[18px]" aria-hidden />
            </span>
            <div className="mt-4">
              <p className="text-xs text-jm-muted-strong md:text-sm">Total Productos</p>
              <p className="text-2xl font-semibold text-jm-text tabular md:text-3xl">{totalProducts}</p>
            </div>
          </div>
          <div data-admin-stat="activos" className="flex flex-col justify-between rounded-[calc(var(--radius)+4px)] border border-jm-vibrant/40 bg-jm-vibrant-soft p-4 md:p-5">
            <span className="grid size-9 place-items-center rounded-xl bg-jm-vibrant text-jm-text">
              <Power className="size-[18px]" aria-hidden />
            </span>
            <div className="mt-4">
              <p className="text-xs text-jm-vibrant-ink md:text-sm">Productos Activos</p>
              <p className="text-2xl font-semibold text-jm-text tabular md:text-3xl">{activeProducts}</p>
            </div>
          </div>
          <div data-admin-stat="stock-bajo" className="jm-card col-span-2 flex items-center justify-between gap-3 p-4 md:p-5 xl:col-span-1 xl:flex-col xl:items-start">
            <span className={cn('grid size-9 place-items-center rounded-xl', lowStock > 0 ? 'bg-jm-warning-soft text-jm-warning' : 'bg-jm-lavender text-jm-primary')}>
              <AlertTriangle className="size-[18px]" aria-hidden />
            </span>
            <div className="text-right xl:mt-4 xl:text-left">
              <p className="text-xs text-jm-muted-strong md:text-sm">Stock bajo (menos de 10)</p>
              <p className="text-2xl font-semibold text-jm-text tabular md:text-3xl">{status === 'ready' ? lowStock : '—'}</p>
            </div>
          </div>
          <div data-admin-stat="accesos" className="col-span-2 flex flex-col justify-between gap-2 rounded-[calc(var(--radius)+4px)] bg-jm-lavender p-4 md:p-5 xl:col-span-1">
            <p className="text-xs font-semibold uppercase tracking-[0.1em] text-jm-primary">Accesos rápidos</p>
            <Button onClick={() => navigate('/admin/pedidos')} variant="outline" className="w-full justify-start border-transparent">
              <Receipt className="size-4" />
              Ver Pedidos
            </Button>
          </div>
        </div>

        <div className="jm-card overflow-hidden">
          <div className="flex flex-col gap-3 border-b border-jm-border p-4 md:p-5 xl:flex-row xl:items-center">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 z-10 size-4 -translate-y-1/2 text-jm-muted-strong" aria-hidden />
              <Input
                type="text"
                aria-label="Buscar productos"
                placeholder="Buscar por nombre o SKU..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>
            <div className="jm-scroll-x -mx-4 flex gap-2 px-4 md:mx-0 md:px-0" aria-label="Filtrar por categoría">
              {categories.map((category) => (
                <OptionChip
                  key={category.value}
                  size="sm"
                  selected={selectedCategory === category.value}
                  onClick={() => setSelectedCategory(category.value)}
                  className="normal-case"
                >
                  {category.label}
                </OptionChip>
              ))}
            </div>
          </div>

          {status === 'loading' && (
            <div className="space-y-3 p-5">
              <p role="status" className="sr-only">Cargando productos…</p>
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="flex items-center gap-4" aria-hidden>
                  <div className="jm-skeleton size-12 shrink-0 !rounded-xl" />
                  <div className="jm-skeleton h-4 flex-1" />
                  <div className="jm-skeleton h-4 w-20" />
                </div>
              ))}
            </div>
          )}
          {status === 'error' && (
            <div role="alert" className="flex flex-col items-center gap-3 px-6 py-12 text-center">
              <span className="grid size-12 place-items-center rounded-full bg-jm-danger-soft text-jm-danger">
                <AlertTriangle className="size-5" aria-hidden />
              </span>
              <p className="max-w-md text-sm text-jm-danger">{loadError}</p>
              <Button onClick={() => void load()}>Reintentar</Button>
            </div>
          )}
          {status === 'ready' && (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="hidden w-[92px] pl-5 md:table-cell xl:w-[100px]"><span className="sr-only">Imagen</span></TableHead>
                    <TableHead className="pl-4 sm:pl-5 md:pl-1">Producto</TableHead>
                    <TableHead className="hidden xl:table-cell">Categoría</TableHead>
                    <TableHead className="px-2 text-right sm:px-3">Precio</TableHead>
                    <TableHead className="px-2 text-right sm:px-3">Stock</TableHead>
                    <TableHead className="hidden sm:table-cell">Estado</TableHead>
                    <TableHead className="pr-3 text-right sm:pr-5">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredProducts.map((product) => {
                    const image = product.materials.flatMap((m) => m.images).find((u) => !isBrokenImageUrl(u));
                    return (
                      <TableRow
                        key={product.id}
                        id={`product-row-${product.id}`}
                        data-highlighted={highlightId === product.id ? 'true' : undefined}
                        className={cn(highlightId === product.id && 'bg-jm-lavender-soft/80 hover:bg-jm-lavender-soft')}
                      >
                        <TableCell className="hidden py-2.5 pl-5 md:table-cell">
                          {image ? (
                            <img src={image} alt="" loading="lazy" className="size-14 max-w-none rounded-xl bg-jm-lavender-soft object-cover xl:size-16" />
                          ) : (
                            <div className="grid size-14 place-items-center rounded-xl bg-jm-lavender-soft text-jm-muted-strong xl:size-16" role="img" aria-label="Sin imagen">
                              <ImageOff className="size-4" aria-hidden />
                            </div>
                          )}
                        </TableCell>
                        <TableCell className="min-w-[96px] whitespace-normal pl-4 sm:min-w-[150px] sm:pl-5 md:min-w-[200px] md:pl-1">
                          <span className="line-clamp-2 font-semibold text-jm-text">{product.name}</span>
                          <span className="mt-0.5 block text-[11px] text-jm-muted-strong">
                            <span className="font-mono">{product.sku ?? 'Sin SKU'}</span>
                            <span className="xl:hidden"> · {categoryLabel(product.category)}</span>
                          </span>
                        </TableCell>
                        <TableCell className="hidden text-jm-muted-strong xl:table-cell">{categoryLabel(product.category)}</TableCell>
                        <TableCell className="px-2 text-right tabular sm:px-3">
                          <span className="block font-semibold text-jm-primary-deep">{priceOf(product).pen === null ? '—' : formatPEN(priceOf(product).pen as number)}</span>
                          <span className="block text-[11px] text-jm-muted-strong">{formatUSD(priceOf(product).usd)}</span>
                        </TableCell>
                        <TableCell className="px-2 text-right sm:px-3">
                          <span className={cn('inline-flex items-center gap-1.5 tabular', product.stock < 10 && 'font-semibold text-jm-danger')}>
                            {product.stock < 10 && <span aria-hidden className="size-1.5 rounded-full bg-jm-danger" />}
                            {product.stock}
                          </span>
                        </TableCell>
                        <TableCell className="hidden sm:table-cell">
                          <Badge variant={product.active ? 'success' : 'neutral'}>
                            {product.active ? 'Activo' : 'Inactivo'}
                          </Badge>
                        </TableCell>
                        <TableCell className="whitespace-nowrap pr-3 text-right sm:pr-5">
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={pendingId !== null}
                            onClick={() => void toggleActive(product.id, product.active)}
                            aria-label={`${product.active ? 'Desactivar' : 'Activar'} ${product.name}`}
                            title={product.active ? 'Desactivar' : 'Activar'}
                            className={product.active ? 'text-jm-muted-strong hover:text-jm-danger' : 'text-jm-vibrant-ink'}
                          >
                            {product.active ? <PowerOff className="size-4" /> : <Power className="size-4" />}
                          </Button>
                          <Button variant="secondary" size="sm" onClick={() => navigate(`/admin/producto/${product.id}`)} className="ml-1 w-9 px-0 sm:w-auto sm:px-3">
                            <Pencil className="size-3.5" />
                            <span className="sr-only sm:not-sr-only">Editar</span>
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              {filteredProducts.length === 0 && (
                <EmptyState icon={PackageSearch} title="No se encontraron productos" description="Prueba con otra búsqueda o categoría." />
              )}
            </div>
          )}
        </div>
    </AdminShell>
  );
}
