import { randomUUID } from "crypto";
import { ObjectId, type Db, type Filter } from "mongodb";
import type { DeliveryPrices, Order, OrderStatus, SessionUser } from "@/types";
import { ApiError } from "@/lib/http";
import type { OrderInput } from "@/lib/validations";
import { usdToBdt } from "@/utils/currency";
import type { ProductDoc } from "./products";
import { getDeliveryPrices } from "./settings";

/** Which status an order may move to next. Anything else is rejected. */
const NEXT_STATUSES: Record<OrderStatus, OrderStatus[]> = {
  pending: ["accepted", "rejected"],
  accepted: ["out_for_delivery"],
  out_for_delivery: ["delivered"],
  delivered: [],
  rejected: [],
};

export function canChangeStatus(from: OrderStatus, to: OrderStatus): boolean {
  return from === to || NEXT_STATUSES[from].includes(to);
}

/**
 * Which orders a customer may see. Guest orders belong to the email typed at
 * checkout, so matching by email is only safe once Firebase has verified the
 * customer owns that email. Until then, only orders they placed while signed
 * in (matched by account id) are visible.
 */
export function customerOrdersFilter(user: SessionUser): Filter<Order> {
  return user.emailVerified ? { userEmail: user.email } : { userId: user.userId };
}

export function canCustomerViewOrder(user: SessionUser, order: Pick<Order, "userEmail" | "userId">): boolean {
  if (order.userId && order.userId === user.userId) return true;
  return Boolean(user.emailVerified) && order.userEmail === user.email;
}

type CatalogEntry =Pick<ProductDoc, "name" | "price">;

/**
 * Builds the order document. Prices come from the catalogue (stored in USD,
 * charged in BDT) and delivery from store settings, never from the browser.
 */
export function priceOrder(
  input: OrderInput,
  catalog: Map<string, CatalogEntry>,
  deliveryPrices: DeliveryPrices,
  ownerEmail: string
): Omit<Order, "createdAt"> {
  const items = input.items.map(({ productId, quantity }) => {
    const product = catalog.get(productId);
    if (!product) throw new ApiError(400, "One of the products in your cart is no longer available.");
    return { productId, name: product.name, price: usdToBdt(product.price), quantity };
  });

  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const shipping = deliveryPrices[input.deliveryMethod];
  const payment =
    input.payment.method === "card"
      ? { method: "card" as const, cardBrand: input.payment.cardBrand ?? null, cardLast4: input.payment.cardLast4 }
      : { method: "cod" as const };

  return {
    orderNumber: `ORD-${Date.now().toString(36).toUpperCase()}-${randomUUID().slice(0, 4).toUpperCase()}`,
    items,
    totalQuantity: items.reduce((sum, item) => sum + item.quantity, 0),
    customer: input.customer,
    address: input.address,
    deliveryMethod: input.deliveryMethod,
    payment,
    paymentStatus: "pending",
    subtotal,
    shipping,
    total: subtotal + shipping,
    status: "pending",
    userEmail: ownerEmail,
  };
}

export async function createOrder(db: Db, input: OrderInput, user: SessionUser | null) {
  const ids = [...new Set(input.items.map((item) => item.productId))];
  const [products, deliveryPrices] = await Promise.all([
    db
      .collection<ProductDoc>("products")
      .find({ _id: { $in: ids.map((id) => new ObjectId(id)) } }, { projection: { name: 1, price: 1 } })
      .toArray(),
    getDeliveryPrices(db),
  ]);

  const catalog = new Map(products.map((product) => [String(product._id), product]));
  // A signed-in customer owns the order; guests own it through the email they typed.
  const order: Order = {
    ...priceOrder(input, catalog, deliveryPrices, user?.email ?? input.customer.email),
    userId: user?.userId ?? null,
    createdAt: new Date(),
  };

  const { insertedId } = await db.collection<Order>("orders").insertOne(order);
  return { ...order, _id: String(insertedId) };
}
