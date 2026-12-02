import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/http";
import { orderCreateSchema } from "@/lib/validations";
import { canChangeStatus, canCustomerViewOrder, customerOrdersFilter, priceOrder } from "@/services/orders";

const PRODUCT_ID = "64b7f0c2a1b2c3d4e5f60718";

// The exact shape CheckoutPage.jsx sends: ids and quantities only, no prices.
const checkoutPayload = {
  items: [{ productId: PRODUCT_ID, quantity: 2 }],
  customer: { firstName: "Ana", lastName: "Rahman", email: "Ana@Example.com", phone: "01700000000" },
  address: { street: "Road 1", detailAddress: "", city: "Dhaka", state: "", zip: "1219", country: "Bangladesh" },
  deliveryMethod: "express",
  payment: { method: "cod" },
};

describe("order validation", () => {
  it("accepts the checkout page payload", () => {
    const parsed = orderCreateSchema.parse(checkoutPayload);
    expect(parsed.customer.email).toBe("ana@example.com");
    expect(parsed.items[0]).toEqual({ productId: PRODUCT_ID, quantity: 2 });
  });

  it("needs a ZIP for delivery but not for pickup", () => {
    const noZip = { ...checkoutPayload, address: { ...checkoutPayload.address, zip: "" } };
    expect(orderCreateSchema.safeParse(noZip).success).toBe(false);
    expect(orderCreateSchema.safeParse({ ...noZip, deliveryMethod: "pickup" }).success).toBe(true);
  });

  it("rejects bad quantities and product ids", () => {
    const accepts = (item: object) => orderCreateSchema.safeParse({ ...checkoutPayload, items: [item] }).success;
    expect(accepts({ productId: PRODUCT_ID, quantity: 0 })).toBe(false);
    expect(accepts({ productId: PRODUCT_ID, quantity: 1.5 })).toBe(false);
    expect(accepts({ productId: "not-an-id", quantity: 1 })).toBe(false);
  });

  it("rejects unknown fields such as client prices and totals", () => {
    expect(orderCreateSchema.safeParse({ ...checkoutPayload, total: 1 }).success).toBe(false);
    expect(orderCreateSchema.safeParse({ ...checkoutPayload, items: [{ productId: PRODUCT_ID, quantity: 1, price: 0 }] }).success).toBe(false);
    expect(orderCreateSchema.safeParse({ ...checkoutPayload, status: "delivered" }).success).toBe(false);
  });

  it("only accepts cash on delivery", () => {
    const card = { ...checkoutPayload, payment: { method: "card", cardBrand: "visa", cardLast4: "4242" } };
    expect(orderCreateSchema.safeParse(card).success).toBe(false);
  });

  it("rejects NoSQL operator payloads", () => {
    const injected = { ...checkoutPayload, customer: { ...checkoutPayload.customer, email: { $gt: "" } } };
    expect(orderCreateSchema.safeParse(injected).success).toBe(false);
    expect(orderCreateSchema.safeParse({ ...checkoutPayload, items: [{ productId: { $ne: null }, quantity: 1 }] }).success).toBe(false);
  });
});

describe("priceOrder", () => {
  const input = orderCreateSchema.parse(checkoutPayload);
  const catalog = new Map([[PRODUCT_ID, { name: "Caffe Latte", price: 4 }]]); // stored in USD
  const delivery = { standard: 60, express: 150, pickup: 0 };

  it("charges catalogue prices and store delivery fees, ignoring client totals", () => {
    const order = priceOrder(input, catalog, delivery, "ana@example.com");
    expect(order.items).toEqual([{ productId: PRODUCT_ID, name: "Caffe Latte", price: 493, quantity: 2 }]);
    expect(order.subtotal).toBe(986);
    expect(order.shipping).toBe(150);
    expect(order.total).toBe(1136);
    expect(order.status).toBe("pending");
    expect(order.payment).toEqual({ method: "cod" });
  });

  it("refuses products that no longer exist", () => {
    expect(() => priceOrder(input, new Map(), delivery, "a@example.com")).toThrow(ApiError);
  });
});

describe("order status flow", () => {
  it("only allows the documented transitions", () => {
    expect(canChangeStatus("pending", "accepted")).toBe(true);
    expect(canChangeStatus("accepted", "out_for_delivery")).toBe(true);
    expect(canChangeStatus("out_for_delivery", "delivered")).toBe(true);
    expect(canChangeStatus("pending", "delivered")).toBe(false);
    expect(canChangeStatus("rejected", "accepted")).toBe(false);
  });
});

describe("customer order visibility", () => {
  const verified = { userId: "u1", email: "ana@example.com", role: "customer" as const, emailVerified: true };
  const unverified = { ...verified, emailVerified: false };

  it("matches guest orders by email only for verified emails", () => {
    expect(customerOrdersFilter(verified)).toEqual({ userEmail: "ana@example.com" });
    expect(customerOrdersFilter(unverified)).toEqual({ userId: "u1" });
  });

  it("hides another person's guest order from an unverified account using their email", () => {
    const guestOrder = { userEmail: "ana@example.com", userId: null };
    expect(canCustomerViewOrder(unverified, guestOrder)).toBe(false);
    expect(canCustomerViewOrder(verified, guestOrder)).toBe(true);
  });

  it("always shows orders placed from the same account", () => {
    expect(canCustomerViewOrder(unverified, { userEmail: "ana@example.com", userId: "u1" })).toBe(true);
    expect(canCustomerViewOrder(verified, { userEmail: "other@example.com", userId: "u2" })).toBe(false);
  });
});
