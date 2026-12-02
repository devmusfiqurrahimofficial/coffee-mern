import Home from "../../views/Home";
import { getAllContent } from "../../services/content";

export const metadata = {
  title: "Coffee Mern - Home",
};

export default async function HomePage() {
  // CMS text and images, from the server cache (refreshed when an admin
  // saves content). Without a database, the schema defaults are shown.
  const content = await getAllContent().catch(() => ({}));
  return <Home content={content} />;
}
