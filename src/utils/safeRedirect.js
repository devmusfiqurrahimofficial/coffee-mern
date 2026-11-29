/**
 * Only allows same-site paths as post-login redirects, so a crafted
 * `?redirect=https://evil.example` link can't send users off-site.
 */
export const safeRedirect = (value, fallback = "/") =>
  typeof value === "string" && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\")
    ? value
    : fallback;
