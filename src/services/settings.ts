import type { Db } from "mongodb";
import { unstable_cache } from "next/cache";
import type { DeliveryPrices, StoreSettings } from "@/types";
import { getDb } from "@/lib/mongodb";

export const SETTINGS_CACHE_TAG = "settings";

const DEFAULT_DELIVERY_PRICES: DeliveryPrices = { standard: 60, express: 150, pickup: 0 };

// The store keeps a single settings document (whatever its _id is).
type SettingsDoc = Partial<StoreSettings> & { updatedAt?: Date };

function serializeSettings(doc: SettingsDoc | null): StoreSettings {
  return {
    storeName: doc?.storeName || "Coffee Mern",
    supportEmail: doc?.supportEmail || "support@coffeemern.com",
    phone: doc?.phone || "",
    address: doc?.address || "",
    deliveryPrices: { ...DEFAULT_DELIVERY_PRICES, ...doc?.deliveryPrices },
  };
}

export async function getDeliveryPrices(db: Db): Promise<DeliveryPrices> {
  const doc = await db.collection<SettingsDoc>("settings").findOne({}, { projection: { deliveryPrices: 1 } });
  return { ...DEFAULT_DELIVERY_PRICES, ...doc?.deliveryPrices };
}

export const getStoreSettings = unstable_cache(
  async () => {
    const db = await getDb();
    return serializeSettings(await db.collection<SettingsDoc>("settings").findOne({}));
  },
  ["store-settings"],
  { tags: [SETTINGS_CACHE_TAG], revalidate: 600 }
);

export async function updateStoreSettings(db: Db, update: Partial<StoreSettings>): Promise<StoreSettings> {
  const saved = await db
    .collection<SettingsDoc>("settings")
    .findOneAndUpdate({}, { $set: { ...update, updatedAt: new Date() } }, { upsert: true, returnDocument: "after" });
  return serializeSettings(saved);
}
