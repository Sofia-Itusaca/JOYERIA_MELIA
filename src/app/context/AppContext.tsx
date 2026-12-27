import { createContext, useContext, useState, ReactNode, useEffect, useMemo, useCallback, useRef } from 'react';
import { User, CartItem, Product, StoreInfo } from '../types';
import { mockStoreInfo } from '../data/mock-data';
import { toast } from "sonner";
import { useAuth } from "./AuthContext";
import { supabase } from "../../lib/supabase";
import { formatAddress } from "../../lib/address";
import { normalizeProduct, type ProductRow } from "../../lib/products";

interface AppContextType {
/**
 * Datos de presentación del usuario autenticado, derivados de la sesión de
 * Supabase Auth (correo y dirección) y de public.profiles (nombre, teléfono).
 * No se persiste en localStorage y no contiene roles: para permisos usar
 * useAuth().isAdmin, que se verifica en el servidor.
 */
currentUser: User | null;
cart: CartItem[];
isCartOpen: boolean;
storeInfo: StoreInfo;
logout: () => Promise<void>;
/**
 * Añade una unidad. La línea pasa al principio del carrito (orden por última adición),
 * salvo con keepPosition (botón «+» dentro del propio carrito).
 */
addToCart: (product: Product, material: string, size?: string, length?: number, options?: { keepPosition?: boolean }) => void;
removeFromCart: (
  productId: string,
  material?: string,
  size?: string,
  length?: number
) => void;
/** Cambia la cantidad de una línea (producto + opciones). Con 0 o menos la elimina. No cambia el orden. */
updateCartQuantity: (productId: string, quantity: number, material?: string, size?: string, length?: number) => void;
clearCart: () => void;
toggleCart: () => void;
closeCart: () => void;
/** Actualiza nombre y teléfono en public.profiles. Devuelve true si se guardó. */
updateUser: (user: User) => Promise<boolean>;
/**
 * Estado del carrito respecto a la BD: 'syncing' mientras se leen los productos vigentes,
 * 'ready' cuando los precios y la disponibilidad están actualizados, 'error' si no se pudo.
 * El checkout solo permite confirmar con 'ready'.
 */
cartStatus: CartStatus;
/** Vuelve a leer de la BD los productos del carrito (precio y disponibilidad vigentes). */
refreshCartProducts: () => Promise<void>;
}

export type CartStatus = 'syncing' | 'ready' | 'error';

/**
 * Lo único que se guarda del carrito: identificadores, cantidades, opciones y la fecha de la
 * última adición (sin precios). Formato v3; los carritos v2 y anteriores se siguen leyendo.
 */
type StoredCartLine = {
  productId: string;
  quantity: number;
  selectedMaterial: string;
  selectedSize?: string;
  selectedLength?: number;
  /** Milisegundos (Date.now) de la última vez que se añadió. Ordena el carrito: más reciente primero. */
  addedAt: number;
};

const CART_KEY = 'joyasMeliaCart';

function readStoredLines(): StoredCartLine[] {
  try {
    const raw = localStorage.getItem(CART_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    // Formato actual { v: 2, lines } o formato anterior (array de CartItem con el producto copiado).
    const list = Array.isArray(parsed) ? parsed : (parsed as { lines?: unknown })?.lines;
    if (!Array.isArray(list)) return [];
    const lines = list
      .filter((l): l is StoredCartLine => !!l && typeof l.productId === 'string' && Number.isInteger(l.quantity) && l.quantity > 0)
      .map((l, index) => ({
        productId: l.productId,
        quantity: l.quantity,
        selectedMaterial: typeof l.selectedMaterial === 'string' ? l.selectedMaterial : '',
        selectedSize: l.selectedSize || undefined,
        selectedLength: l.selectedLength || undefined,
        // v2 y anteriores no tenían fecha y guardaban del más antiguo al más reciente:
        // la posición sirve de fecha relativa para conservar ese orden.
        addedAt: Number.isFinite(l.addedAt) && l.addedAt > 0 ? l.addedAt : index + 1,
      }));
    return sortByAddedAt(lines);
  } catch {
    return [];
  }
}

function toStoredLines(cart: CartItem[]): StoredCartLine[] {
  return cart.map(({ productId, quantity, selectedMaterial, selectedSize, selectedLength, addedAt }) => ({
    productId, quantity, selectedMaterial, selectedSize, selectedLength, addedAt: addedAt ?? 0,
  }));
}

/** Más reciente primero; a igual fecha se conserva el orden previo (sort estable). */
export function sortByAddedAt<T extends { addedAt?: number }>(lines: readonly T[]): T[] {
  return [...lines].sort((a, b) => (b.addedAt ?? 0) - (a.addedAt ?? 0));
}

/** Misma línea del carrito: mismo producto y mismas opciones. */
function sameLine(
  item: Pick<CartItem, 'productId' | 'selectedMaterial' | 'selectedSize' | 'selectedLength'>,
  productId: string,
  material?: string,
  size?: string,
  length?: number
): boolean {
  return (
    item.productId === productId &&
    (item.selectedMaterial || '') === (material || '') &&
    (item.selectedSize || '') === (size || '') &&
    (item.selectedLength || 0) === (length || 0)
  );
}

let lastAddedAt = 0;
/** Marca estrictamente creciente: dos adiciones en el mismo milisegundo no empatan. */
function nextAddedAt(): number {
  lastAddedAt = Math.max(Date.now(), lastAddedAt + 1);
  return lastAddedAt;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

export function AppProvider({ children }: { children: ReactNode }) {

const { session, email, profile, address, signOut, updateProfile } = useAuth();

const currentUser = useMemo<User | null>(() => {
  if (!session) return null;
  return {
    id: session.user.id,
    name: profile?.name ?? '',
    email: email ?? '',
    phone: profile?.phone ?? '',
    address: formatAddress(address ?? null),
  };
}, [session, email, profile, address]);

const [cart, setCart] = useState<CartItem[]>([]);
const [cartStatus, setCartStatus] = useState<CartStatus>('syncing');
// Líneas pendientes de reconstruir si la lectura de la BD falla (no se pierden).
const pendingLines = useRef<StoredCartLine[]>([]);
const [isCartOpen, setIsCartOpen] = useState(false);
// Datos públicos de la tienda (bienvenida y pie). Ya no hay edición desde el panel.
const storeInfo: StoreInfo = mockStoreInfo;

/**
 * Reconstruye el carrito con los productos VIGENTES de la BD (precio, opciones y estado).
 * Las líneas de productos que ya no existen o están inactivos se retiran (R-6).
 */
const syncLines = useCallback(async (lines: StoredCartLine[]) => {
  if (lines.length === 0) {
    setCart([]);
    setCartStatus('ready');
    return;
  }
  setCartStatus('syncing');
  pendingLines.current = lines;
  const ids = [...new Set(lines.map((l) => l.productId))];
  const { data, error } = await supabase.from('products').select('*').in('id', ids);
  if (error || !data) {
    setCartStatus('error');
    return;
  }
  const live = new Map((data as ProductRow[]).map(normalizeProduct).filter((p) => p.active).map((p) => [p.id, p]));
  const rebuilt: CartItem[] = [];
  for (const line of lines) {
    const product = live.get(line.productId);
    if (product) rebuilt.push({ ...line, product });
  }
  if (rebuilt.length < lines.length) toast.info('Algunos productos del carrito ya no están disponibles y se retiraron.');
  setCart(rebuilt);
  setCartStatus('ready');
}, []);

// Carga inicial: solo identificadores y opciones; los precios se leen de la BD.
// (el usuario ya no se guarda aquí: la sesión la gestiona Supabase Auth)
useEffect(() => {
  void syncLines(readStoredLines());
}, [syncLines]);

const refreshCartProducts = useCallback(
  () => syncLines(cartStatus === 'error' ? pendingLines.current : toStoredLines(cart)),
  [cart, cartStatus, syncLines]
);

// Se guarda sin precios (formato v3: con la fecha de última adición).
useEffect(() => {
  if (cartStatus !== 'ready') return;
  localStorage.setItem(CART_KEY, JSON.stringify({ v: 3, lines: toStoredLines(cart) }));
}, [cart, cartStatus]);

const logout = () => signOut();

const addToCart = (product: Product, material: string, size?: string, length?: number, options?: { keepPosition?: boolean }) => {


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

// Regla de orden: una adición (catálogo, ficha, recomendados, «Me gustan») lleva la línea
// arriba con la fecha actual; si ya existía, suma una unidad y también sube. El «+» del
// propio carrito (keepPosition) solo suma la unidad, para que la línea no salte bajo el dedo.
const addedAt = nextAddedAt();
setCart((prev) => {
  const existing = prev.find((item) => sameLine(item, product.id, material, size, length));
  if (existing) {
    const updated = { ...existing, quantity: existing.quantity + 1, ...(options?.keepPosition ? {} : { addedAt }) };
    return sortByAddedAt(prev.map((item) => (item === existing ? updated : item)));
  }
  return sortByAddedAt([
    {
      productId: product.id,
      product,
      quantity: 1,
      selectedMaterial: material,
      selectedSize: size,
      selectedLength: length,
      addedAt,
    },
    ...prev,
  ]);
});

toast.success("Producto añadido al carrito");


};

const removeFromCart = (
  productId: string,
  material?: string,
  size?: string,
  length?: number
) => {
  setCart((prev) => prev.filter((item) => !sameLine(item, productId, material, size, length)));
};

const updateCartQuantity = (
  productId: string,
  quantity: number,
  material?: string,
  size?: string,
  length?: number
) => {
if (quantity <= 0) {
  removeFromCart(productId, material, size, length);
} else {
  setCart((prev) => prev.map((item) => (sameLine(item, productId, material, size, length) ? { ...item, quantity } : item)));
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
updateUser,
cartStatus,
refreshCartProducts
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

