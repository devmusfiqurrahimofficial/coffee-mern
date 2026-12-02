"use client";

import Image from "next/image";
import { useState } from "react";

/** Local images (/assets, /api/images) go through the Next.js optimizer. */
const canOptimize = (src) => typeof src === "string" && src.startsWith("/") && !src.startsWith("//");

/**
 * next/image with the defaults this app needs:
 * - resized, AVIF/WebP, lazy by default (pass `priority` for the LCP image),
 * - keeps the caller's CSS classes, so it is a drop-in for <img>,
 * - browser previews (blob:, data:) and external URLs are shown as-is,
 * - `fallbackSrc` replaces an image that fails to load.
 *
 * `width`/`height` only set the aspect ratio and the srcset base; the
 * rendered size comes from CSS. Always pass `sizes` that match the layout.
 */
export default function AppImage({ src, alt = "", width = 800, height = 800, sizes = "100vw", fallbackSrc, fill, ...rest }) {
  const [failedSrc, setFailedSrc] = useState(null);
  const current = failedSrc === src && fallbackSrc ? fallbackSrc : src;
  if (!current) return null;

  const dimensions = fill ? { fill: true } : { width, height };
  return (
    <Image
      src={current}
      alt={alt}
      sizes={sizes}
      unoptimized={!canOptimize(current)}
      onError={fallbackSrc ? () => setFailedSrc(src) : undefined}
      {...dimensions}
      {...rest}
    />
  );
}
