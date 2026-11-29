// Shapes of the documents the API returns. They mirror what the UI reads,
// so keep them in sync with src/views when a field is added or renamed.

export type UserRole = "admin" | "customer";

export interface SessionUser {
  userId: string;
  email: string;
  role: UserRole;
  /** Whether Firebase confirmed the email. Unverified users only see orders placed while signed in. */
  emailVerified?: boolean;
}

export interface Reply {
  name: string;
  text: string;
  createdAt: Date | string;
}

export interface Product {
  _id: string;
  name: string;
  /** Price in BDT. The database stores USD; responses convert it. */
  price: number;
  category: string;
  description: string;
  image: string;
  badge: string;
  weight: string;
  rating: number;
  reviewCount: number;
  createdAt?: Date | string;
}

export interface Review {
  _id: string;
  productId: string;
  name: string;
  rating: number;
  comment: string;
  replies?: Reply[];
  createdAt: Date | string;
}

export const ORDER_STATUSES = [
  "pending",
  "accepted",
  "rejected",
  "out_for_delivery",
  "delivered",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const DELIVERY_METHODS = ["standard", "express", "pickup"] as const;
export type DeliveryMethod = (typeof DELIVERY_METHODS)[number];
export type DeliveryPrices = Record<DeliveryMethod, number>;

interface OrderItem {
  productId: string;
  name: string;
  price: number;
  quantity: number;
}

export interface Order {
  orderNumber: string;
  /** Set when a signed-in customer placed the order; null for guest checkouts. */
  userId?: string | null;
  items: OrderItem[];
  totalQuantity: number;
  customer: { firstName: string; lastName: string; email: string; phone: string };
  address: {
    street: string;
    detailAddress: string;
    city: string;
    state: string;
    zip: string;
    country: string;
  };
  deliveryMethod: DeliveryMethod;
  payment: { method: "cod" } | { method: "card"; cardBrand: string | null; cardLast4: string };
  paymentStatus: "pending";
  subtotal: number;
  shipping: number;
  total: number;
  status: OrderStatus;
  userEmail: string;
  createdAt: Date;
  updatedAt?: Date;
}

export interface StoreSettings {
  storeName: string;
  supportEmail: string;
  phone: string;
  address: string;
  deliveryPrices: DeliveryPrices;
}
