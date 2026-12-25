import { createContext, useContext, useState, ReactNode, useEffect, useMemo } from 'react';
import { User, CartItem, Product, StoreInfo } from '../types';
import { mockStoreInfo } from '../data/mock-data';
import { toast } from "sonner";
import { getDollarRateToday } from "../../lib/exchange";
import { useAuth } from "./AuthContext";

interface AppContextType {
/**
 * Datos de presentación del usuario autenticado, derivados de la sesión de
 * Supabase Auth (correo) y de public.profiles (nombre, teléfono).
 * No se persiste en localStorage y no contiene roles: para permisos usar
 * useAuth().isAdmin, que se verifica en el servidor.
 */
currentUser: User | null;
cart: CartItem[];
isCartOpen: boolean;
storeInfo: StoreInfo;
logout: () => Promise<void>;
addToCart: (product: Product, material: string, size?: string, length?: number) => void;
removeFromCart: (
  productId: string,
  material?: string,
  size?: string,
  length?: number
) => void;
updateCartQuantity: (productId: string, quantity: number) => void;
clearCart: () => void;
toggleCart: () => void;
closeCart: () => void;
updateStoreInfo: (info: StoreInfo) => void;
/** Actualiza nombre y teléfono en public.profiles. Devuelve true si se guardó. */
updateUser: (user: User) => Promise<boolean>;
exchangeRate: number;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: ReactNode }) {
  const [exchangeRate, setExchangeRate] = useState(3.8);

  useEffect(() => {
  getDollarRateToday()
    .then(rate => setExchangeRate(rate))
    .catch(() => {
      console.error("Error obteniendo dólar");
      setExchangeRate(3.8); // fallback
    });
}, []);


const { session, email, profile, signOut, updateProfile } = useAuth();

const currentUser = useMemo<User | null>(() => {
  if (!session) return null;
  return {
    id: session.user.id,
    name: profile?.name ?? '',
    email: email ?? '',
    phone: profile?.phone ?? '',
    // PENDIENTE: no existe columna de dirección en public.profiles.
    address: '',
  };
}, [session, email, profile]);

const [cart, setCart] = useState<CartItem[]>([]);
const [isCartOpen, setIsCartOpen] = useState(false);
const [storeInfo, setStoreInfo] = useState<StoreInfo>(mockStoreInfo);

// Load cart from localStorage
// (el usuario ya no se guarda aquí: la sesión la gestiona Supabase Auth)
useEffect(() => {
const savedCart = localStorage.getItem('joyasMeliaCart');
if (savedCart) {
  setCart(JSON.parse(savedCart));
}
}, []);

// Save cart
useEffect(() => {
localStorage.setItem('joyasMeliaCart', JSON.stringify(cart));
}, [cart]);

const logout = () => signOut();

const addToCart = (product: Product, material: string, size?: string, length?: number) => {


if (product.materials.length > 1 && !material) {
  toast.error("Selecciona un material");
  return;
}

if ((product.sizes?.length ?? 0) > 0 && !size) {
  toast.error("Selecciona una talla");
  return;
}

if ((product.lengths?.length ?? 0) > 0 && !length) {
  toast.error("Selecciona un largo");
  return;
}

const existingItem = cart.find(
  item => 
    item.productId === product.id &&
    item.selectedMaterial === material &&
    (item.selectedSize || "") === (size || "") &&
    (item.selectedLength || 0) === (length || 0)
);

if (existingItem) {
  setCart(cart.map(item =>
    item === existingItem
      ? { ...item, quantity: item.quantity + 1 }
      : item
  ));
} else {
  setCart([
    ...cart,
    {
      productId: product.id,
      product,
      quantity: 1,
      selectedMaterial: material,
      selectedSize: size,
      selectedLength: length
    }
  ]);
}

toast.success("Producto añadido al carrito");


};

const removeFromCart = (
  productId: string,
  material?: string,
  size?: string,
  length?: number
) => {
  setCart(
    cart.filter(
      item =>
        !(
          item.productId === productId &&
          item.selectedMaterial === material &&
          item.selectedSize === size &&
          item.selectedLength === length
        )
    )
  );
};

const updateCartQuantity = (
  productId: string,
  quantity: number,
  material?: string,
  size?: string,
  length?: number
) => {
if (quantity <= 0) {
removeFromCart(productId);
} else {
setCart(cart.map(item =>
item.productId === productId &&
item.selectedMaterial === material &&
item.selectedSize === size &&
item.selectedLength === length
? { ...item, quantity }
: item
));
}
};

const clearCart = () => {
setCart([]);
};

const toggleCart = () => {
setIsCartOpen(!isCartOpen);
};

const closeCart = () => {
setIsCartOpen(false);
};

const updateStoreInfo = (info: StoreInfo) => {
setStoreInfo(info);
};

  const updateUser = async (user: User): Promise<boolean> => {
    // Solo name y phone: authenticated no tiene permiso sobre otras columnas.
    const result = await updateProfile({ name: user.name, phone: user.phone });
    if (!result.ok) {
      toast.error(result.message);
      return false;
    }
    toast.success("Perfil actualizado");
    return true;
  };

return (
<AppContext.Provider value={{
currentUser,
cart,
isCartOpen,
storeInfo,
logout,
addToCart,
removeFromCart,
updateCartQuantity,
clearCart,
toggleCart,
closeCart,
updateStoreInfo,
updateUser,
exchangeRate
}}>
{children}
</AppContext.Provider>
);
}

export function useApp() {
const context = useContext(AppContext);
if (context === undefined) {
throw new Error('useApp must be used within AppProvider');
}
return context;
}

