import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { Button } from '../components/ui/button';
import { Product } from '../types';
import { supabase } from '../../lib/supabase';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { ArrowLeft, Save, Power, PowerOff } from 'lucide-react';
import { toast } from 'sonner';
import { Badge } from '../components/ui/badge';

export function AdminProductDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { currentUser } = useApp();
  
  const [productData, setProductData] = useState<Product | null>(null);
  const [loadingProduct, setLoadingProduct] = useState(true);

  const [isEditing, setIsEditing] = useState(false);
  const [showAddSize, setShowAddSize] = useState(false);
  const [newSize, setNewSize] = useState('');
  const [showAddMaterial, setShowAddMaterial] = useState(false);
  const [newMaterial, setNewMaterial] = useState('');
  const [formData, setFormData] = useState({
    name: '',
    description: '',
    price: 0,
    stock: 0,
    active: true
  });

  useEffect(() => {
    if (currentUser?.role !== "admin") {
  navigate('/login');
  }
  }, [currentUser, navigate]);

  useEffect(() => {
  const loadProduct = async () => {
    if (!id) return;

    setLoadingProduct(true);

    const { data, error } = await supabase
      .from('products')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      console.error('Error cargando producto:', error);
      setProductData(null);
      setLoadingProduct(false);
      return;
    }

    const mappedProduct: Product = {
      id: data.id,
      name: data.name,
      description: data.description || '',
      price: Number(data.price) || 0,
      image: data.image || undefined,
      category: data.category,

      materials: Array.isArray(data.materials)
        ? data.materials
        : data.material
          ? [{
              type: data.material,
              images: data.image ? [data.image] : []
            }]
          : [],

      sizes: data.size
        ? String(data.size)
            .split(',')
            .map((s: string) => s.trim())
            .filter(Boolean)
        : undefined,

      lengths: data.length
        ? String(data.length)
            .split(',')
            .map((l: string) => Number(l.trim()))
            .filter((l: number) => !isNaN(l))
        : undefined,

      stock: Number(data.stock) || 0,
      active: data.active ?? true,
      soldCount: Number(data.soldCount) || 0,

      reviews: Array.isArray(data.reviews)
        ? data.reviews
        : [],

      targetGender: data.targetGender || 'unisex',
    };

    setProductData(mappedProduct);
    setFormData({
    name: mappedProduct.name,
    description: mappedProduct.description,
    price: mappedProduct.price,
    stock: mappedProduct.stock,
    active: mappedProduct.active
  });
    setLoadingProduct(false);
  };

  loadProduct();
}, [id]);

  if (currentUser?.role !== "admin") {
  return null;
}

if (loadingProduct) {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <p>Cargando producto...</p>
    </div>
  );
}

  if (!productData) {
      return (
      <div className="min-h-screen bg-[#f5f5f7] flex items-center justify-center">
        <div className="text-center">
          <h2 className="text-2xl font-bold text-[#1a1f3a] mb-4">Producto no encontrado</h2>
          <Button onClick={() => navigate('/admin')}>
            Volver al panel
          </Button>
        </div>
      </div>
    );
  }

  const handleSave = async () => {
  if (!productData) return;

  const { error } = await supabase
    .from('products')
    .update({
      name: formData.name,
      description: formData.description,
      price: formData.price,
      stock: formData.stock,
      active: formData.active,
      size: productData.sizes
        ? productData.sizes.join(', ')
        : null,
      length: productData.lengths
        ? productData.lengths.join(', ')
        : null,
      materials: productData.materials
    })
    .eq('id', productData.id);

  if (error) {
    console.error('Error actualizando producto:', error);
    toast.error('No se pudo actualizar el producto');
    return;
  }

  // Actualizar los datos mostrados en pantalla
  setProductData({
    ...productData,
    name: formData.name,
    description: formData.description,
    price: formData.price,
    stock: formData.stock,
    active: formData.active
  });

  toast.success('Producto actualizado correctamente');
  setIsEditing(false);
};

  const handleToggleActive = async () => {
  if (!productData) return;

  const newStatus = !formData.active;

  const { error } = await supabase
    .from('products')
    .update({
      active: newStatus
    })
    .eq('id', productData.id);

  if (error) {
    console.error('Error actualizando estado:', error);
    toast.error('No se pudo cambiar el estado del producto');
    return;
  }

  // Actualizar la interfaz
  setFormData({
    ...formData,
    active: newStatus
  });

  setProductData({
    ...productData,
    active: newStatus
  });

  toast.success(
    `Producto ${newStatus ? 'activado' : 'desactivado'} correctamente`
  );
};

    const removeSize = (size: string) => {
      setProductData({
        ...productData,
        sizes: productData.sizes?.filter(s => s !== size)
      });
    };

    const removeMaterial = (material: string) => {
      setProductData({
        ...productData,
        materials: productData.materials?.filter(m => m.type !== material)
      });
    };
    const addSize = () => {
      if (!newSize) return;

      setProductData({
        ...productData,
        sizes: [...(productData.sizes || []), newSize]
      });

      setNewSize('');
      setShowAddSize(false);
    };

    const addMaterial = () => {
    if (!newMaterial) return;

    setProductData({
      ...productData,
      materials: [
        ...(productData.materials || []),
        { type: newMaterial, images: [] }
      ]
    });

    setNewMaterial('');
    setShowAddMaterial(false);
  };

  return (
    <div className="min-h-screen bg-[#f5f5f7]">
      <div className="max-w-[1400px] mx-auto px-4 py-8">
        <Button
          variant="ghost"
          onClick={() => navigate('/admin')}
          className="mb-6"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Volver al panel
        </Button>

        <div className="space-y-3 mb-8">

        {/* FILA 1 */}
          <h1 className="text-3xl font-bold text-[#1a1f3a]">
            Detalle del Producto
          </h1>

          {/* FILA 2 */}
          <div className="flex items-center gap-3 flex-wrap">

              <Button
                variant="outline"
                onClick={handleToggleActive}
                className={formData.active 
                  ? 'text-red-600 hover:text-red-700' 
                  : 'text-green-600 hover:text-green-700'}
              >
                {formData.active ? (
                  <>
                    <PowerOff className="w-4 h-4 mr-2" />
                    Desactivar
                  </>
                ) : (
                  <>
                    <Power className="w-4 h-4 mr-2" />
                    Activar
                  </>
                )}
              </Button>

              {isEditing ? (
                <Button
                  onClick={handleSave}
                  className="bg-[#5b4c9f] hover:bg-[#4a3d85]"
                >
                  <Save className="w-4 h-4 mr-2" />
                  Guardar Cambios
                </Button>
              ) : (
                <Button
                  onClick={() => setIsEditing(true)}
                  className="bg-[#5b4c9f] hover:bg-[#4a3d85]"
                >
                  Editar Producto
                </Button>
              )}

              {/* 👇 AQUÍ VA EL BADGE */}
              <Badge className={formData.active 
                ? 'bg-green-100 text-green-800' 
                : 'bg-gray-100 text-gray-800'}>
                {formData.active ? 'Activo' : 'Inactivo'}
              </Badge>

            </div>

      </div>

        <div className="grid lg:grid-cols-2 gap-8">
          {/* Product Images */}
          <div className="space-y-6">
            <div className="bg-white rounded-lg p-6 shadow-sm">
              <h2 className="text-xl font-semibold text-[#1a1f3a] mb-4">Imágenes del Producto</h2>
              
            <div
  className={
    productData.materials.every(
      (material) => material.images.length === 1
    )
      ? "grid grid-cols-2 gap-4"
      : "space-y-6"
  }
>
  {productData.materials.map((material) => (
    <div key={material.type}>
      <h3 className="text-sm font-semibold text-[#1a1f3a] mb-3 capitalize">
        Material: {material.type.replace('-', ' ')}
      </h3>

      <div className="grid grid-cols-3 gap-4">

  {/* IMÁGENES DEL MATERIAL */}
  {material.images.map((image, index) => (
    <div
      key={index}
      className="relative aspect-square overflow-hidden rounded-lg bg-[#f5f5f7]"
    >
      <img
        src={image}
        alt={`${productData.name} - ${material.type}`}
        className="w-full h-full object-cover"
      />

      {isEditing && (
        <button
          type="button"
          onClick={() => {
            const updatedMaterials = productData.materials.map((m) => {
              if (m.type === material.type) {
                return {
                  ...m,
                  images: m.images.filter((_, i) => i !== index)
                };
              }

              return m;
            });

            setProductData({
              ...productData,
              materials: updatedMaterials
            });
          }}
          className="absolute top-2 right-2 bg-white rounded-full w-6 h-6 flex items-center justify-center shadow-md hover:bg-gray-200"
        >
          ✕
        </button>
      )}
    </div>
  ))}

  {/* BOTÓN + DE ESTE MATERIAL */}
  {isEditing && (
    <label
      htmlFor={`upload-${material.type}`}
      className="relative aspect-square overflow-hidden rounded-lg border-2 border-dashed border-gray-300 bg-white flex items-center justify-center cursor-pointer hover:bg-gray-50"
    >
      <span className="text-4xl text-gray-400">+</span>

      <input
        id={`upload-${material.type}`}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(e) => {
          const files = e.target.files;

          if (!files || files.length === 0) return;

          const newImages = Array.from(files).map((file) =>
            URL.createObjectURL(file)
          );

          const updatedMaterials = productData.materials.map((m) =>
            m.type === material.type
              ? {
                  ...m,
                  images: [...m.images, ...newImages]
                }
              : m
          );

          setProductData({
            ...productData,
            materials: updatedMaterials
          });

          e.target.value = '';
        }}
      />
    </label>
  )}

</div>

    </div>
  ))}
</div>

              
            </div>

            {/* Materials */}
            <div className="bg-white rounded-lg p-6 shadow-sm">
              <h2 className="text-xl font-semibold text-[#1a1f3a] mb-4">Materiales Disponibles</h2>
              {isEditing && (
                <button
                  onClick={() => setShowAddMaterial(true)}
                  className="bg-[#f5f5f7] px-3 py-1 rounded-lg hover:bg-gray-200 mb-2"
                >
                  +
                </button>
              )}
              <div className="flex flex-wrap gap-2">
                {productData.materials.map((material) => (
                  <div
                    key={material.type}
                    className="flex items-center gap-2 bg-[#f5f5f7] px-3 py-1 rounded-lg"
                  >
                    <span className="capitalize">
                      {material.type.replace('-', ' ')}
                    </span>

                    {isEditing && (
                      <button
                        onClick={() => removeMaterial(material.type)}
                        className="hover:bg-gray-300 rounded-full p-0.5"
                      >
                        ✕
                      </button>
                    )}

                  </div>
                ))}
              </div>
              </div>

              {showAddMaterial && (
                <div className="mt-3 flex gap-2">
                  <Input
                    placeholder="Nuevo material"
                    value={newMaterial}
                    onChange={(e) => setNewMaterial(e.target.value)}
                  />

                  <Button onClick={addMaterial}>
                    Añadir
                  </Button>

                  <Button
                    variant="outline"
                    onClick={() => setShowAddMaterial(false)}
                  >
                    X
                  </Button>
                </div>
              )}

            {/* Sizes / Lengths */}
            {(productData.sizes || productData.lengths) && (
            <div className="bg-white rounded-lg p-6 shadow-sm">
              <h2 className="text-xl font-semibold text-[#1a1f3a] mb-4">
                {productData.sizes ? 'Tallas Disponibles' : 'Largos Disponibles'}
              </h2>

              <div className="flex flex-wrap gap-2">
                {productData.sizes?.map((size) => (
                  <div
                    key={size}
                    className="flex items-center gap-2 bg-[#f5f5f7] px-3 py-1 rounded-lg"
                  >
                    <span>Talla {size}</span>

                    {isEditing && (
                      <button
                        onClick={() => removeSize(size)}
                        className="hover:bg-gray-300 rounded-full p-0.5"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                ))}
                    {isEditing && (
                      <button
                        onClick={() => setShowAddSize(true)}
                        className="bg-[#f5f5f7] px-3 py-1 rounded-lg hover:bg-gray-200"
                      >
                        +
                      </button>
                    )}
              </div>
            </div>
          )}

          {showAddSize && (
            <div className="mt-3 flex gap-2">
              <Input
                placeholder="Nueva talla"
                value={newSize}
                onChange={(e) => setNewSize(e.target.value)}
              />

              <Button onClick={addSize}>
                Añadir
              </Button>

              <Button
                variant="outline"
                onClick={() => setShowAddSize(false)}
              >
                X
              </Button>
            </div>
          )}
  </div>
          {/* Product Info */}
          <div className="space-y-6">
            <div className="bg-white rounded-lg p-6 shadow-sm">
              <h2 className="text-xl font-semibold text-[#1a1f3a] mb-6">Información del Producto</h2>
              
              <div className="space-y-4">
                <div>
                  <Label htmlFor="name">Nombre del producto</Label>
                  <Input
                    id="name"
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    disabled={!isEditing}
                  />
                </div>

                <div>
                  <Label htmlFor="category">Categoría</Label>
                  <Input
                    id="category"
                    value={productData.category.replace('-', ' ')}
                    disabled
                    className="capitalize"
                  />
                </div>

                <div>
                  <Label htmlFor="description">Descripción</Label>
                  <Textarea
                    id="description"
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    disabled={!isEditing}
                    rows={4}
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <Label htmlFor="price">Precio ($)</Label>
                    <Input
                      id="price"
                      type="number"
                      value={formData.price}
                      onChange={(e) => setFormData({ ...formData, price: Number(e.target.value) })}
                      disabled={!isEditing}
                    />
                  </div>

                  <div>
                    <Label htmlFor="stock">Stock</Label>
                    <Input
                      id="stock"
                      type="number"
                      value={formData.stock}
                      onChange={(e) => setFormData({ ...formData, stock: Number(e.target.value) })}
                      disabled={!isEditing}
                    />
                  </div>
                </div>

                <div>
                  <Label>Para quién</Label>
                  <Input
                    value={productData.targetGender === 'ella' ? 'Ella' : productData.targetGender === 'ellos' ? 'Ellos' : 'Babys'}
                    disabled
                    className="capitalize"
                  />
                </div>
              </div>
            </div>

            {/* Stats */}
            <div className="bg-white rounded-lg p-6 shadow-sm">
              <h2 className="text-xl font-semibold text-[#1a1f3a] mb-6">Estadísticas de Ventas</h2>
              
              <div className="grid grid-cols-2 gap-6">
                <div>
                  <p className="text-sm text-gray-600 mb-1">Veces vendido</p>
                  <p className="text-3xl font-bold text-[#5b4c9f]">{productData.soldCount}</p>
                </div>
                <div>
                  <p className="text-sm text-gray-600 mb-1">Ingresos totales</p>
                  <p className="text-3xl font-bold text-[#1a1f3a]">
                    ${(productData.soldCount * productData.price).toLocaleString()}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-gray-600 mb-1">Stock actual</p>
                  <p className={`text-3xl font-bold ${productData.stock < 10 ? 'text-red-600' : 'text-green-600'}`}>
                    {productData.stock}
                  </p>
                </div>
                <div>
                  <p className="text-sm text-gray-600 mb-1">Valor en stock</p>
                  <p className="text-3xl font-bold text-[#1a1f3a]">
                    ${(productData.stock * productData.price).toLocaleString()}
                  </p>
                </div>
              </div>

              {productData.stock < 10 && (
                <div className="mt-4 p-3 bg-red-50 rounded-lg">
                  <p className="text-sm text-red-600 font-medium">
                    ⚠️ Stock bajo - Considera reabastecer este producto
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
    
  );
}