// Types for Joyas Meliá E-commerce

export interface Product {
  id: string;
  name: string;
  description: string;
  /** Precio guardado en soles (columna price). Hasta la migración G1 es la base de cálculo. */
  price: number;
  /** Precio base en USD (columna price_usd, 4 decimales). Solo existe tras la migración G1. */
  priceUsd?: number;
  image?: string;
  category: 'rings' | 'necklaces' | 'bracelets' | 'earrings' | 'watches' | 'for-him' | 'babys';
  materials: Array<{
  type: string;
  images: string[];
}>;
  sizes?: string[]; // For rings
  lengths?: number[]; // For necklaces (in cm)
  stock: number;
  active: boolean;
  /** SKU (product_code). Lo asigna la base de datos y no cambia. */
  sku?: string | null;
  /** created_at (fijado por la BD al crear; timestamp en UTC sin zona). */
  createdAt?: string | null;
  /** novelty_started_at (propuesta N1): inicio del periodo de novedad, fijado por la BD. */
  noveltyStartedAt?: string | null;
  /** Sin origen en la BD todavía (solo datos de ejemplo). */
  soldCount?: number;
  reviews?: Review[];
  targetGender: 'ella' | 'ellos' | 'babys' | 'unisex';
}

export interface Review {
  id: string;
  userId: string;
  userName: string;
  rating: number;
  comment: string;
  date: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  address: string;
  /**
   * Solo informativo en los datos de demostración (mockUsers).
   * Los permisos reales NO salen de aquí: se usan useAuth().isAdmin, verificado en el servidor.
   */
  isAdmin?: boolean;
}

export interface CartItem {
  productId: string;
  product: Product;
  quantity: number;
  selectedMaterial: string;
  selectedSize?: string;
  selectedLength?: number;
  /** Fecha (ms) de la última adición: el carrito se muestra del más reciente al más antiguo. */
  addedAt?: number;
}

export interface Order {
  id: string;
  userId: string;
  userName: string;
  userPhone: string;
  userAddress: string;
  items: CartItem[];
  total: number;
  status: 'pending' | 'processing' | 'shipped' | 'delivered' | 'cancelled';
  date: string;
}

export interface StoreInfo {
  welcomeTitle: string;
  welcomeText: string;
  materialsText: string;
  address: string;
  phone: string;
  whatsapp: string;
  schedule: string;
  socialMedia: {
    facebook?: string;
    instagram?: string;
    twitter?: string;
  };
}
