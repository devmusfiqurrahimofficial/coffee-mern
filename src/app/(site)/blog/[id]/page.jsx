import BlogDetail from "../../../../views/BlogDetail";
import { openGraphWithImage } from "../../../../lib/siteUrl";
import { loadBlogForPage } from "../../../../services/pageData";

const FALLBACK_TITLE = "Story Details - Coffee Mern";

export async function generateMetadata({ params }) {
  const blog = await loadBlogForPage((await params).id);
  if (!blog) return { title: FALLBACK_TITLE };

  return {
    title: `${blog.title} - Coffee Mern`,
    description: (blog.excerpt || blog.content || "").slice(0, 160) || undefined,
    openGraph: { ...openGraphWithImage(blog.image), type: "article" },
  };
}

export default async function BlogDetailPage({ params }) {
  // Rendered on the server so the story shows (and is indexable) before the
  // browser's own fetch completes.
  const initialBlog = await loadBlogForPage((await params).id);
  return <BlogDetail initialBlog={initialBlog} />;
}
