import { z } from "zod";
import { DELIVERY_METHODS, ORDER_STATUSES } from "@/types";

const text = (max: number) => z.string().trim().max(max);
const requiredText = (max: number, message: string) => z.string().trim().min(1, message).max(max);
const objectIdString = z.string().regex(/^[0-9a-f]{24}$/i, "Invalid product reference");
const atLeastOneField = (value: object) => Object.keys(value).length > 0;
// Request bodies reject unknown fields instead of silently dropping them.
const object = z.strictObject;

export const sessionSchema = object({
  idToken: z.string().min(1, "Firebase ID token is required").max(4096),
});

// --- Products (price is in USD; the dashboard converts from BDT) ---
const price = z.number().min(0, "Price must be non-negative").max(100_000);

export const productCreateSchema = object({
  name: requiredText(120, "Name is required"),
  price,
  category: text(60).default(""),
  description: text(5000).default(""),
  image: text(500).default(""),
  weight: text(40).default(""),
  badge: text(40).default(""),
  rating: z.number().min(0).max(5).optional(),
});

export const productUpdateSchema = z
  .strictObject({
    name: requiredText(120, "Name cannot be empty"),
    price,
    category: text(60),
    description: text(5000),
    image: text(500),
    weight: text(40),
    badge: text(40),
    rating: z.number().min(0).max(5),
  })
  .partial()
  .refine(atLeastOneField, "No fields to update");

// --- Blogs ---
export const blogCreateSchema = object({
  title: requiredText(200, "Blog title is required"),
  content: requiredText(50_000, "Blog content is required"),
  category: text(60).default(""),
  image: text(500).default(""),
  excerpt: text(500).optional(),
  featured: z.boolean().optional(),
});

export const blogUpdateSchema = z
  .strictObject({
    title: requiredText(200, "Blog title cannot be empty"),
    content: requiredText(50_000, "Blog content cannot be empty"),
    category: text(60),
    image: text(500),
    excerpt: text(500),
    featured: z.boolean(),
  })
  .partial()
  .refine(atLeastOneField, "No fields to update");

// --- Orders ---
// Item prices and totals sent by the browser are ignored: the server prices
// every order from the database (see services/orders.ts).
export const orderCreateSchema = z
  .strictObject({
    items: z
      .array(
        object({
          productId: objectIdString,
          quantity: z.number().int().min(1, "Quantity must be at least 1").max(100),
        })
      )
      .min(1, "Your cart is empty")
      .max(50, "Too many items in one order"),
    customer: object({
      firstName: requiredText(60, "First name is required"),
      lastName: requiredText(60, "Last name is required"),
      email: z.email("A valid email address is required").max(254).toLowerCase(),
      phone: z.string().trim().min(5, "Phone is required").max(30),
    }),
    address: object({
      street: requiredText(200, "Street is required"),
      detailAddress: text(200).default(""),
      city: requiredText(100, "City is required"),
      state: text(100).default(""),
      zip: text(20).default(""),
      country: requiredText(100, "Country is required"),
    }),
    deliveryMethod: z.enum(DELIVERY_METHODS).default("standard"),
    // Cash on delivery only, until a real payment provider is integrated.
    payment: object({ method: z.literal("cod", "Only cash on delivery is available") }),
  })
  .refine((order) => order.deliveryMethod === "pickup" || order.address.zip.length > 0, {
    message: "A ZIP / postal code is required for delivery",
    path: ["address", "zip"],
  });

export type OrderInput = z.infer<typeof orderCreateSchema>;

export const orderStatusSchema = object({ status: z.enum(ORDER_STATUSES) });

// --- Reviews ---
export const reviewCreateSchema = object({
  productId: objectIdString,
  rating: z.coerce.number().int().min(1, "Rating must be between 1 and 5").max(5, "Rating must be between 1 and 5"),
  name: text(80).optional(),
  comment: text(2000).default(""),
});

export const reviewReplySchema = object({ text: requiredText(2000, "Reply text is required") });

// --- Contact messages ---
export const messageCreateSchema = object({
  name: requiredText(80, "Your name is required"),
  email: z.email("A valid email address is required").max(254).toLowerCase(),
  message: requiredText(2000, "Please write a message"),
});

export const messageReplySchema = object({ reply: requiredText(2000, "Reply text is required") });

// --- Store settings ---
const deliveryPrice = z.number().min(0, "Delivery prices must be non-negative").max(100_000);

export const settingsUpdateSchema = z
  .strictObject({
    storeName: requiredText(120, "Store name cannot be empty"),
    supportEmail: z.union([z.literal(""), z.email("Invalid support email").max(254)]),
    phone: text(40),
    address: text(500),
    deliveryPrices: object({ standard: deliveryPrice, express: deliveryPrice, pickup: deliveryPrice }),
  })
  .partial()
  .refine(atLeastOneField, "No settings to update");
