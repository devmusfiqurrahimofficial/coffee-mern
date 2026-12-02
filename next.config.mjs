const isDev = process.env.NODE_ENV !== "production";
const firebaseAuthDomain = process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN;

// Next.js injects small inline bootstrap scripts, so 'unsafe-inline' stays in
// script-src; a nonce-based policy would force every page to render dynamically.
// Firebase Auth needs apis.google.com (popup helper) and its auth domain (iframe).
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://apis.google.com${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data: https://fonts.gstatic.com",
  "media-src 'self'",
  "connect-src 'self' https://*.googleapis.com https://*.firebaseio.com wss://*.firebaseio.com https://*.firebaseapp.com",
  `frame-src https://*.firebaseapp.com${firebaseAuthDomain ? ` https://${firebaseAuthDomain}` : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  ...(isDev ? [] : ["upgrade-insecure-requests"]),
].join("; ");

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Lets a production build for testing (e.g. NEXT_DIST_DIR=.next-qa) run
  // next to `npm run dev` without both writing into .next.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  images: {
    formats: ["image/avif", "image/webp"],
    // Uploaded images never change (each upload gets a new id), so resized
    // copies can be cached for a long time.
    minimumCacheTTL: 60 * 60 * 24 * 30,
    deviceSizes: [384, 640, 828, 1080, 1280, 1600],
    imageSizes: [48, 96, 128, 256],
    localPatterns: [{ pathname: "/assets/**" }, { pathname: "/api/images/**" }],
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Content-Security-Policy", value: contentSecurityPolicy },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
          // Lets the Firebase sign-in popup report back to this window.
          { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
        ],
      },
      {
        // Files in public/assets can be replaced under the same name, so they
        // are cached for a day (not forever) and refreshed in the background.
        source: "/assets/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=604800" }],
      },
    ];
  },
  async rewrites() {
    // Image URLs saved by the old Express API keep working.
    return [{ source: "/images/:bucket(products|blog-covers|content)/:id", destination: "/api/images/:bucket/:id" }];
  },
};

// `ANALYZE=true npm run build` opens a size report of every JS bundle.
// The analyzer is a dev dependency, so it is only loaded when asked for.
const withAnalyzer =
  process.env.ANALYZE === "true"
    ? (await import("@next/bundle-analyzer")).default({ enabled: true })
    : (config) => config;

export default withAnalyzer(nextConfig);
