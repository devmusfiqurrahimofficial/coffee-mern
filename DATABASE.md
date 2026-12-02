# DATABASE.md

MongoDB Atlas, used through the official **`mongodb` driver** (no Mongoose).
Database name: `MONGODB_DB` (default `mydatabase`).

## How the app connects

- `src/lib/mongodb.ts` keeps **one `MongoClient` per server process**, stored on
  `globalThis` so hot reload in development does not open new pools.
- Pool: `maxPoolSize: 10`, `maxIdleTimeMS: 30s`, `serverSelectionTimeoutMS: 5s`.
  A failed connection is not cached, so the next request retries.
- `src/lib/dbIndexes.ts` creates every index below once per process.
  `createIndex` does nothing if the index already exists. **It never drops an index.**
- Code layout: `lib/` (connection, pagination) → `services/` (business logic) →
  thin route handlers in `app/api/`. Request bodies are validated with Zod
  (`lib/validations.ts`, unknown fields rejected) before anything reaches MongoDB.

## Collections

| Collection | What it holds | Main fields | Written by |
| --- | --- | --- | --- |
| `products` | Catalogue | `name`, `price` (USD), `category`, `description`, `image` (`products/<uuid>`), `weight`, `badge`, `rating`, `createdAt`, `updatedAt` | Admin |
| `reviews` | Product reviews | `productId` (string id of a product), `name`, `rating` 1–5, `comment`, `replies[]` (admin), `userEmail` (private), `createdAt` | Anyone (rate-limited) |
| `orders` | Orders | `orderNumber`, `items[] {productId,name,price,quantity}` (priced by the server), `customer`, `address`, `deliveryMethod`, `payment {method:"cod"}`, `subtotal`, `shipping`, `total`, `status`, `userEmail`, `userId` (null for guests), `createdAt`, `updatedAt` | Checkout, admin (status) |
| `user` | Accounts | `uid` (= email, unique), `email`, `firebaseUid`, `role`, `createdAt`, `lastLoginAt` | Sign-in |
| `refreshTokens` | Signed-in devices | `tokenHash` (SHA-256, never the token), `family` (one per device), `userId`, `email`, `role`, `emailVerified`, `createdAt`, `expiresAt`, `usedAt`, `revokedAt` | Sign-in, refresh, logout |
| `blogs` | Blog posts | `title`, `content`, `excerpt`, `category`, `image`, `featured`, `author`, `authorEmail` (private), `createdAt`, `updatedAt` | Admin |
| `messages` | Contact form | `name`, `email`, `message`, `status` (`unread`/`read`), `replies[]` (admin notes, not public), `createdAt` | Anyone (rate-limited) |
| `settings` | One document | `storeName`, `supportEmail`, `phone`, `address`, `deliveryPrices {standard,express,pickup}` | Admin |
| `pageContent` | CMS text | `_id` = page name, `sections` (only keys listed in `src/content/pageContentSchema.js`) | Admin |
| `productImages`, `blogCovers`, `contentImages` | Uploaded images | `_id` (uuid), `data` (binary ≤ 5 MB), `contentType`, `createdAt` | Admin |

**Not used by the code** (left alone on purpose): `chatMessages` (43 docs), `chatSessions` (10), `users` (0, different from `user`).

### Relationships
- `reviews.productId` → `products._id` (stored as a string).
- `orders.items[].productId` → `products._id` (name and price are copied in at order time, so old orders keep their price).
- `orders.userId` → `user._id`; `orders.userEmail` = the signed-in email, or the email typed at guest checkout.
- `refreshTokens.userId` → `user._id`.
- `products.image` / `blogs.image` = `"<bucket>/<uuid>"` → `productImages` / `blogCovers` / `contentImages._id`, served at `/api/images/<bucket>/<uuid>`.

### Bounded arrays
`reviews.replies` and `messages.replies` only grow when an admin replies. That is admin-controlled and small. No user-controlled array grows without a limit.

## Indexes

| Collection | Index | Used by |
| --- | --- | --- |
| products | `{ createdAt: -1 }` | Catalogue list |
| reviews | `{ productId: 1, createdAt: -1 }` | Reviews of one product |
| reviews | `{ createdAt: -1, _id: -1 }` | Admin list (cursor pages) |
| orders | `{ createdAt: -1, _id: -1 }` | Admin list |
| orders | `{ status: 1, createdAt: -1, _id: -1 }` | Admin list by status |
| orders | `{ userEmail: 1, createdAt: -1, _id: -1 }` | "My orders" (verified email) |
| orders | `{ userId: 1, createdAt: -1, _id: -1 }` | "My orders" (unverified email) |
| orders | `{ "customer.email": 1, createdAt: -1, _id: -1 }` | Admin search by customer |
| blogs | `{ createdAt: -1 }`, `{ featured: -1, createdAt: -1 }` | Blog list, featured posts |
| messages | `{ createdAt: -1, _id: -1 }` | Admin inbox |
| user | `{ uid: 1 }` **unique** | Sign-in lookup |
| refreshTokens | `{ tokenHash: 1 }` **unique** | Refresh / logout |
| refreshTokens | `{ family: 1 }`, `{ userId: 1 }` | Revoke one device / all devices |
| refreshTokens | `{ expiresAt: 1 }` **TTL (0 s)** | MongoDB deletes expired tokens automatically |

Every query above was checked with `explain("executionStats")`: all use **IXSCAN in index order**
(no COLLSCAN, no in-memory sort). See REPORT.md.

**Redundant indexes that could be dropped** (now covered by the `…, _id: -1` versions). Not dropped. Drop them only after you approve:
`orders {createdAt:-1}`, `orders {status:1,createdAt:-1}`, `orders {userEmail:1,createdAt:-1}`,
`orders {"customer.email":1,createdAt:-1}`, `reviews {createdAt:-1}`, `messages {createdAt:-1}`.

## Pagination

- Public lists: `/api/blogs?page=&limit=` (max 24), products (small catalogue, cached), reviews of a product (newest 100; the average and count are calculated by MongoDB over all reviews).
- Admin and customer lists (`/api/orders`, `/api/massage`, `/api/reviews`): **cursor-based**.
  Send `?limit=50`; if more rows exist the response has an `X-Next-Cursor` header, and you pass it back as `?cursor=…`.
  Without `limit`, a list returns at most **1000** rows. The dashboard currently calculates its statistics in the browser from that list, so move those stats to a server aggregation before the store passes about 1000 orders.

## Backup and restore

Atlas M10+ clusters have automatic cloud backups (Atlas → Backup). On M0/M2/M5 (free/shared), make your own:

```bash
# Backup (MongoDB Database Tools: https://www.mongodb.com/try/download/database-tools)
mongodump --uri="$MONGODB_URI" --db=mydatabase --gzip --archive=backup-$(date +%F).gz

# Restore into the same database (drops each collection first, so be careful)
mongorestore --uri="$MONGODB_URI" --gzip --archive=backup-2026-12-02.gz --drop

# Restore into a different database, for testing
mongorestore --uri="$MONGODB_URI" --gzip --archive=backup-2026-12-02.gz \
  --nsFrom='mydatabase.*' --nsTo='mydatabase_restore.*'
```

- Keep backups outside the repo (`*.gz` dumps contain customer data).
- Take a backup before any manual data change (dropping indexes or collections, re-compressing images).
- Images are stored inside MongoDB (43 MB today), so they are part of every dump.
