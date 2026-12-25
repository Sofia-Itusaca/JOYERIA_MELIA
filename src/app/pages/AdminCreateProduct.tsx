import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '../components/ui/button';
import { ProductForm } from '../components/admin/ProductForm';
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
      navigate(`/admin/producto/${row.id}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'No se pudo crear el producto.');
    }
  };

  return (
    <div className="min-h-screen bg-[#f5f5f7]">
      <div className="max-w-[1200px] mx-auto px-4 py-8">
        <Button variant="ghost" onClick={() => navigate('/admin')} className="mb-6">
          <ArrowLeft className="w-4 h-4 mr-2" />
          Volver al panel
        </Button>
        <h1 className="text-3xl font-bold text-[#1a1f3a] mb-8">Crear Nuevo Producto</h1>
        <ProductForm
          initialValues={emptyFormValues()}
          submitLabel="Crear Producto"
          submittingLabel="Creando…"
          onSubmit={handleSubmit}
          onCancel={() => navigate('/admin')}
        />
      </div>
    </div>
  );
}
