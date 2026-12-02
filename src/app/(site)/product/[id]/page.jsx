import ProductPage from "../../../../views/ProductPage";
import { openGraphWithImage } from "../../../../lib/siteUrl";
import { loadProductForPage } from "../../../../services/pageData";

// ISR: each product page is rendered on its first visit, then served from
// the cache. It is rebuilt after 5 minutes, or immediately when an admin
// changes it (cache tags in services/pageData.ts).
export const revalidate = 300;
export const generateStaticParams = async () => [];

const FALLBACK_TITLE = "Product Details - Coffee Mern";

export async function generateMetadata({ params }) {
  const product = await loadProductForPage((await params).id);
  if (!product) return { title: FALLBACK_TITLE };

  return {
    title: `${product.name} - Coffee Mern`,
    description: product.description ? product.description.slice(0, 160) : undefined,
    openGraph: openGraphWithImage(product.image),
  };
}

export default async function ProductDetailPage({ params }) {
  // Rendered on the server so the product shows (and is indexable) before
  // the browser's own fetch completes.
  const initialProduct = await loadProductForPage((await params).id);
  return <ProductPage initialProduct={initialProduct} />;
}
