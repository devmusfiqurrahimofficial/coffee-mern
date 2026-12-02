import { revalidateTag } from "next/cache";
import { NextResponse } from "next/server";
import { intParam, readJson, route } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { MAX_PAGE } from "@/lib/pagination";
import { getSessionUser, isAdmin, requireAdmin } from "@/lib/session";
import { blogCreateSchema } from "@/lib/validations";
import { BLOG_PREVIEW_PROJECTION, BLOGS_CACHE_TAG, toBlogResponse, type BlogDoc } from "@/services/blogs";

const PUBLIC_ALL_LIMIT = 200;

/**
 * Newest-first pages of posts. `?all=true` returns everything with full
 * content (dashboard); paged requests only need a preview of the content.
 */
export const GET = route(async (request) => {
  const { searchParams } = request.nextUrl;
  const all = searchParams.get("all") === "true";
  const page = intParam(searchParams.get("page"), 1, 100_000);
  const limit = intParam(searchParams.get("limit"), 6, 24);

  const blogs = (await getDb()).collection<BlogDoc>("blogs");
  // Only the dashboard needs every post in full. The public blog page uses
  // `all` too, but its cards show 2-3 lines, so it gets capped previews.
  const fullList = all && isAdmin(await getSessionUser(request));

  const [docs, total] = await Promise.all([
    fullList
      ? blogs.find().sort({ createdAt: -1 }).limit(MAX_PAGE).toArray()
      : all
      ? blogs.find({}, { projection: BLOG_PREVIEW_PROJECTION }).sort({ createdAt: -1 }).limit(PUBLIC_ALL_LIMIT).toArray()
      : blogs
          .find({}, { projection: BLOG_PREVIEW_PROJECTION })
          .sort({ createdAt: -1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .toArray(),
    blogs.countDocuments(),
  ]);

  return NextResponse.json({
    blogs: docs.map(toBlogResponse),
    pagination: {
      page: all ? 1 : page,
      limit: all ? total : limit,
      total,
      hasMore: all ? false : (page - 1) * limit + docs.length < total,
    },
  });
});

export const POST = route(async (request) => {
  const admin = await requireAdmin(request);
  const input = await readJson(request, blogCreateSchema);

  const blog = {
    title: input.title,
    content: input.content,
    excerpt: input.excerpt || input.content.slice(0, 160),
    category: input.category || "Community",
    image: input.image,
    featured: input.featured ?? false,
    author: admin.email.split("@")[0],
    authorEmail: admin.email,
    authorPhotoURL: "",
    createdAt: new Date(),
  };
  const db = await getDb();
  const { insertedId } = await db.collection("blogs").insertOne(blog);
  revalidateTag(BLOGS_CACHE_TAG);

  return NextResponse.json(toBlogResponse({ ...blog, _id: insertedId }), { status: 201 });
});
