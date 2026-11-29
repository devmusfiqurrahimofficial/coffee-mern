// Turns a stored image reference into a URL the browser can load.
// Stored values come in a few historical shapes:
//   "products/<id>", "blog-covers/<id>", "content/<id>"  -> uploaded to MongoDB
//   "<id>"                                               -> legacy product image
//   "https://old-api-host/images/products/<id>"          -> same image, old host
//   "/assets/..." or any other absolute URL              -> used as-is
const STORED_IMAGE = /^\/?(?:api\/)?images\/(products|blog-covers|content)\/(.+)$/;
const IMAGE_REF = /^(products|blog-covers|content)\/(.+)$/;

export function toImageUrl(image: unknown): string {
  if (!image) return "";
  if (typeof image === "object" && "src" in image && typeof image.src === "string") return image.src;
  if (typeof image !== "string") return "";

  if (/^https?:\/\//i.test(image)) {
    try {
      const match = STORED_IMAGE.exec(new URL(image).pathname);
      return match ? `/api/images/${match[1]}/${match[2]}` : image;
    } catch {
      return image;
    }
  }

  const stored = STORED_IMAGE.exec(image);
  if (stored && image.startsWith("/")) return `/api/images/${stored[1]}/${stored[2]}`;
  if (image.startsWith("/") || image.startsWith("data:") || image.startsWith("blob:")) return image;

  const ref = IMAGE_REF.exec(image);
  if (ref) return `/api/images/${ref[1]}/${ref[2]}`;
  return `/api/images/products/${image}`;
}
