# AUDIT.md: Coffee Mern, Phase 1 audit

Date: 2026-12-02 · Branch: `optimize/speed-security` · Status: **baseline (before any change)**. Results after the fixes: [REPORT.md](REPORT.md)

All numbers below were measured on this machine against a production build
(`npm run build` + `next start`), using the real MongoDB database from `.env`.

---

## 1. Project map

| Item | Value |
| --- | --- |
| Framework | Next.js **15.5.x**, React 19 |
| Router | **App Router** (`src/app`), route groups `(site)` and `dashboard` |
| Language | Mixed: server code in TypeScript (`lib/`, `services/`, `app/api`), UI in JSX |
| Database | MongoDB Atlas through the **native `mongodb` driver** (no Mongoose, no Prisma) |
| Auth | **Firebase Authentication** in the browser → `POST /api/auth/session` verifies the Firebase ID token → server sets **one httpOnly JWT cookie `cm_session` (HS256, 8 hours, `jsonwebtoken`)**. Admins = emails in `ADMIN_EMAILS`. |
| Passwords | Handled by Firebase. **Our server never sees a password**, so there is nothing to hash with bcrypt. |
| Client state | Redux Toolkit + RTK Query (one `baseApi`) |
| Styling | Tailwind CSS v4 + daisyUI, system fonts (no web fonts loaded) |
| Other client services | Firestore (`users/{uid}` profile doc) and Firebase Storage (`profiles/{uid}` photo), used **directly from the browser** on `/profile` |
| Deploy target | Vercel (from README and `.env.example`) |
| Tests | Vitest, 5 files, 32 tests, all passing |

**Good news first:** a lot of security work is already done. Security headers, a CSRF origin
check, Zod validation on every write, rate limits, server-side order pricing, IDOR checks
on orders, a cached Mongo client and indexes already exist. This audit focuses on what is still missing.

---

## 2. Route inventory

Legend: **Public** = anyone may use it. **Private** = needs a signed-in user. **Admin** = needs an admin.
"Protected today" = what the server actually enforces right now.

### Pages

| Route | Should be | Protected today | Notes |
| --- | --- | --- | --- |
| `/` , `/shop`, `/about`, `/contact`, `/blog` | Public | n/a | Static shell, data loaded in the browser |
| `/product/[id]`, `/blog/[id]` | Public | n/a | Server-rendered on every request (no cache) |
| `/checkout` | Public (guest checkout) | n/a | |
| `/auth/login`, `/auth/register`, `/admin/login` | Public | n/a | |
| `/profile` | Private | ⚠️ **Browser only.** Server returns 200 with no session; the page hides itself in JS | Its data comes from protected APIs and Firestore, so the HTML itself leaks nothing |
| `/dashboard/**` (17 pages) | Admin | ✅ Server: `dashboard/layout.tsx` verifies the cookie → 307 to `/admin/login`; non-admins see "Admin access only" | No middleware layer |
| `/robots.txt`, `/sitemap.xml` | Public | n/a | |

### API route handlers (no server actions exist)

| Route | Method | Should be | Protected today |
| --- | --- | --- | --- |
| `/api/auth/session` | POST | Public (login) | ✅ rate limit 10/min, Zod |
| | GET / DELETE | Public | ✅ (DELETE only clears the cookie; the token is **not revoked**) |
| `/api/products`, `/api/products/[id]` | GET | Public | n/a |
| | POST / PATCH / DELETE | Admin | ✅ `requireAdmin` |
| `/api/products/image`, `/api/blogs/cover`, `/api/content/image` | POST | Admin | ✅ admin + rate limit + magic-byte check |
| `/api/blogs`, `/api/blogs/[id]`, `/api/blogs/featured` | GET | Public | n/a (`?all=true` full content only for admins) |
| | POST / PATCH / DELETE | Admin | ✅ |
| `/api/content` | GET | Public | n/a |
| `/api/content/[page]` | PUT | Admin | ✅ + strict section/field allow-list |
| `/api/settings` | GET | Public | n/a |
| | PUT | Admin | ✅ |
| `/api/orders` | GET | Private (own) / Admin (all) | ✅ 401 tested; customers filtered to own orders |
| | POST | Public (guest checkout) | ✅ rate limit 10/10 min, prices from DB |
| `/api/orders/[id]` | GET | Private (owner) / Admin | ✅ ownership check, 404 for "not yours" |
| | PATCH | Admin | ✅ + status state machine |
| `/api/reviews` | GET | Admin | ✅ 401 tested |
| | POST | Public | ✅ rate limit 5/10 min (anonymous reviews allowed) |
| `/api/reviews/[id]` | GET (product id) | Public | n/a, emails hidden |
| | DELETE | Admin | ✅ |
| `/api/reviews/[id]/reply` | POST | Admin | ✅ |
| `/api/massage` | GET | Admin | ✅ 401 tested |
| | POST | Public (contact form) | ✅ rate limit 5/10 min |
| `/api/massage/[id]` | PATCH / DELETE | Admin | ✅ |
| `/api/massage/feedback` | GET | Public | n/a (see M-3) |
| `/api/images/{products,blog-covers,content}/[id]` | GET | Public | n/a |
| `/api/health` | GET | Public | n/a |

`src/middleware.ts` today only does **CSRF** (blocks cross-site writes to `/api/*`, tested: 403). It does no auth checks.

---

## 3. Security findings

### Critical
| # | Finding | Where | Why it matters |
| --- | --- | --- | --- |
| C-1 | **`npm audit`: 1 critical**, `cross-spawn` 7.0.6 (command injection on Windows) | dev dependency via `eslint` | Dev-tool only, not shipped to users, but the target is 0 critical. Fix: `npm audit fix`. |
| C-2 | **Local `.env` has an empty `JWT_SECRET`** | `.env` (not in git ✅) | Sign-in throws a 500 locally. If production is the same, nobody can sign in. Check the Vercel env. |

### High
| # | Finding | Where | Why it matters |
| --- | --- | --- | --- |
| H-1 | **One long-lived session token (8 h) that cannot be revoked.** Logout only deletes the cookie in that browser; a stolen cookie keeps working for up to 8 h. No "log out of all devices". | `lib/session.ts`, `api/auth/session` | This is the main Phase 2 job: 15-min access token + 7-day refresh token, hashed in DB, rotated, revocable. |
| H-2 | **Checkout collects the full card number, expiry and CVC** in the browser, but there is no payment processor. Only brand + last 4 digits are sent, and the order is saved as "card" with `paymentStatus: pending`. | `views/CheckoutPage.jsx` | Customers think they paid when nothing was charged. Asking for card data without a PCI-compliant processor is a compliance and trust risk. **Product decision needed.** |
| H-3 | **Firestore and Storage are used straight from the browser** (`users/{uid}`, `profiles/{uid}`). Their security rules are **not in this repo**, so they cannot be reviewed. | `views/Profile.jsx` | If the rules are open (`allow read, write: if true`), anyone can read or overwrite every profile. Must be checked in the Firebase console. |

### Medium
| # | Finding | Where |
| --- | --- | --- |
| M-1 | No middleware auth layer. Private pages (`/profile`) are guarded only in the browser. Plan: private-by-default `middleware.ts` with a public allow-list. | `middleware.ts` |
| M-2 | `jsonwebtoken` does not run in the Edge runtime, so middleware cannot verify tokens today. Plan: move to `jose`, with `iss`/`aud` set and checked. Today `iss`/`aud` are **not** set on session tokens. | `lib/session.ts`, `lib/firebaseToken.ts` |
| M-3 | **Private contact messages become public.** `/api/massage/feedback` publishes the name and message of every answered contact-form message on the Contact page. The sender never agreed to this. | `api/massage/feedback` |
| M-4 | CSP allows `'unsafe-inline'` scripts (a documented trade-off so pages can stay static). This weakens XSS protection. | `next.config.mjs` |
| M-5 | A Firebase ID token (valid 1 h) can be swapped for a new session at any time in that hour. Firebase recommends accepting only recent sign-ins (`auth_time` within ~5 min) when minting sessions. | `api/auth/session` |

### Low
| # | Finding | Where |
| --- | --- | --- |
| L-1 | Zod objects **strip** unknown fields instead of **rejecting** them (no `.strict()`). This is safe against injection, but the brief asks for rejection. | `lib/validations.ts` |
| L-2 | Image upload reads the whole body before checking size when there is no `Content-Length` header (chunked upload). Admin-only, so low risk. | `lib/images.ts` |
| L-3 | Rate limit trusts `x-forwarded-for`. That is fine on Vercel, but spoofable on a self-hosted server without a proxy. Counters are per instance unless Upstash is set. | `lib/rateLimit.ts` |
| L-4 | Anonymous product reviews are allowed (only rate-limited), so spam and fake reviews are possible. | `api/reviews` POST |
| L-5 | Wishlist and a newsletter flag are in `localStorage`. These are not tokens, so this is acceptable. ✅ No tokens are stored in the browser. | |

### Already good ✅ (verified)
- All 6 security headers present, `X-Powered-By` removed (`curl -I`).
- Cross-site POST → **403**; private APIs without a cookie → **401**; `/dashboard` → **307** to login.
- Cookie: httpOnly, Secure (prod), SameSite=Lax. JWT algorithm pinned to HS256 (no `alg:none`).
- No `$` operator injection path: every filter value comes from a Zod-typed string, `toObjectId` or a fixed list.
- No `dangerouslySetInnerHTML` with user data (the only one is a dev-only static script).
- `.env` never committed (checked git history). Only `NEXT_PUBLIC_FIREBASE_*` reach the browser (public by design).
- Errors use one JSON shape `{ error }`; stack traces are logged, never returned.

---

## 4. Database findings

Collections (live counts): products 17 · orders 10 · blogs 13 · user 4 · reviews 1 · messages 2 · settings 1 ·
**productImages 19 docs = 43 MB** · blogCovers 3 = 1.2 MB · plus unused: `chatMessages` 43, `chatSessions` 10, `users` 0.

`explain("executionStats")` on every main query:

| Query | Plan | Verdict |
| --- | --- | --- |
| products by `createdAt` | IXSCAN | ✅ |
| reviews by `productId` | IXSCAN | ✅ |
| orders by `userEmail` / `status` / `customer.email` | IXSCAN | ✅ |
| **orders by `userId`** (unverified customers) | IXSCAN on `createdAt`, **examined 10, returned 0** | ❌ needs `{ userId: 1, createdAt: -1 }` |
| blogs page / featured | IXSCAN | ✅ |
| user by `uid` | EXPRESS_IXSCAN | ✅ |

| # | Finding | Severity |
| --- | --- | --- |
| D-1 | Missing index `orders { userId: 1, createdAt: -1 }` (see above). | Medium |
| D-2 | **No pagination** on `GET /api/orders`, `GET /api/massage`, `GET /api/reviews` (admin) and `/api/blogs?all=true` (admin). Fine at 10 docs, but slow at 10,000. | Medium |
| D-3 | **Images stored as binary in MongoDB, up to 10 MB each.** That is 43 MB of the database. Atlas M0 has a 512 MB limit, and every image view runs a DB read through a server function. | High (speed + cost) |
| D-4 | No TTL indexes, because there is nothing expiring yet. Refresh tokens (Phase 2) will need one. | n/a, Phase 2 |
| D-5 | `getProductById` runs `findOne` and then the rating aggregate **one after the other**. They could run together. | Low |
| D-6 | Unbounded arrays: `messages.replies`, `reviews.replies` (admin-only `$push`). | Low |
| D-7 | Leftover collections `chatMessages`, `chatSessions`, `users` are not used by any code. | Low, **will not touch without your OK** |
| D-8 | No schema validation in MongoDB itself (the native driver has no models). Zod at the API edge is the only guard. | Low |
| ✅ | One cached `MongoClient` on `globalThis`, `maxPoolSize: 10`, retries after a failed connect. No connection leaks found. No N+1 queries (ratings use one `$group`, order pricing uses `$in`). | |

---

## 5. Speed baseline

### Build (`npm run build`): passes, 0 type errors, 0 lint errors (38 `<img>` warnings)

| Page | Page JS | First Load JS |
| --- | --- | --- |
| Shared by all | n/a | **103 kB** |
| `/` | 7.6 kB | 183 kB |
| `/shop` | 7.4 kB | 180 kB |
| `/product/[id]` | 7.8 kB | 180 kB |
| `/blog` | 7.3 kB | 183 kB |
| `/auth/login` | 3.1 kB | 188 kB |
| **`/profile`** | **94.3 kB** | **267 kB** (Firestore + Storage SDK) |
| `/dashboard/orders` | 0.1 kB | 185 kB |
| Middleware | n/a | 34.2 kB |

### Lighthouse (mobile, simulated throttling, localhost production build)

| Page | Perf | A11y | BP | SEO | LCP | TBT | CLS | Page weight |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `/` | **66** | 92 | 96 | 92 | **5.5 s** | 520 ms | 0 | 7.6 MB |
| `/shop` | **67** | 82 | 96 | 100 | 3.5 s | **810 ms** | **0.129** | **26.0 MB** |
| `/product/[id]` | **70** | 92 | 96 | 83 | **6.0 s** | 350 ms | 0 | 13.5 MB |
| `/blog` | 82 | 92 | 96 | 100 | 3.7 s | 340 ms | 0 | 1.5 MB |
| `/blog/[id]` | **69** | 92 | 96 | 100 | **7.4 s** | 310 ms | 0 | 1.3 MB |
| `/checkout` | 84 | 94 | 96 | 66* | 3.1 s | 380 ms | 0 | 0.5 MB |

\* SEO 66 on checkout is mostly expected (it should not be indexed).

### API response times (20 requests each, warm, localhost → Atlas)

| Endpoint | p50 | p95 |
| --- | --- | --- |
| `/api/products/[id]` (slowest) | 100 ms | 127 ms |
| `/product/[id]` page | 98 ms | 145 ms |
| `/api/blogs?page=1` | 60 ms | 89 ms |
| `/api/reviews/[id]`, `/api/blogs/featured`, `/api/health` | ~48 ms | ~70 ms |
| `/api/products`, `/api/settings`, `/api/content` (cached) | 4 ms | 25 ms |

✅ Every endpoint already meets the **p95 < 300 ms** target.

### Speed problems, biggest first
| # | Problem | Evidence |
| --- | --- | --- |
| P-1 | **Huge images.** Uploaded product photos are served at full size (10.1 MB, 4.2 MB, 3.9 MB…). `public/` holds 39 MB (`coffee-cup.jpg` 10 MB, `hero-3.png` 6.8 MB). **0 uses of `next/image`**, 38 raw `<img>` tags. | Shop page 26 MB. Lighthouse: "responsive images" could save 5.1 MB on home alone |
| P-2 | **LCP image is a CSS background** (`hero-1.webp` on home), so the browser finds it late and cannot prioritize it. | LCP element = hero `<section style="background-image">` |
| P-3 | **Data loads in the browser** for home, shop and blog (RTK Query after hydration), so the content appears late. Product and blog detail pages are dynamic with **no cache** (every view hits Atlas). | `○` static shells, `ƒ` detail pages |
| P-4 | **Firebase Auth SDK on every page.** `Nav` calls `useAuth()`, which loads `firebase/auth` plus a 93 KB auth iframe everywhere, even for guests. | Shop / product waterfall |
| P-5 | High TBT on `/shop` (810 ms): large client component hydrating, plus `preline`. | Lighthouse TBT |
| P-6 | CLS 0.129 on `/shop`: images without fixed size / skeleton mismatch. | Lighthouse CLS |
| P-7 | No `loading.tsx` / Suspense skeletons for route segments (only two text fallbacks). | `src/app` |

---

## 6. Prioritized fix plan

Each step is small, keeps `npm run build` green, and is committed on its own.

### Phase 2: Security (JWT)
1. **Deps:** `npm audit fix` (cross-spawn). Re-check that build and tests still pass.
2. **Token library:** replace `jsonwebtoken` with `jose` in `lib/session.ts` and `lib/firebaseToken.ts` (Firebase JWKS). Add `iss`, `aud` and the `alg` check. Require a secret of ≥ 32 bytes.
3. **Access + refresh tokens:**
   - Access token: 15 min, cookie `cm_at`, httpOnly, Secure, SameSite=Lax.
   - Refresh token: 7 days, random 32 bytes, cookie `cm_rt` scoped to `path=/api/auth`. Only its **SHA-256 hash** is stored in a new `refreshTokens` collection (`userId`, `family`, `expiresAt` + **TTL index**).
   - **Rotation:** each refresh issues a new pair and marks the old one used. Reusing an old token revokes the whole family (theft detection).
   - `POST /api/auth/refresh`, `POST /api/auth/logout` (revokes this device), `POST /api/auth/logout-all` (revokes every device).
   - Client: `baseApi` calls refresh once on a 401, then retries the request.
   - Minting a session requires a fresh Firebase sign-in (`auth_time` ≤ 5 min) (M-5).
   - bcrypt/argon2: **not applicable**. Firebase holds the passwords; we never receive them.
4. **`middleware.ts`, private by default:** a public allow-list (shop pages, public GET APIs, login, images). Everything else needs a valid access token: pages → redirect to login, APIs → 401. The existing CSRF check stays.
5. **Layer 2/3:** keep `requireUser` / `requireAdmin` in every handler (already there). Add tests for IDOR on orders.
6. **Zod `.strict()`** on all request schemas (reject unknown fields), plus a streaming size cap on uploads (L-1, L-2).
7. CSP: keep `'unsafe-inline'` (a nonce would make every page dynamic and slower). Document the trade-off.

### Phase 3: Database
8. Add index `orders { userId: 1, createdAt: -1 }` and the TTL index for `refreshTokens` (adding indexes is safe).
9. Paginate admin lists (orders, messages, reviews, blogs `all`) with a cursor on `createdAt,_id`, keeping the response shape the dashboard reads.
10. Run `getProductById` queries in parallel. Write `DATABASE.md` (collections, fields, indexes, backup/restore with `mongodump`/`mongorestore`).

### Phase 4: Speed
11. **`next/image` everywhere** (38 tags). Allow `/api/images/**` as a local image source, so the 10 MB uploads are resized to WebP/AVIF on the fly. **No database change needed.**
12. Hero: move from a CSS background to `<Image priority fill>`. Recompress the oversized files in `public/` (originals kept in git history).
13. Compress new uploads on the server (resize to max 1600 px, WebP) so the DB stops growing.
14. Home/shop/blog: fetch the first data on the server and pass it in (like product/blog pages already do). Use ISR (`revalidate` + existing cache tags) for product and blog detail pages.
15. Show the Nav user state from the server session, and load the Firebase SDK only on login/register/profile pages.
16. `loading.tsx` skeletons, fix shop CLS, run `@next/bundle-analyzer`, lazy-load heavy client parts (`preline`, PDF, modals).

### Phase 5/6: Verify
17. Re-run build, Lighthouse and API timings. Run a curl/Vitest security suite (no token, expired, tampered, wrong secret, other user's order → 404, user → admin route 403, `{"$gt":""}`, XSS payload, login rate limit, headers, cookie flags, `npm audit`, secret scan of `.next/static`). Write `REPORT.md`, then loop until it passes.

### Realistic targets
- Perf ≥ 90 on blog/checkout/product should be reachable. Home and shop depend on P-1 to P-4; with images fixed I expect **85–95**.
- Firebase Auth's own script and iframe cost ~100 KB on pages that need sign-in; that cannot be removed while Firebase is the identity provider.

---

## 7. Decisions needed from you before Phase 2

1. **Auth model.** Keep Firebase for sign-in and build the 15-min/7-day jose token system on top of it (recommended), or replace Firebase with our own email + password (bcrypt) login? The second option is a much bigger change and needs a migration for existing users.
2. **Card payment (H-2).** Remove the card option (cash on delivery only) until a real processor such as Stripe or SSLCommerz is added (recommended), or keep it as is?
3. **Public feedback (M-3).** Stop showing answered contact messages publicly (recommended), or add a "may we publish this?" checkbox to the contact form?
4. **Existing stored images (D-3).** Leave them as they are and let `next/image` resize them on the fly (recommended, no data change), or also run a one-time re-compression of the 19 stored images (changes data, a backup would be taken first)?
5. **Unused collections (D-7)** `chatMessages`, `chatSessions`, `users`: leave them (default), or drop them after a backup?
6. **Firestore/Storage rules (H-3):** please paste your current rules from the Firebase console so they can be reviewed.
