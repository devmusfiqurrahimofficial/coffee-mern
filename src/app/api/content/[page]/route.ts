import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { z } from "zod";
import { readJson, route } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { requireAdmin } from "@/lib/session";
import { CONTENT_CACHE_TAG, validateSections } from "@/services/content";

const bodySchema = z.strictObject({ sections: z.unknown() });

/** Replaces the saved sections of one CMS page. */
export const PUT = route<{ page: string }>(async (request, { params }) => {
  await requireAdmin(request);
  const { page } = await params;
  const { sections } = await readJson(request, bodySchema);
  const cleaned = validateSections(page, sections);

  const db = await getDb();
  await db
    .collection<{ _id: string }>("pageContent")
    .updateOne({ _id: page }, { $set: { sections: cleaned, updatedAt: new Date() } }, { upsert: true });
  revalidateTag(CONTENT_CACHE_TAG);

  return NextResponse.json({ page, sections: cleaned });
});
