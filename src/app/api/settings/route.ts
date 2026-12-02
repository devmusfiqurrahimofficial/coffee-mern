import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { readJson, route } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { requireAdmin } from "@/lib/session";
import { settingsUpdateSchema } from "@/lib/validations";
import { getStoreSettings, SETTINGS_CACHE_TAG, updateStoreSettings } from "@/services/settings";

export const GET = route(async () => NextResponse.json(await getStoreSettings()));

export const PUT = route(async (request) => {
  await requireAdmin(request);
  const update = await readJson(request, settingsUpdateSchema);

  const settings = await updateStoreSettings(await getDb(), update);
  revalidateTag(SETTINGS_CACHE_TAG);
  return NextResponse.json(settings);
});
