import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { middleware } from "@/middleware";
import { detectImageType } from "@/lib/images";
import { validateSections } from "@/services/content";
import { toImageUrl } from "@/utils/imageUrl";
import { safeRedirect } from "@/utils/safeRedirect";

describe("CSRF guard", () => {
  const call = async (method: string, headers: Record<string, string>, path = "/api/orders") =>
    (await middleware(new NextRequest(`http://shop.test${path}`, { method, headers: { host: "shop.test", ...headers } })))
      .status;

  it("blocks cross-site writes", async () => {
    expect(await call("POST", { origin: "https://evil.test" })).toBe(403);
    expect(await call("DELETE", { "sec-fetch-site": "cross-site" })).toBe(403);
  });

  it("allows same-origin writes and cross-site reads of public data", async () => {
    expect(await call("POST", { origin: "http://shop.test", "sec-fetch-site": "same-origin" })).toBe(200);
    expect(await call("GET", { origin: "https://evil.test" }, "/api/products")).toBe(200);
  });
});

describe("image uploads", () => {
  it("detects real image formats from magic bytes", () => {
    const png = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
    expect(detectImageType(png)).toBe("image/png");
    expect(detectImageType(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
  });

  it("rejects SVG and HTML disguised as images", () => {
    expect(detectImageType(new TextEncoder().encode("<svg onload=alert(1)>"))).toBeNull();
    expect(detectImageType(new TextEncoder().encode("<html><script>"))).toBeNull();
  });
});

describe("CMS content validation", () => {
  it("keeps known text fields and trims them", () => {
    expect(validateSections("blog", { stories: { title: "  Fresh  " } })).toEqual({ stories: { title: "Fresh" } });
  });

  it("rejects unknown pages, sections, fields and non-text values", () => {
    expect(() => validateSections("admin", {})).toThrow("Unknown page");
    expect(() => validateSections("blog", { hacked: {} })).toThrow("Unknown section");
    expect(() => validateSections("blog", { stories: { $where: "1" } })).toThrow("Unknown field");
    expect(() => validateSections("blog", { stories: { title: { $gt: "" } } })).toThrow("must be text");
  });

  it("only accepts uploaded image references for image fields", () => {
    expect(() => validateSections("blog", { hero: { image: "javascript:alert(1)" } })).toThrow("invalid image");
    const ref = "content/123e4567-e89b-12d3-a456-426614174000";
    expect(validateSections("blog", { hero: { image: ref } }).hero.image).toBe(ref);
  });
});

describe("toImageUrl", () => {
  it("maps stored references and old API hosts to local image routes", () => {
    expect(toImageUrl("products/abc")).toBe("/api/images/products/abc");
    expect(toImageUrl("blog-covers/abc")).toBe("/api/images/blog-covers/abc");
    expect(toImageUrl("https://coffee-mern.onrender.com/images/content/abc")).toBe("/api/images/content/abc");
    expect(toImageUrl("/assets/image/logo.png")).toBe("/assets/image/logo.png");
    expect(toImageUrl("https://images.unsplash.com/photo.jpg")).toBe("https://images.unsplash.com/photo.jpg");
  });
});

describe("safeRedirect", () => {
  it("only allows same-site paths", () => {
    expect(safeRedirect("/dashboard/orders")).toBe("/dashboard/orders");
    expect(safeRedirect("https://evil.test")).toBe("/");
    expect(safeRedirect("//evil.test")).toBe("/");
    expect(safeRedirect(null, "/dashboard")).toBe("/dashboard");
  });
});
