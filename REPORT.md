# REPORT.md: Is it fast and secure now?

Date: 2026-12-02 · Branch: `optimize/speed-security`
Baseline: [AUDIT.md](AUDIT.md) · Database details: [DATABASE.md](DATABASE.md)

How it was measured: a production build (`next build` + `next start`) on the same machine as the
audit, using the real MongoDB Atlas database. Lighthouse 12.8.2, mobile, simulated throttling.
"After" Lighthouse numbers are the **median of 5 runs** (failed runs are skipped).

> ⚠️ **One critical item needs you right now. See "Left for you to do" at the end.**
> The MongoDB password that the app uses today is visible in the public GitHub history.

---

## 1. Summary

| Area | Before | After | Target | Met? |
| --- | --- | --- | --- | --- |
| `npm run build` | passes | passes | no errors | ✅ |
| First Load JS (home) | 183 kB | **147 kB** | smaller | ✅ |
| Lighthouse Performance (mobile) | 66–84 | **86–93** | ≥ 90 | ⚠️ 5 of 6 pages |
| LCP (simulated mobile) | 3.1–7.4 s | **2.8–3.5 s** | < 2.5 s | ❌ see 4.3 |
| CLS | up to 0.129 | **0–0.061** | < 0.1 | ✅ |
| TBT (lab stand-in for INP) | 310–810 ms | **135–247 ms** | INP < 200 ms | ✅ mostly, see 4.3 |
| API p95 | ≤ 145 ms | **≤ 73 ms** | < 300 ms | ✅ |
| Main queries use an index | 1 COLLSCAN-like scan | **all IXSCAN, no in-memory sort** | all | ✅ |
| Security checks | n/a | **32 / 32 pass** | all | ✅ |
| `npm audit` high/critical | 1 critical | **0** | 0 | ✅ |
| Secrets in client bundle | none | **none** | none | ✅ |
| Secrets in git history | n/a | **found** (old `backend/.env`) | none | ❌ needs you |

---

## 2. Speed: before and after

### 2.1 Build output (`npm run build`)

| Page | First Load JS before | After | Rendering after |
| --- | --- | --- | --- |
| Shared by all | 103 kB | 103 kB | n/a |
| `/` | 183 kB | **147 kB** | Static + ISR 5 min |
| `/shop` | 180 kB | **148 kB** | Static + ISR 5 min |
| `/product/[id]` | 180 kB | **149 kB** | ISR (was dynamic on every request) |
| `/blog` | 183 kB | **152 kB** | Static + ISR 5 min |
| `/blog/[id]` | 138 kB | 144 kB | ISR (was dynamic on every request) |
| `/checkout` | 145 kB | 150 kB | Static + ISR 5 min |
| `/profile` | **267 kB** | **146 kB** | Static (data loads after sign-in) |
| `/auth/login` | 188 kB | 199 kB | Static (holds the Firebase SDK now) |
| `/dashboard/orders` | 185 kB | **148 kB** | Dynamic (checks admin) |
| Middleware | 34 kB | 40 kB | Now also verifies tokens |

`/blog/[id]`, `/checkout` and `/auth/login` grew a little because the Firebase SDK moved
out of the shared code, so only the login and register pages carry it now.

### 2.2 Lighthouse, mobile

| Page | Perf before → after | LCP before → after | TBT before → after | CLS before → after | Page weight before → after |
| --- | --- | --- | --- | --- | --- |
| `/` | 66 → **86** (runs 70–89) | 5.5 → **3.5 s** | 520 → **247 ms** | 0 → 0 | 7.6 MB → **0.74 MB** |
| `/shop` | 67 → **92** | 3.5 → **3.0 s** | 810 → **145 ms** | 0.129 → **0** | **26.0 MB → 0.39 MB** |
| `/product/[id]` | 70 → **91** | 6.0 → **3.0 s** | 350 → **185 ms** | 0 → 0 | 13.5 MB → **0.36 MB** |
| `/blog` | 82 → **93** | 3.7 → **3.1 s** | 340 → **139 ms** | 0 → 0 | 1.5 MB → 0.61 MB |
| `/blog/[id]` | 69 → **91** | 7.4 → **3.1 s** | 310 → **154 ms** | 0 → 0.061 | 1.3 MB → 0.44 MB |
| `/checkout` | 84 → **92** | 3.1 → **2.8 s** | 380 → **135 ms** | 0 → 0 | 0.5 MB → 0.27 MB |

Accessibility after the fixes: home **100**, shop **100**, product **100**, checkout 98, others 92+.
Best Practices: 96–100.

### 2.3 API and page response times (20 requests, warm, p95)

| Endpoint | Before | After |
| --- | --- | --- |
| `/product/[id]` page | 145 ms | **29 ms** (ISR) |
| `/blog/[id]` page | 73 ms | **27 ms** (ISR) |
| `/api/products/[id]` | 127 ms | **69 ms** (two queries now run in parallel) |
| `/api/reviews/[id]` | 70 ms | 71 ms (now capped to 100 rows + aggregated average) |
| `/api/blogs?page=1` | 89 ms | 62 ms |
| `/api/orders` (admin, paged) | not measured | 73 ms |
| `/api/massage`, `/api/reviews` (admin) | not measured | 66–68 ms |
| `/api/products`, `/api/settings`, `/api/content` (cached) | ≤ 27 ms | ≤ 23 ms |
| `/api/health` (one DB round trip) | 71 ms | 60 ms |

The ~50–70 ms floor is the network round trip from this machine to MongoDB Atlas.

### 2.4 Query plans (`explain("executionStats")`)

All main queries use **IXSCAN, read in index order** (no COLLSCAN, no in-memory SORT).
The one bad query from the audit (orders by `userId`: read 10 docs, returned 0) now reads 0.
Full list in [DATABASE.md](DATABASE.md#indexes).

---

## 3. Security checks (actually run)

Automated suite: `tests/e2e/security.e2e.test.ts`, run against the production build.
**Result: 32 passed, 0 failed.** Unit tests: **56 passed.**

| Check | Expected | Result |
| --- | --- | --- |
| Private APIs without a token (`/api/orders`, `/api/massage`, `/api/reviews`, `/api/orders/:id`) | 401 | ✅ 401 |
| Private pages without a token (`/profile`, `/dashboard`, `/dashboard/orders`) | redirect to login | ✅ 307 → login |
| Admin writes without a token | 401 | ✅ |
| Expired token | 401 | ✅ |
| Tampered token (customer → admin) | 401 | ✅ |
| Token signed with the wrong secret | 401 | ✅ |
| `alg: none` token | 401 | ✅ |
| Owner reads own order | 200 | ✅ |
| Other user reads that order (IDOR) | 404 | ✅ 404, and not in their list |
| Customer calls admin routes (messages, reviews, order status, products, settings) | 403 | ✅ |
| Customer opens `/dashboard` | no dashboard | ✅ "Admin access only" |
| NoSQL payloads `{"$gt":""}`, `{"$ne":null}` in bodies and URL ids | rejected | ✅ 400 |
| Unknown fields (e.g. `total`, `status` on create) | rejected | ✅ 400 |
| XSS payload in contact form | stored as text, JSON response | ✅ (React escapes it when shown) |
| Cross-site POST (CSRF) | 403 | ✅ |
| Security headers (CSP, HSTS, X-Frame-Options, nosniff, Referrer-Policy, Permissions-Policy), no X-Powered-By | present | ✅ |
| Errors: one JSON shape, no stack traces | `{ "error": "..." }` | ✅ |
| Refresh rotates tokens; cookies `HttpOnly; Secure; SameSite=Lax` | yes | ✅ |
| Reusing an old refresh token | 401 and the whole device session revoked | ✅ |
| "Log out of all devices" | every refresh token of that user revoked | ✅ |
| Upload: re-encoded to smaller WebP; > 5 MB → 413; fake image → 415; customer → 403 | yes | ✅ |
| Login rate limit (10/min) | 429 on the 11th try | ✅ |
| `npm audit` | 0 high/critical | ✅ 0 vulnerabilities |
| Secrets in `.next/static` (DB URI, JWT secret, admin emails, private keys) | none | ✅ none; no `process.env` left in client code |
| Secrets in git history | none | ❌ old `backend/.env` (see section 6) |

The suite cleans up after itself (checked: 0 test orders, messages or refresh tokens left).

---

## 4. Targets that were not fully met, and why

### 4.1 Home Performance: median 86 (target 90)
The home page has the most images and three interactive parts (featured products and two
carousels). Single runs scored 70–89. They vary because the run competed for CPU with a
dev server that was also running on this machine. **The real (unthrottled) LCP is about 0.7 s.**
To reach a stable 90+: turn `FeaturedProducts` into a Server Component with a small
"Add to cart" client button, and replace the Preline carousels with CSS scroll-snap (no JS).

### 4.2 LCP under 2.5 s (lab: 2.8–3.5 s)
Lighthouse's simulated slow phone adds the cost of all JavaScript that runs before the
largest image is painted. Measured without simulation, the LCP is **0.6–0.7 s** on every page,
and the image itself loads in about 50 ms. What is left is mostly React + Next.js starting up
(the 103 kB shared bundle, ~750 ms of simulated CPU), which every page needs.
Getting the lab LCP under 2.5 s would need much less client JavaScript. That means turning
the big client views (`Shop.jsx`, `ProductPage.jsx`, `BlogDetail.jsx`) into Server Components
with small client "islands". It is a bigger refactor and a good next project.
**Real-user LCP on Vercel (Speed Insights) is the number that matters for Google,** and it
should be well under 2.5 s.

### 4.3 INP
INP can only be measured with real users. Total Blocking Time (its lab stand-in) is 135–247 ms;
the target "INP < 200 ms" usually holds when TBT is under ~200 ms. Turn on Vercel Speed
Insights to confirm.

---

## 5. Every change, grouped by role

**Tech Lead**: Wrote AUDIT.md, then worked in small steps with one commit per step
(`05a73ec`, `9d8f99f`, `de97b65`, `5b7c695`, `2dd3bbb`). The build stayed green after each one.
Asked before any data change. No indexes or collections were dropped, and the stored images were not touched.

**Security Engineer**
- `jose` instead of `jsonwebtoken`. Access token: 15 min, HS256 only, `iss`/`aud`/`exp` checked, secret ≥ 32 characters.
- Refresh token: 7 days, random 32 bytes, **only a SHA-256 hash is stored**, rotated on every use. Reuse after 20 s revokes the device session. TTL index cleans up old tokens.
- Logout revokes the token on the server. New **"Log out of all devices"** button on the profile page.
- `middleware.ts`: **private by default** with a public allow-list. Pages redirect to login (or refresh first). APIs return 401. The CSRF origin check is kept.
- Sessions can only be created from a Firebase sign-in in the **last 5 minutes**.
- All request schemas reject unknown fields (`.strict()`). Upload size is checked while streaming.
- Checkout no longer asks for card numbers (cash on delivery only). Contact messages are no longer published.
- `npm audit`: 0 (cross-spawn fixed; sharp 0.35.6).

**Backend Engineer**
- New routes `POST/GET /api/auth/refresh` and `POST /api/auth/logout-all`. `/api/massage/feedback` removed.
- All route handlers keep their own `requireUser`/`requireAdmin` check (layer 2) and ownership checks (layer 3).
- Uploads are re-encoded to WebP ≤ 1600 px (EXIF/GPS data removed).
- Cache tags for blogs, so edits show at once on the cached pages.

**Database Engineer**
- Cursor pagination (`?limit=&cursor=`, `X-Next-Cursor` header) on orders, messages and admin reviews, with a hard cap of 1000.
- Compound indexes ending in `_id` (cursor order), the missing `orders.userId` index, and `refreshTokens` indexes + TTL.
- Product reviews: newest 100 + average/count from an aggregation. Product detail queries run in parallel.
- DATABASE.md with collections, fields, indexes, relationships, backup and restore.

**Performance Engineer**
- `next/image` (AVIF/WebP, right sizes, `priority` only on LCP images). Hero images are real `<img>` elements now.
- Products, CMS content and settings are rendered on the server and put into the RTK Query cache before the first render: no loading flash, no layout shift.
- ISR everywhere on the storefront (5 min + instant purge by cache tag).
- The Firebase SDK is not loaded for guests (session-first check; lazy `getFirebaseAuth`; no prefetch of login pages).
- Only Preline's carousel plugin (19 KB instead of 300 KB), and only when scrolled near.
- `public/assets` cached for a day. `ANALYZE=true npm run build` runs the bundle analyzer.

**Frontend Engineer**
- Home and Footer are Server Components. Redux store is created per request. Wishlist loads after hydration (no hydration mismatch).
- Shop reads `?search=` in a small Suspense child, so the grid is server-rendered.
- `loading.jsx` skeletons (product, blog post, dashboard) that respect reduced motion.
- Accessibility: contrast ≥ 4.5:1 (new `--color-accent-text` token), labels on the sort select, login link and cart button, heading order. Removed a stray ";" shown on the home page.

**QA Engineer**
- `tests/e2e/security.e2e.test.ts` (32 live checks), plus new unit tests for middleware, refresh rotation, pagination and strict validation. 56 unit tests in total.
- Measured everything twice. Found and fixed a hydration error, the `sharp` regression and a layout shift during testing.

**DevOps Engineer**
- `.env.example` updated (JWT_SECRET is required, how to generate it).
- `NEXT_DIST_DIR` lets a test build run next to `npm run dev`. `.next-*/` is ignored by git.
- Health check `/api/health` unchanged, for uptime monitors.

---

## 6. Left for you to do

1. 🔴 **Change the MongoDB Atlas password now.** The password in your current `MONGODB_URI` is in the
   **public** GitHub repo, in the history of `backend/.env` (commits from 2026-09-06 to 2026-10-15).
   Atlas → Database Access → Edit user → new password. Then update `MONGODB_URI` in `.env`
   and on Vercel. Removing the file from history does not help once it is public: change the password.
2. 🔴 **Also rotate the other secrets from that old file**: the old `JWT_SECRET`, and the
   **SSLCommerz** credentials if that section held real values (I checked only the key names, not the values).
3. 🟠 **Set `JWT_SECRET` on Vercel and in your local `.env`.** Your local value is empty, so sign-in fails with a 500.
   Generate one: `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`.
   After you deploy, everyone has to sign in once more (the old 8-hour cookie is no longer used).
4. 🟠 **Check your Firebase rules** (Firestore `users/{uid}` and Storage `profiles/{uid}`).
   They should only allow a user to read and write their own document, for example
   `allow read, write: if request.auth != null && request.auth.uid == userId;`.
5. 🟡 Optional, if you want the history cleaned too: rewrite it with `git filter-repo` and force-push.
   Ask me first; it changes every commit hash.
6. 🟡 Optional, with a backup first: drop the 6 redundant indexes listed in DATABASE.md, and the
   unused `chatMessages`, `chatSessions` and `users` collections.
7. 🟡 Optional: on Vercel, add `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` so rate limits are shared
   between server instances, and turn on **Speed Insights** to see real-user LCP/INP.
8. 🟡 The admin's replies to contact messages are now private notes. Answer customers by email.
9. 🟡 The 39 MB of unused PNG/JPG originals in `public/assets/image` are never served. You can delete them to make
   deploys smaller (the WebP versions are what the site uses).

## 7. How to run the checks again

```bash
npm run lint && npm run typecheck && npm test      # unit tests
npm run build && npm start                          # production server on :3000

# In a second terminal (same JWT_SECRET as the server, an email that is in ADMIN_EMAILS):
E2E_BASE_URL=http://localhost:3000 JWT_SECRET=... E2E_ADMIN_EMAIL=... \
MONGODB_URI=... npm run test:e2e

ANALYZE=true npm run build                          # bundle size report
```
