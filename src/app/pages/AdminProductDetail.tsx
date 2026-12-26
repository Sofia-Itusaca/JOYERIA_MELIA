import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { ArrowLeft, Power, PowerOff, Trash2, Loader2, PackageX } from 'lucide-react';
import { AdminShell } from '../components/admin/AdminShell';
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
    return (
      <div role="status" className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-jm-muted-strong">
        <Loader2 className="size-6 animate-spin text-jm-primary" aria-hidden />
        Cargando producto…
      </div>
    );
  }

  if (status === 'not_found' || status === 'error' || !row) {
    return (
      <div className="flex min-h-[50vh] flex-col items-center justify-center gap-4 px-4 text-center">
        <span className="grid size-14 place-items-center rounded-full bg-jm-lavender text-jm-primary">
          <PackageX className="size-6" aria-hidden />
        </span>
        <h2 className="text-2xl font-semibold text-jm-text">
          {status === 'error' ? 'No se pudo cargar el producto' : 'Producto no encontrado'}
        </h2>
        {loadError && status === 'error' && <p className="text-jm-muted-strong">{loadError}</p>}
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
      if (result.preservedOrderLines) {
        toast.info(`Se conservaron ${result.preservedOrderLines} línea(s) de venta con su nombre, SKU, cantidad y precio.`);
      }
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
      toast.success('Producto actualizado');
      if (result.cleanup?.skipped) {
        toast.warning('No se pudieron limpiar las imágenes antiguas; quedan en el almacenamiento.');
      }
      // Solo tras el UPDATE confirmado: vuelve a Productos y resalta el editado.
      navigate('/admin', { state: { highlightId: result.row.id } });
    } catch (e) {
      // Error: se queda en el formulario sin perder lo escrito.
      toast.error(e instanceof Error ? e.message : 'No se pudo guardar el producto.');
    }
  };

  return (
    <AdminShell
      title="Editar Producto"
      eyebrow={
        <Button variant="ghost" size="sm" onClick={() => navigate('/admin')} className="-ml-2 mb-1 text-jm-muted-strong">
          <ArrowLeft className="size-4" />
          Volver al panel
        </Button>
      }
      description={
        <span className="mt-1 flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-jm-lavender-soft px-2.5 py-0.5 text-xs text-jm-muted-strong">
            SKU: <strong data-testid="product-sku" className="font-mono font-semibold text-jm-text">{row.product_code ?? '—'}</strong>
          </span>
          <Badge variant={active ? 'success' : 'neutral'}>
            {active ? 'Activo' : 'Inactivo'}
          </Badge>
        </span>
      }
      actions={
          <Button
            variant="outline"
            onClick={() => void handleToggleActive()}
            disabled={toggling || deleting}
            className={active ? 'text-jm-danger hover:!text-jm-danger hover:!border-jm-danger/40 hover:!bg-jm-danger-soft' : 'text-jm-vibrant-ink hover:!text-jm-vibrant-ink hover:!bg-jm-vibrant-soft'}
          >
            {active ? <PowerOff className="size-4" /> : <Power className="size-4" />}
            {active ? 'Desactivar' : 'Activar'}
          </Button>
      }
    >

        <ProductForm
          key={formVersion}
          initialValues={rowToFormValues(row)}
          invalidLengths={readOptions(row).invalidLengths}
          submitLabel="Guardar Cambios"
          submittingLabel="Guardando…"
          onSubmit={handleSave}
          onCancel={() => navigate('/admin')}
        />

        <section aria-labelledby="danger-zone" className="mt-8 flex flex-col gap-4 rounded-[calc(var(--radius)+4px)] border border-jm-danger/25 bg-jm-danger-soft/60 p-5 md:flex-row md:items-center md:justify-between md:p-6">
          <div>
          <h2 id="danger-zone" className="text-lg font-semibold text-jm-danger">Zona de peligro</h2>
          <p className="mt-1 max-w-2xl text-sm text-jm-muted-strong">
            Para ocultar el producto usa «Desactivar». La eliminación permanente borra el producto de la base de datos y no
            se puede deshacer. Las ventas registradas se conservan.
          </p>
          </div>
          <Button
            variant="destructive"
            className="shrink-0"
            onClick={() => {
              setDeleteError(null);
              setDeleteOpen(true);
            }}
            disabled={deleting || toggling}
          >
            <Trash2 className="size-4" />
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
    </AdminShell>
  );
}
