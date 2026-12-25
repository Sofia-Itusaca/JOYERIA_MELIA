import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { ArrowLeft, Package, CreditCard } from 'lucide-react';
import { toast } from 'sonner';
import { supabase } from '../../lib/supabase';

export function CheckoutPage() {
  const { currentUser, cart, clearCart } = useApp();
  const navigate = useNavigate();
  const [deliveryMethod, setDeliveryMethod] = useState<'pickup' | 'delivery'>('pickup');

  const subtotal = cart.reduce(
    (sum, item) => sum + item.product.price * item.quantity,
    0
  );

  const shipping =
    deliveryMethod === 'pickup'
      ? 0
      : subtotal > 5000
        ? 0
        : 200;

  const total = subtotal + shipping;

const handleSubmit = async (e: React.FormEvent) => {
  e.preventDefault();

  if (!currentUser) {
    toast.error('Debes iniciar sesión para realizar una compra');
    navigate('/login');
    return;
  }

  try {
    // 1. Crear el pedido
    const { data: order, error: orderError } = await supabase
      .from('pedidos')
      .insert({
        user_id: currentUser.id,
        total: total,
        status: 'paid',
        delivery_method: deliveryMethod,
      })
      .select()
      .single();

    if (orderError) {
      console.error('Error creando pedido:', orderError);
      toast.error('No se pudo crear el pedido');
      return;
    }

    // 2. Guardar los productos del pedido
    const orderProducts = cart.map((item) => ({
      order_id: order.id,
      product_id: item.productId,
      quantity: item.quantity,
      price: item.product.price,
    }));

    const { error: productsError } = await supabase
      .from('pedidos_producto')
      .insert(orderProducts);

    if (productsError) {
      console.error('Error guardando productos:', productsError);
      toast.error('El pedido se creó, pero hubo un problema guardando los productos');
      return;
    }

    // 3. Todo salió correctamente
    toast.success('¡Pedido realizado con éxito!');

    clearCart();
    navigate('/');
  } catch (error) {
    console.error('Error inesperado:', error);
    toast.error('Ocurrió un error al procesar el pedido');
  }
};

  const [showConfirmData, setShowConfirmData] = useState(false);

  if (cart.length === 0) {
    return (
      <div className="min-h-screen bg-[#f5f5f7] flex items-center justify-center">
        <div className="text-center bg-white p-12 rounded-lg shadow-sm">
          <Package className="w-16 h-16 text-gray-400 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-[#1a1f3a] mb-4">
            Tu carrito está vacío
          </h2>
          <Button onClick={() => navigate('/catalogo')} className="bg-[#5b4c9f] hover:bg-[#4a3d85]">
            Ir al catálogo
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f5f5f7]">
      <div className="max-w-6xl mx-auto px-4 py-3">
        <Button
          variant="ghost"
          onClick={() => navigate('/catalogo')}
          className="mb-2"
        >
          <ArrowLeft className="w-4 h-4 mr-2" />
          Volver al catálogo
        </Button>

        <h1 className="text-2xl md:text-3xl font-bold text-[#1a1f3a] mb-4">Finalizar Compra</h1>

        <div className="bg-white rounded-lg p-6 shadow-sm mb-6">
          <h2 className="text-xl font-semibold text-[#1a1f3a] mb-6">
            Forma de entrega
          </h2>

          <div className="grid md:grid-cols-2 gap-4">

            {/* RECOJO EN TIENDA */}
            <button
              type="button"
              onClick={() => setDeliveryMethod('pickup')}
              className={`text-left border rounded-lg p-4 transition ${
                deliveryMethod === 'pickup'
                  ? 'border-[#5b4c9f] bg-[#f5f3fb]'
                  : 'border-gray-200 bg-white'
              }`}
            >
              <div className="flex items-center gap-3">
                <div
                  className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                    deliveryMethod === 'pickup'
                      ? 'border-[#5b4c9f]'
                      : 'border-gray-300'
                  }`}
                >
                  {deliveryMethod === 'pickup' && (
                    <div className="w-2.5 h-2.5 rounded-full bg-[#5b4c9f]" />
                  )}
                </div>

                <div>
                  <p className="font-semibold text-[#1a1f3a]">
                    🏪 Recojo en tienda
                  </p>

                  <p className="text-sm text-gray-500 mt-1">
                    Recoge tu pedido directamente en nuestra tienda.
                  </p>
                </div>
              </div>
            </button>

            {/* DELIVERY */}
            <button
              type="button"
              onClick={() => setDeliveryMethod('delivery')}
              className={`text-left border rounded-lg p-4 transition ${
                deliveryMethod === 'delivery'
                  ? 'border-[#5b4c9f] bg-[#f5f3fb]'
                  : 'border-gray-200 bg-white'
              }`}
            >
              <div className="flex items-center gap-3">
                <div
                  className={`w-5 h-5 rounded-full border-2 flex items-center justify-center ${
                    deliveryMethod === 'delivery'
                      ? 'border-[#5b4c9f]'
                      : 'border-gray-300'
                  }`}
                >
                  {deliveryMethod === 'delivery' && (
                    <div className="w-2.5 h-2.5 rounded-full bg-[#5b4c9f]" />
                  )}
                </div>

                <div>
                  <p className="font-semibold text-[#1a1f3a]">
                    🚚 Delivery
                  </p>

                  <p className="text-sm text-gray-500 mt-1">
                    Recibe tu pedido en la dirección registrada.
                  </p>
                </div>
              </div>
            </button>

          </div>
        </div>

            <div className="bg-white rounded-lg p-6 shadow-sm">
              <h2 className="text-xl font-semibold text-[#1a1f3a] mb-6 flex items-center">
                <CreditCard className="w-5 h-5 mr-2" />
                Método de Pago
              </h2>
              
              <div className="space-y-3">
                <div className="border border-border rounded-lg p-4 bg-[#f5f5f7]">
                  <p className="text-sm text-gray-600 mb-2">
                    El pago se realizará al momento de la entrega
                  </p>
                  <p className="text-xs text-gray-500">
                    Aceptamos efectivo y tarjetas (débito/crédito)
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* Order Summary */}
          <div>
            <div className="max-w-6xl mx-auto px-4 py-3">
              <div className="bg-white rounded-lg p-6 shadow-sm mt-6">
              <div className="flex justify-between items-center mb-6">
                <h2 className="text-xl font-semibold text-[#1a1f3a]">
                Resumen del Pedido
                </h2>

                <Button
                size="sm"
                className="bg-[#5b4c9f] hover:bg-[#4a3d85] text-white"
                onClick={() => {
                navigate('/');
                setTimeout(() => {
                window.dispatchEvent(new Event("openCart"));
                }, 200);
                }}
                >
                Editar carrito
                </Button>

                </div>
                


              <div className="space-y-4 mb-6">
                {cart.map((item) => {
                const selectedMaterialData = item.product.materials.find(
                m => m.type === item.selectedMaterial
                );
                const image = selectedMaterialData?.images[0] || '';

                return (
                <div
                key={`${item.productId}-${item.selectedMaterial}`}
                className="flex gap-4 items-start"
                >
                <img
                src={image}
                alt={item.product.name}
                className="w-20 h-20 object-cover rounded-md"
                />

                <div className="flex-1 min-w-0">
                <h3 className="text-sm font-medium text-[#1a1f3a] truncate">
                {item.product.name}
                </h3>

                <p className="text-xs text-gray-500 mt-1 capitalize">
                {item.selectedMaterial.replace('-', ' ')}
                {item.selectedSize && ` • Talla ${item.selectedSize}`}
                {item.selectedLength && ` • ${item.selectedLength}cm`}
                </p>

                <p className="text-sm text-gray-600 mt-1">
                Cantidad: {item.quantity}
                </p>
                </div>

                <div className="flex flex-col items-end gap-2">
                <p className="text-sm font-semibold text-[#5b4c9f]">
                ${(item.product.price * item.quantity).toLocaleString()}
                </p>

                
                </div>

                </div>
                );
                })}
                </div>

              <div className="border-t border-border pt-4 space-y-2">
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">Subtotal</span>
                  <span className="font-medium text-[#1a1f3a]">
                    ${subtotal.toLocaleString()}
                  </span>
                </div>
                <div className="flex justify-between text-sm">
                  <span className="text-gray-600">Envío</span>
                  <span className="font-medium text-[#1a1f3a]">
                    {shipping === 0 ? 'Gratis' : `$${shipping}`}
                  </span>
                </div>
                {shipping === 0 && (
                  <p className="text-xs text-green-600">
                    ✓ Envío gratis en compras mayores a $5,000
                  </p>
                )}
              </div>

              <div className="border-t border-border pt-4 mt-4">
                <div className="flex justify-between items-center mb-6">
                  <span className="text-lg font-semibold text-[#1a1f3a]">Total</span>
                  <span className="text-2xl font-bold text-[#5b4c9f]">
                    ${total.toLocaleString()}
                  </span>
                </div>

                <Button
                onClick={() => setShowConfirmData(true)}
                  className="w-full h-12 bg-[#5b4c9f] hover:bg-[#4a3d85] text-white"
                >
                  Confirmar Pedido
                </Button>
                </div>
                {showConfirmData && (
                <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50">
                <div className="bg-white rounded-lg p-6 w-[90%] max-w-md">

                <h2 className="text-lg font-semibold mb-4">
                Confirmar datos de envío
                </h2>

                <div className="space-y-2 mb-6">
                <div className="space-y-2 mb-6">
                  <p>
                    <strong>Nombre:</strong> {currentUser?.name}
                  </p>

                  <p>
                    <strong>Teléfono:</strong> {currentUser?.phone}
                  </p>

                  <p>
                    <strong>Forma de entrega:</strong>{' '}
                    {deliveryMethod === 'pickup'
                      ? '🏪 Recojo en tienda'
                      : '🚚 Delivery'}
                  </p>

                  {deliveryMethod === 'delivery' && (
                    <p>
                      <strong>Dirección:</strong> {currentUser?.address}
                    </p>
                  )}
                </div>
                </div>

                <div className="flex gap-3">

                <Button
                className="flex-1 bg-[#5b4c9f]"
                onClick={handleSubmit}
                >
                Confirmar datos
                </Button>

                <Button
                variant="outline"
                onClick={() => navigate('/perfil?edit=true')}
                >
                Editar
                </Button>

                </div>

                </div>
                </div>
                )}

              </div>

              <div className="mt-6 p-4 bg-[#f5f5f7] rounded-lg">
                <p className="text-xs text-gray-600 text-center">
                  Al confirmar tu pedido, aceptas nuestros términos y condiciones
                </p>
              </div>
            </div>
          </div>
        </div>
  );
}
