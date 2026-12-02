import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { ApiError, readJson, route, toObjectId } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { requireAdmin } from "@/lib/session";
import { blogUpdateSchema } from "@/lib/validations";
import { BLOGS_CACHE_TAG, toBlogResponse, type BlogDoc } from "@/services/blogs";

type Params = { id: string };

export const GET = route<Params>(async (_request, { params }) => {
  const id = toObjectId((await params).id, "blog id");
  const blog = await (await getDb()).collection<BlogDoc>("blogs").findOne({ _id: id });
  if (!blog) throw new ApiError(404, "Blog not found");
  return NextResponse.json(toBlogResponse(blog));
});

export const PATCH = route<Params>(async (request, { params }) => {
  await requireAdmin(request);
  const id = toObjectId((await params).id, "blog id");
  const update = await readJson(request, blogUpdateSchema);

  const updated = await (await getDb())
    .collection<BlogDoc>("blogs")
    .findOneAndUpdate({ _id: id }, { $set: { ...update, updatedAt: new Date() } }, { returnDocument: "after" });
  if (!updated) throw new ApiError(404, "Blog not found");
  revalidateTag(BLOGS_CACHE_TAG);

  return NextResponse.json(toBlogResponse(updated));
});

export const DELETE = route<Params>(async (request, { params }) => {
  await requireAdmin(request);
  const id = toObjectId((await params).id, "blog id");

  const { deletedCount } = await (await getDb()).collection("blogs").deleteOne({ _id: id });
  if (!deletedCount) throw new ApiError(404, "Blog not found");
  revalidateTag(BLOGS_CACHE_TAG);

  return NextResponse.json({ success: true });
});
