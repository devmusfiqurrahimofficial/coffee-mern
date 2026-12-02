import type { ObjectId } from "mongodb";
import { toImageUrl } from "@/utils/imageUrl";

/** Cache tag for blog data used by server-rendered pages. */
export const BLOGS_CACHE_TAG = "blogs";

export interface BlogDoc {
  _id: ObjectId;
  title: string;
  content: string;
  excerpt?: string;
  category?: string;
  image?: string;
  author?: string;
  authorEmail?: string;
  featured?: boolean;
  createdAt: Date;
  updatedAt?: Date;
}

/** Fields for blog cards: everything except the private email, with a content preview. */
export const BLOG_PREVIEW_PROJECTION = {
  title: 1,
  excerpt: 1,
  category: 1,
  image: 1,
  author: 1,
  authorPhotoURL: 1,
  featured: 1,
  createdAt: 1,
  updatedAt: 1,
  content: { $substrCP: [{ $ifNull: ["$content", ""] }, 0, 400] },
};

export function toBlogResponse(blog: BlogDoc) {
  // authorEmail stays server-side; the UI only shows the author name.
  const { authorEmail: _authorEmail, ...rest } = blog;
  return { ...rest, _id: String(blog._id), image: toImageUrl(blog.image) };
}
