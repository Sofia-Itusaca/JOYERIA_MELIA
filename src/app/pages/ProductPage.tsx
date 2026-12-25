import { useState, useRef, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { supabase } from '../../lib/supabase';
import { Button } from '../components/ui/button';
import { ShoppingCart, ArrowLeft, Star } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { Badge } from '../components/ui/badge';
import { Product } from '../types';
import { normalizeProduct, type ProductRow } from '../../lib/products';

export function ProductPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { addToCart, currentUser, exchangeRate } = useApp();
  
  const [product, setProduct] = useState<Product | null>(null);
  const [loadState, setLoadState] = useState<'loading' | 'ready' | 'unavailable'>('loading');

    useEffect(() => {
      // Al cambiar de producto se vacía el anterior y se ignoran respuestas tardías,
      // para no mostrar (ni añadir al carrito) tallas o precio de otro producto.
      let cancelled = false;
      const fetchProduct = async () => {
        setProduct(null);
        setLoadState('loading');
        const { data, error } = await supabase
          .from('products')
          .select('*')
          .eq('id', id)
          .maybeSingle();
        if (cancelled) return;

        const normalized = data && !error ? normalizeProduct(data as ProductRow) : null;
        // Un producto inactivo no se muestra ni se puede comprar desde su URL (R-6),
        // tampoco cuando lo abre un administrador.
        if (normalized && normalized.active) {
          setProduct(normalized);
          setLoadState('ready');
        } else {
          setProduct(null);
          setLoadState('unavailable');
        }
      };

      fetchProduct();
      return () => {
        cancelled = true;
      };
    }, [id]);
  
  const [selectedMaterial, setSelectedMaterial] = useState('');
  const [selectedSize, setSelectedSize] = useState(product?.sizes?.[0] || '');
  const [selectedLength, setSelectedLength] = useState(product?.lengths?.[0] || 0);
  const [currentImageIndex, setCurrentImageIndex] = useState(0);

  useEffect(() => {
  setSelectedMaterial(product?.materials?.[0]?.type || '');
  setSelectedSize(product?.sizes?.[0] || '');
  setSelectedLength(product?.lengths?.[0] || 0);
  setCurrentImageIndex(0);
}, [product?.id]);

  const touchStart = useRef(0);
  const touchEnd = useRef(0);

  
  if (!product) {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-4">
      {loadState === 'loading' ? (
        <p role="status">Cargando producto...</p>
      ) : (
        <>
          <p className="text-lg text-[#1a1f3a]">Este producto no está disponible.</p>
          <Button onClick={() => navigate('/catalogo')} className="bg-[#5b4c9f] hover:bg-[#4a3d85]">
            Volver al catálogo
          </Button>
        </>
      )}
    </div>
  );
}
  

  const currentMaterial = product.materials.find(m => m.type === selectedMaterial) || product.materials[0];
  const images = currentMaterial?.images || [];

  const handleAddToCart = () => {
    addToCart(
      product,
      selectedMaterial,
      product.sizes ? selectedSize : undefined,
      product.lengths ? selectedLength : undefined
    );
  };

  return (
    <div className="min-h-screen bg-[#f5f5f7]">
      <div className="max-w-[1400px] mx-auto px-4 py-2">

        <Button
          variant="ghost"
          onClick={() => navigate('/catalogo')}
          className="mb-2"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Volver al catálogo
        </Button>

        <div className="grid lg:grid-cols-2 gap-4 bg-white rounded-lg p-4 shadow-sm">

{/* Images */}
<div className="space-y-4">

<div
className="relative w-full mx-auto overflow-hidden rounded-lg bg-[#f5f5f7]"
onTouchStart={(e) => {
touchStart.current = e.targetTouches[0].clientX;
}}
onTouchMove={(e) => {
touchEnd.current = e.targetTouches[0].clientX;
}}
onTouchEnd={() => {
if (touchStart.current - touchEnd.current > 50) {
setCurrentImageIndex(
(currentImageIndex + 1) % (images.length || 1)
);
}

if (touchStart.current - touchEnd.current < -50) {
setCurrentImageIndex(
currentImageIndex === 0
? images.length - 1
: currentImageIndex - 1
);
}
}}
>

<img
src={images[currentImageIndex] || product.image || ''}
alt={product.name}
className="w-full object-contain"
/>

{/* contador */}
<div className="absolute top-2 right-2 bg-black/70 text-white text-xs px-2 py-1 rounded-full">
{images.length > 0 ? currentImageIndex + 1 : 0}/{images.length}
</div>

</div>

{/* thumbnails solo PC */}
<div className="hidden lg:flex gap-2">
{images.map((image, index) => (
<button
key={index}
onClick={() => setCurrentImageIndex(index)}
className={`aspect-square w-20 overflow-hidden rounded-lg border-2 ${
index === currentImageIndex
? 'border-[#5b4c9f]'
: 'border-transparent'
}`}
>
<img
src={image}
alt=""
className="w-full h-full object-cover"
/>
</button>
))}
</div>

</div>

{/* Product Info */}
<div className="space-y-4">

<div>
<Badge className="mb-3 bg-[#5b4c9f]/10 text-[#5b4c9f]">
{product.category.replace('-', ' ').toUpperCase()}
</Badge>

<h1 className="text-3xl font-bold text-[#1a1f3a] mb-3">
{product.name}
</h1>

<div className="mb-4 flex flex-col">
  
  {/* USD pequeño */}
  <p className="text-sm text-[#5b4c9f] font-medium">
    $ {(product.price / exchangeRate).toFixed(2)}
  </p>

  {/* SOLES grande */}
  <p className="text-3xl font-bold text-green-600">
    S/ {product.price.toFixed(2)}
  </p>

</div>

<p className="text-gray-600 leading-relaxed">
{product.description}
</p>
</div>

{/* Material */}
{product.materials.length > 1 && (
<div>
<label className="block text-sm font-semibold mb-2">
Material
</label>

<div className="flex gap-2 flex-wrap">
{product.materials.map(material => (
<button
key={material.type}
onClick={() => {
setSelectedMaterial(material.type);
setCurrentImageIndex(0);
}}
className={`px-3 py-2 rounded-lg ${
selectedMaterial === material.type
? 'bg-[#5b4c9f] text-white'
: 'bg-gray-100'
}`}
>
{material.type}
</button>
))}
</div>
</div>
)}

{/* Talla */}
{product.sizes && (
<div>
<label className="block text-sm font-semibold mb-2">
Talla
</label>

<div className="flex gap-2 flex-wrap">
{product.sizes.map(size => (
<button
key={size}
onClick={() => setSelectedSize(size)}
className={`px-3 py-2 rounded-lg ${
selectedSize === size
? 'bg-[#5b4c9f] text-white'
: 'bg-gray-100'
}`}
>
{size}
</button>
))}
</div>
</div>
)}

{/* Largo */}
{product.lengths && (
<div>
<label className="block text-sm font-semibold mb-2">
Largo
</label>

<div className="flex gap-2 flex-wrap">
{product.lengths.map(length => (
<button
key={length}
onClick={() => setSelectedLength(length)}
className={`px-3 py-2 rounded-lg ${
selectedLength === length
? 'bg-[#5b4c9f] text-white'
: 'bg-gray-100'
}`}
>
{length}cm
</button>
))}
</div>
</div>
)}

<Button
onClick={handleAddToCart}
className="
w-full h-14
bg-gradient-to-r 
from-[#5b4c9f] 
to-[#8f7be8] 
text-white 
rounded-xl 
shadow-md 
hover:shadow-lg 
transition-all
"
>
<ShoppingCart className="w-5 h-5 mr-2" />
Añadir al carrito
</Button>

</div>

</div>

</div>
</div>
);
}
