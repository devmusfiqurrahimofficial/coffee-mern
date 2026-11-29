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

## How it works

- **Auth**: Firebase signs the user in in the browser. The browser sends its Firebase ID token to `POST /api/auth/session`; the server verifies it against Google's public keys and sets an **httpOnly session cookie** (8 hours). API routes and the dashboard layout read that cookie on the server.
- **Admins** are the emails in `ADMIN_EMAILS` (server-only). Removing an email revokes access immediately.
- **Orders** are priced on the server from the product catalogue and the delivery prices in store settings; totals sent by the browser are ignored.
- **Images** uploaded in the dashboard are stored in MongoDB and served from `/api/images/...` with long-lived caching.
- **Caching**: the product list, store settings and page content are cached on the server and refreshed whenever an admin changes them.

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
└── middleware.ts   # Blocks cross-site write requests to the API (CSRF)
tests/              # Vitest unit tests
```

## Deployment

Deploy to Vercel (framework preset: Next.js) and set the variables from `.env.example`. MongoDB Atlas works out of the box.

Rate limits are kept in memory per server instance. For a strict global limit across many instances, back `src/lib/rateLimit.ts` with Redis (for example Upstash).
