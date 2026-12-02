import { IMAGE_BUCKETS, saveUploadedImage } from "@/lib/images";
import { route } from "@/lib/http";
import { enforceRateLimit } from "@/lib/rateLimit";
import { requireAdmin } from "@/lib/session";

export const POST = route(async (request) => {
  await requireAdmin(request);
  await enforceRateLimit(request, { key: "upload", limit: 30, windowMs: 60_000 });
  return saveUploadedImage(request, IMAGE_BUCKETS.blogCovers);
});
