import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import { Badge } from '../components/ui/badge';
import { Search, Plus, Eye, ArrowLeft, Power, PowerOff } from 'lucide-react';
import { CATEGORY_OPTIONS, formatPEN, isBrokenImageUrl, normalizeProduct, type ProductRow } from '../../lib/products';
import { fetchAdminProducts, setProductActive } from '../../lib/productApi';

const categories = [{ value: 'all', label: 'Todos' }, ...CATEGORY_OPTIONS];
const categoryLabel = (value: string) => CATEGORY_OPTIONS.find((c) => c.value === value)?.label ?? value;

export function AdminDashboard() {
  // El acceso lo controla RequireAdmin (verificación en el servidor).
  const navigate = useNavigate();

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
  const totalInventoryValue = products.reduce((sum, p) => sum + p.price * p.stock, 0);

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

  return (
    <div className="min-h-screen bg-[#f5f5f7]">
      <div className="max-w-[1600px] mx-auto px-4 py-8">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-8">
          <div>
            <Button variant="ghost" onClick={() => navigate('/perfil')} className="mb-2">
              <ArrowLeft className="w-4 h-4 mr-2" />
              Volver al perfil
            </Button>
            <h1 className="text-3xl font-bold text-[#1a1f3a]">Panel de Administrador</h1>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => navigate('/admin/sobre-nosotros')} variant="outline">
              Editar Información
            </Button>
            <Button onClick={() => navigate('/admin/pedidos')} variant="outline">
              Ver Pedidos
            </Button>
            <Button onClick={() => navigate('/admin/crear-producto')} className="bg-[#5b4c9f] hover:bg-[#4a3d85]">
              <Plus className="w-4 h-4 mr-2" />
              Nuevo Producto
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3 mb-8">
          <div className="bg-white rounded-lg p-3 md:p-6 shadow-sm text-center">
            <p className="text-xs md:text-sm text-gray-600 mb-1">Total Productos</p>
            <p className="text-xl md:text-2xl font-bold text-[#1a1f3a]">{totalProducts}</p>
          </div>
          <div className="bg-white rounded-lg p-3 md:p-6 shadow-sm text-center">
            <p className="text-xs md:text-sm text-gray-600 mb-1">Productos Activos</p>
            <p className="text-xl md:text-2xl font-bold text-green-600">{activeProducts}</p>
          </div>
          <div className="bg-white rounded-lg p-3 md:p-6 shadow-sm text-center">
            <p className="text-xs md:text-sm text-gray-600 mb-1">Valor Inventario</p>
            <p className="text-xl md:text-2xl font-bold text-[#1a1f3a]">{formatPEN(totalInventoryValue)}</p>
          </div>
        </div>

        <div className="bg-white rounded-lg p-6 shadow-sm mb-6">
          <div className="flex flex-col md:flex-row gap-4">
            <div className="flex-1 relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
              <Input
                type="text"
                aria-label="Buscar productos"
                placeholder="Buscar por nombre o SKU..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>
            <div className="flex gap-2 overflow-x-auto">
              {categories.map((category) => (
                <Button
                  key={category.value}
                  variant={selectedCategory === category.value ? 'default' : 'outline'}
                  onClick={() => setSelectedCategory(category.value)}
                  className={selectedCategory === category.value ? 'bg-[#5b4c9f] hover:bg-[#4a3d85]' : ''}
                >
                  {category.label}
                </Button>
              ))}
            </div>
          </div>
        </div>

        <div className="bg-white rounded-lg shadow-sm overflow-hidden">
          {status === 'loading' && <p role="status" className="text-center py-12 text-gray-500">Cargando productos…</p>}
          {status === 'error' && (
            <div role="alert" className="text-center py-12 space-y-3">
              <p className="text-red-600">{loadError}</p>
              <Button onClick={() => void load()}>Reintentar</Button>
            </div>
          )}
          {status === 'ready' && (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-20">Imagen</TableHead>
                    <TableHead>SKU</TableHead>
                    <TableHead>Nombre</TableHead>
                    <TableHead>Categoría</TableHead>
                    <TableHead>Precio</TableHead>
                    <TableHead>Stock</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead className="text-right">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredProducts.map((product) => {
                    const image = product.materials.flatMap((m) => m.images).find((u) => !isBrokenImageUrl(u));
                    return (
                      <TableRow key={product.id} className="hover:bg-[#f5f5f7]">
                        <TableCell>
                          {image ? (
                            <img src={image} alt={product.name} className="w-12 h-12 object-cover rounded" />
                          ) : (
                            <div className="w-12 h-12 rounded bg-gray-100" aria-label="Sin imagen" />
                          )}
                        </TableCell>
                        <TableCell className="font-mono text-xs">{product.sku ?? '—'}</TableCell>
                        <TableCell className="font-medium text-[#1a1f3a]">{product.name}</TableCell>
                        <TableCell>{categoryLabel(product.category)}</TableCell>
                        <TableCell className="font-semibold text-[#5b4c9f]">{formatPEN(product.price)}</TableCell>
                        <TableCell>
                          <span className={product.stock < 10 ? 'text-red-600 font-semibold' : ''}>{product.stock}</span>
                        </TableCell>
                        <TableCell>
                          <Badge className={product.active ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}>
                            {product.active ? 'Activo' : 'Inactivo'}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          <Button
                            variant="ghost"
                            size="sm"
                            disabled={pendingId !== null}
                            onClick={() => void toggleActive(product.id, product.active)}
                            aria-label={`${product.active ? 'Desactivar' : 'Activar'} ${product.name}`}
                          >
                            {product.active ? <PowerOff className="w-4 h-4" /> : <Power className="w-4 h-4" />}
                          </Button>
                          <Button variant="ghost" size="sm" onClick={() => navigate(`/admin/producto/${product.id}`)}>
                            <Eye className="w-4 h-4 mr-2" />
                            Editar
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
              {filteredProducts.length === 0 && (
                <div className="text-center py-12">
                  <p className="text-gray-500">No se encontraron productos</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
