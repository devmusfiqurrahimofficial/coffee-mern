import { z } from "zod";
import { DELIVERY_METHODS, ORDER_STATUSES } from "@/types";

const text = (max: number) => z.string().trim().max(max);
const requiredText = (max: number, message: string) => z.string().trim().min(1, message).max(max);
const objectIdString = z.string().regex(/^[0-9a-f]{24}$/i, "Invalid product reference");
const atLeastOneField = (value: object) => Object.keys(value).length > 0;

export const sessionSchema = z.object({
  idToken: z.string().min(1, "Firebase ID token is required").max(4096),
});

// --- Products (price is in USD; the dashboard converts from BDT) ---
const price = z.number().min(0, "Price must be non-negative").max(100_000);

export const productCreateSchema = z.object({
  name: requiredText(120, "Name is required"),
  price,
  category: text(60).default(""),
  description: text(5000).default(""),
  image: text(500).default(""),
  weight: text(40).default(""),
  badge: text(40).default(""),
});

export const productUpdateSchema = z
  .object({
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
export const blogCreateSchema = z.object({
  title: requiredText(200, "Blog title is required"),
  content: requiredText(50_000, "Blog content is required"),
  category: text(60).default(""),
  image: text(500).default(""),
  excerpt: text(500).optional(),
  featured: z.boolean().optional(),
});

export const blogUpdateSchema = z
  .object({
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
  .object({
    items: z
      .array(
        z.object({
          productId: objectIdString,
          quantity: z.number().int().min(1, "Quantity must be at least 1").max(100),
        })
      )
      .min(1, "Your cart is empty")
      .max(50, "Too many items in one order"),
    customer: z.object({
      firstName: requiredText(60, "First name is required"),
      lastName: requiredText(60, "Last name is required"),
      email: z.email("A valid email address is required").max(254).toLowerCase(),
      phone: z.string().trim().min(5, "Phone is required").max(30),
    }),
    address: z.object({
      street: requiredText(200, "Street is required"),
      detailAddress: text(200).default(""),
      city: requiredText(100, "City is required"),
      state: text(100).default(""),
      zip: text(20).default(""),
      country: requiredText(100, "Country is required"),
    }),
    deliveryMethod: z.enum(DELIVERY_METHODS).default("standard"),
    payment: z.discriminatedUnion("method", [
      z.object({ method: z.literal("cod") }),
      z.object({
        method: z.literal("card"),
        cardBrand: text(30).nullish(),
        cardLast4: z.string().regex(/^\d{0,4}$/, "Invalid card digits").default(""),
      }),
    ]),
  })
  .refine((order) => order.deliveryMethod === "pickup" || order.address.zip.length > 0, {
    message: "A ZIP / postal code is required for delivery",
    path: ["address", "zip"],
  });

export type OrderInput = z.infer<typeof orderCreateSchema>;

export const orderStatusSchema = z.object({ status: z.enum(ORDER_STATUSES) });

// --- Reviews ---
export const reviewCreateSchema = z.object({
  productId: objectIdString,
  rating: z.coerce.number().int().min(1, "Rating must be between 1 and 5").max(5, "Rating must be between 1 and 5"),
  name: text(80).optional(),
  comment: text(2000).default(""),
});

export const reviewReplySchema = z.object({ text: requiredText(2000, "Reply text is required") });

// --- Contact messages ---
export const messageCreateSchema = z.object({
  name: requiredText(80, "Your name is required"),
  email: z.email("A valid email address is required").max(254).toLowerCase(),
  message: requiredText(2000, "Please write a message"),
});

export const messageReplySchema = z.object({ reply: requiredText(2000, "Reply text is required") });

// --- Store settings ---
const deliveryPrice = z.number().min(0, "Delivery prices must be non-negative").max(100_000);

export const settingsUpdateSchema = z
  .object({
    storeName: requiredText(120, "Store name cannot be empty"),
    supportEmail: z.union([z.literal(""), z.email("Invalid support email").max(254)]),
    phone: text(40),
    address: text(500),
    deliveryPrices: z.object({ standard: deliveryPrice, express: deliveryPrice, pickup: deliveryPrice }),
  })
  .partial()
  .refine(atLeastOneField, "No settings to update");
