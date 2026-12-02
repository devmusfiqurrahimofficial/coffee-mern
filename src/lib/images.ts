import { randomUUID } from "crypto";
import type { Binary } from "mongodb";
import { NextResponse } from "next/server";
import { ApiError } from "./http";
import { getDb } from "./mongodb";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

/** Where each kind of uploaded image lives, and the prefix of its stored reference. */
export const IMAGE_BUCKETS = {
  products: { collection: "productImages", prefix: "products" },
  blogCovers: { collection: "blogCovers", prefix: "blog-covers" },
  content: { collection: "contentImages", prefix: "content" },
} as const;
type Bucket = (typeof IMAGE_BUCKETS)[keyof typeof IMAGE_BUCKETS];

interface StoredImage {
  _id: string;
  data: Buffer | Binary;
  contentType: string;
  createdAt: Date;
}

/**
 * Detects the real image type from the file's first bytes, so a script or
 * SVG renamed to .png is rejected regardless of the Content-Type header.
 */
export function detectImageType(bytes: Uint8Array): string | null {
  const startsWith = (...signature: number[]) => signature.every((byte, i) => bytes[i] === byte);

  if (startsWith(0xff, 0xd8, 0xff)) return "image/jpeg";
  if (startsWith(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "image/png";
  if (startsWith(0x47, 0x49, 0x46, 0x38) && (bytes[4] === 0x37 || bytes[4] === 0x39) && bytes[5] === 0x61) {
    return "image/gif";
  }
  if (startsWith(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) {
    return "image/webp";
  }
  return null;
}

/**
 * Reads the body but stops as soon as it grows past `limit`, so a request
 * without a Content-Length header cannot fill the server's memory.
 */
async function readBodyWithLimit(request: Request, limit: number): Promise<Buffer> {
  if (!request.body) return Buffer.alloc(0);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new ApiError(413, "Images must be 5 MB or smaller.");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

const MAX_STORED_DIMENSION = 1600;

/**
 * Re-encodes uploads as WebP, at most 1600 px on the longest side. A 5 MB
 * phone photo becomes ~200 KB, and EXIF data (such as GPS location) is
 * removed. GIFs are kept as they are so animations survive. If re-encoding
 * fails, the original (already type-checked) bytes are stored.
 */
async function compressImage(data: Buffer, contentType: string): Promise<{ data: Buffer; contentType: string }> {
  if (contentType === "image/gif") return { data, contentType };
  try {
    const { default: sharp } = await import("sharp");
    const output = await sharp(data, { limitInputPixels: 50_000_000 })
      .rotate()
      .resize({ width: MAX_STORED_DIMENSION, height: MAX_STORED_DIMENSION, fit: "inside", withoutEnlargement: true })
      .webp({ quality: 80 })
      .toBuffer();
    return output.length < data.length ? { data: output, contentType: "image/webp" } : { data, contentType };
  } catch (error) {
    console.warn("Image compression skipped:", (error as Error).message);
    return { data, contentType };
  }
}

export async function saveUploadedImage(request: Request, bucket: Bucket): Promise<NextResponse> {
  const declaredSize = Number(request.headers.get("content-length"));
  if (declaredSize > MAX_IMAGE_BYTES) throw new ApiError(413, "Images must be 5 MB or smaller.");

  const data = await readBodyWithLimit(request, MAX_IMAGE_BYTES);
  if (data.length === 0) throw new ApiError(400, "An image file is required.");

  const detectedType = detectImageType(data);
  if (!detectedType) throw new ApiError(415, "Only JPEG, PNG, WebP and GIF images are allowed.");

  const stored = await compressImage(data, detectedType);
  const id = randomUUID();
  const db = await getDb();
  await db
    .collection<StoredImage>(bucket.collection)
    .insertOne({ _id: id, data: stored.data, contentType: stored.contentType, createdAt: new Date() });

  return NextResponse.json({ image: `${bucket.prefix}/${id}` }, { status: 201 });
}

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function serveStoredImage(id: string, bucket: Bucket): Promise<Response> {
  // Older images may use non-UUID ids, so only reject obviously bad input.
  if (!UUID_PATTERN.test(id) && !/^[\w.-]{1,128}$/.test(id)) {
    return new Response("Image not found", { status: 404 });
  }

  const db = await getDb();
  const image = await db.collection<StoredImage>(bucket.collection).findOne({ _id: id });
  if (!image) return new Response("Image not found", { status: 404 });

  const body = Buffer.isBuffer(image.data) ? image.data : Buffer.from(image.data.buffer);
  return new Response(new Uint8Array(body), {
    headers: {
      "Content-Type": image.contentType || "application/octet-stream",
      "Cache-Control": "public, max-age=31536000, immutable",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
