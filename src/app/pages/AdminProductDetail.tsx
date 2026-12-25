import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Power, PowerOff, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../components/ui/button';
import { Badge } from '../components/ui/badge';
import { ProductForm } from '../components/admin/ProductForm';
import { DeleteProductDialog } from '../components/admin/DeleteProductDialog';
import { readOptions, rowToFormValues, type ProductFormValues, type ProductRow } from '../../lib/products';
import { deleteProductPermanently, fetchAdminProduct, setProductActive, updateProduct } from '../../lib/productApi';

/**
 * Edición de un producto real. Desactivar es la eliminación lógica (se oculta del
 * catálogo). La eliminación permanente va aparte, con confirmación, y la decide el
 * servidor (RPC admin_delete_product). El SKU se muestra pero nunca se envía.
 */
export function AdminProductDetail() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [row, setRow] = useState<ProductRow | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'not_found' | 'error'>('loading');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [formVersion, setFormVersion] = useState(0);
  const [toggling, setToggling] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const deletingRef = useRef(false);

  const load = useCallback(async () => {
    if (!id) return;
    setStatus('loading');
    try {
      const data = await fetchAdminProduct(id);
      if (!data) {
        setStatus('not_found');
        return;
      }
      setRow(data);
      setFormVersion((v) => v + 1);
      setStatus('ready');
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'No se pudo cargar el producto.');
      setStatus('error');
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  if (status === 'loading') {
    return <div role="status" className="min-h-[50vh] flex items-center justify-center text-gray-600">Cargando producto…</div>;
  }

  if (status === 'not_found' || status === 'error' || !row) {
    return (
      <div className="min-h-[50vh] flex flex-col items-center justify-center gap-4 text-center px-4">
        <h2 className="text-2xl font-bold text-[#1a1f3a]">
          {status === 'error' ? 'No se pudo cargar el producto' : 'Producto no encontrado'}
        </h2>
        {loadError && status === 'error' && <p className="text-gray-600">{loadError}</p>}
        <div className="flex gap-3">
          {status === 'error' && <Button onClick={() => void load()}>Reintentar</Button>}
          <Button variant="outline" onClick={() => navigate('/admin')}>Volver al panel</Button>
        </div>
      </div>
    );
  }

  const active = row.active !== false;

  const handleDelete = async (confirmation: string) => {
    if (deletingRef.current) return; // evita dobles envíos aunque se pulse dos veces muy rápido
    deletingRef.current = true;
    setDeleting(true);
    setDeleteError(null);
    try {
      const result = await deleteProductPermanently(row.id, confirmation);
      toast.success(`Producto «${result.name ?? row.name ?? ''}» (${result.sku ?? row.product_code ?? 'sin SKU'}) eliminado permanentemente`);
      if (result.orphanedImages.length > 0) {
        toast.warning(
          `${result.orphanedImages.length} imagen(es) del producto no se pudieron borrar del almacenamiento. Ya no las usa ningún producto y pueden limpiarse más tarde.`
        );
      }
      navigate('/admin', { replace: true }); // el panel recarga la lista y los contadores
    } catch (e) {
      setDeleteError(e instanceof Error ? e.message : 'No se pudo eliminar el producto.');
      deletingRef.current = false;
      setDeleting(false);
    }
  };

  const handleToggleActive = async () => {
    if (toggling || deleting) return;
    setToggling(true);
    try {
      const updated = await setProductActive(row.id, !active);
      setRow(updated);
      toast.success(updated.active === false ? 'Producto desactivado: ya no aparece en el catálogo' : 'Producto activado');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo cambiar el estado.');
    } finally {
      setToggling(false);
    }
  };

  const handleSave = async (values: ProductFormValues) => {
    try {
      // El estado activo se gestiona con su propio botón: se usa el valor actual
      // de la fila para no revertir un cambio hecho después de abrir el formulario.
      const result = await updateProduct(row, { ...values, active });
      if (!result.changed) {
        toast.info('No hay cambios que guardar');
        return;
      }
      setRow(result.row);
      setFormVersion((v) => v + 1); // recarga el formulario con lo guardado
      toast.success('Producto actualizado');
      if (result.cleanup?.skipped) {
        toast.warning('No se pudieron limpiar las imágenes antiguas; quedan en el almacenamiento.');
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo guardar el producto.');
    }
  };

  return (
    <div className="min-h-screen bg-[#f5f5f7]">
      <div className="max-w-[1200px] mx-auto px-4 py-8">
        <Button variant="ghost" onClick={() => navigate('/admin')} className="mb-6">
          <ArrowLeft className="w-4 h-4 mr-2" />
          Volver al panel
        </Button>

        <div className="flex flex-wrap items-center gap-3 mb-8">
          <h1 className="text-3xl font-bold text-[#1a1f3a] mr-2">Editar Producto</h1>
          <span className="text-sm text-gray-600">
            SKU: <strong data-testid="product-sku">{row.product_code ?? '—'}</strong>
          </span>
          <Badge className={active ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-800'}>
            {active ? 'Activo' : 'Inactivo'}
          </Badge>
          <Button
            variant="outline"
            onClick={() => void handleToggleActive()}
            disabled={toggling || deleting}
            className={active ? 'text-red-600 hover:text-red-700' : 'text-green-600 hover:text-green-700'}
          >
            {active ? <PowerOff className="w-4 h-4 mr-2" /> : <Power className="w-4 h-4 mr-2" />}
            {active ? 'Desactivar' : 'Activar'}
          </Button>
        </div>

        <ProductForm
          key={formVersion}
          initialValues={rowToFormValues(row)}
          invalidLengths={readOptions(row).invalidLengths}
          submitLabel="Guardar Cambios"
          submittingLabel="Guardando…"
          onSubmit={handleSave}
          onCancel={() => navigate('/admin')}
        />

        <section aria-labelledby="danger-zone" className="mt-10 rounded-lg border border-red-200 bg-white p-6">
          <h2 id="danger-zone" className="text-lg font-semibold text-red-700">Zona de peligro</h2>
          <p className="mt-1 mb-4 text-sm text-gray-600">
            Para ocultar el producto usa «Desactivar». La eliminación permanente borra el producto de la base de datos y no
            se puede deshacer.
          </p>
          <Button
            className="bg-red-600 text-white hover:bg-red-700"
            onClick={() => {
              setDeleteError(null);
              setDeleteOpen(true);
            }}
            disabled={deleting || toggling}
          >
            <Trash2 className="w-4 h-4 mr-2" />
            Eliminar permanentemente
          </Button>
        </section>

        <DeleteProductDialog
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          productName={row.name ?? ''}
          sku={row.product_code ?? null}
          busy={deleting}
          error={deleteError}
          onConfirm={(c) => void handleDelete(c)}
        />
      </div>
    </div>
  );
}
