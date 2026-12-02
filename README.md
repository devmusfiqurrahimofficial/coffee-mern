# Coffee Mern

A coffee shop storefront with an admin dashboard, built with **Next.js 15 (App Router)**, React 19, Tailwind CSS v4 + daisyUI, Redux Toolkit Query, MongoDB and Firebase Authentication.

## Features

- **Storefront**: home, shop with search/filter/pagination, product pages with reviews, blog, cart drawer, wishlist, checkout (cash on delivery or card details), customer profile with order history, contact form.
- **Admin dashboard** (`/dashboard`): sales overview, products, orders (pending → accepted → out for delivery → delivered / rejected) with PDF chalan, customers, reviews with replies, contact messages, blog posts, editable page content (CMS) and store settings.

## Getting started

```bash
npm install
cp .env.example .env.local   # then fill in the values
npm run dev                  # http://localhost:3000
```

| Script | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` / `npm start` | Production build / server |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript check |
| `npm test` | Vitest unit tests |
| `npm run test:e2e` | Security checks against a running server (see REPORT.md) |

## How it works

- **Auth**: Firebase signs the user in in the browser. The browser sends its Firebase ID token (from a sign-in in the last 5 minutes) to `POST /api/auth/session`. The server verifies it against Google's public keys and sets two httpOnly cookies: a **15-minute access token** (JWT, `jose`) and a **7-day refresh token** (stored only as a hash in MongoDB, rotated on every use). The browser refreshes automatically on a 401. Logout revokes the refresh token; the profile page can log out of all devices.
- **Route protection** in three layers: `middleware.ts` (private by default, explicit public list), a `requireUser`/`requireAdmin` check in every route handler, and ownership checks on the data (customers only see their own orders).
- **Admins** are the emails in `ADMIN_EMAILS` (server-only). Removing an email revokes access immediately.
- **Orders** are priced on the server from the product catalogue and the delivery prices in store settings; totals sent by the browser are ignored.
- **Images** uploaded in the dashboard are stored in MongoDB and served from `/api/images/...` with long-lived caching.
- **Caching**: the product list, store settings and page content are cached on the server and refreshed whenever an admin changes them. Storefront pages are static (ISR, 5 minutes) and are rebuilt at once when that data changes.
- **Images** use `next/image` (resized AVIF/WebP). New uploads are re-encoded to WebP, max 1600 px.
- More detail: [AUDIT.md](AUDIT.md) (starting point), [DATABASE.md](DATABASE.md), [REPORT.md](REPORT.md) (before/after numbers and security checks).

## Project structure

```
src/
├── app/            # Pages (App Router) and API route handlers (app/api)
├── components/     # Shared UI (header, footer, layouts, cart)
├── views/          # Page-level client components
├── services/       # Server business logic (orders, products, settings, content, blogs)
├── lib/            # Server infrastructure (MongoDB, session, validation, rate limit, images)
├── redux/          # Store, cart/wishlist slices, RTK Query endpoints (one shared base API)
├── hooks/          # useAuth, useSignOut, useSection (CMS content)
├── content/        # CMS page/field schema shared by the editor and the API
├── types/          # Shared TypeScript types
├── utils/          # Currency, image URLs, PDF chalan, redirect helper
└── middleware.ts   # Auth layer 1 (private by default) + CSRF check
tests/              # Vitest unit tests; tests/e2e = live security checks
```

## Deployment

Deploy to Vercel (framework preset: Next.js) and set the variables from `.env.example`. MongoDB Atlas works out of the box.

Rate limits are kept in memory per server instance. Set `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN` to share them across instances.
