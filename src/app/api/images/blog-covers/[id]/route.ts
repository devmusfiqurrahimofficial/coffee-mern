import { IMAGE_BUCKETS, serveStoredImage } from "@/lib/images";
import { route } from "@/lib/http";

export const GET = route<{ id: string }>(async (_request, { params }) =>
  serveStoredImage((await params).id, IMAGE_BUCKETS.blogCovers)
);
