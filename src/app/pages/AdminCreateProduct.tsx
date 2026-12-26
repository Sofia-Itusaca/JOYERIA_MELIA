import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../components/ui/button';
import { ProductForm } from '../components/admin/ProductForm';
import { AdminShell } from '../components/admin/AdminShell';
import { emptyFormValues, type ProductFormValues } from '../../lib/products';
import { createProduct } from '../../lib/productApi';

/**
 * Alta de producto. El acceso lo controla RequireAdmin y la escritura la
 * autoriza el servidor (products_insert_admin). El SKU lo asigna la BD.
 */
export function AdminCreateProduct() {
  const navigate = useNavigate();

  const handleSubmit = async (values: ProductFormValues) => {
    try {
      const row = await createProduct(values);
      toast.success(row.product_code ? `Producto creado (SKU ${row.product_code})` : 'Producto creado');
      // Solo tras el INSERT confirmado: vuelve a Productos y resalta el nuevo.
      navigate('/admin', { state: { highlightId: row.id } });
    } catch (e) {
      // Error: se queda en el formulario con los datos escritos.
      toast.error(e instanceof Error ? e.message : 'No se pudo crear el producto.');
    }
  };

  return (
    <AdminShell
      title="Crear Nuevo Producto"
      description="El SKU se asigna automáticamente al guardar."
      eyebrow={
        <Button variant="ghost" size="sm" onClick={() => navigate('/admin')} className="-ml-2 mb-1 text-jm-muted-strong">
          <ArrowLeft className="size-4" />
          Volver al panel
        </Button>
      }
    >
        <ProductForm
          initialValues={emptyFormValues()}
          submitLabel="Crear Producto"
          submittingLabel="Creando…"
          onSubmit={handleSubmit}
          onCancel={() => navigate('/admin')}
        />
    </AdminShell>
  );
}
