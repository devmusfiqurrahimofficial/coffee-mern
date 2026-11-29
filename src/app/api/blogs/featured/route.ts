import { ObjectId, type Filter } from "mongodb";
import { NextResponse } from "next/server";
import { intParam, route } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { BLOG_PREVIEW_PROJECTION, toBlogResponse, type BlogDoc } from "@/services/blogs";

/** Posts marked `featured` first, then the newest ones. */
export const GET = route(async (request) => {
  const { searchParams } = request.nextUrl;
  const limit = intParam(searchParams.get("limit"), 3, 6);
  const excludeId = searchParams.get("excludeId");

  const filter: Filter<BlogDoc> = {};
  if (excludeId && ObjectId.isValid(excludeId)) filter._id = { $ne: new ObjectId(excludeId) };

  const blogs = await (await getDb())
    .collection<BlogDoc>("blogs")
    .find(filter, { projection: BLOG_PREVIEW_PROJECTION })
    .sort({ featured: -1, createdAt: -1 })
    .limit(limit)
    .toArray();

  return NextResponse.json(blogs.map(toBlogResponse));
});
