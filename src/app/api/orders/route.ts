import { NextResponse } from "next/server";
import type { Filter } from "mongodb";
import { ORDER_STATUSES, type Order, type OrderStatus } from "@/types";
import { ApiError, readJson, route } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { afterCursor, NEWEST_FIRST, readPageParams, toPage } from "@/lib/pagination";
import { enforceRateLimit } from "@/lib/rateLimit";
import { getSessionUser, isAdmin, requireUser } from "@/lib/session";
import { orderCreateSchema } from "@/lib/validations";
import { createOrder, customerOrdersFilter } from "@/services/orders";

/** Admins see every order; customers only their own. Newest first, cursor-paginated. */
export const GET = route(async (request) => {
  const user = await requireUser(request);
  const { searchParams } = request.nextUrl;
  const status = searchParams.get("status");
  const email = searchParams.get("email");

  const filter: Filter<Order> = isAdmin(user) ? {} : customerOrdersFilter(user);
  if (status) {
    if (!ORDER_STATUSES.includes(status as OrderStatus)) throw new ApiError(400, "Invalid order status");
    filter.status = status as OrderStatus;
  }
  if (isAdmin(user) && email) filter["customer.email"] = email.trim().toLowerCase();

  const { limit, cursor } = readPageParams(searchParams);
  const db = await getDb();
  const rows = await db
    .collection<Order>("orders")
    .find(afterCursor(filter, cursor))
    .sort(NEWEST_FIRST)
    .limit(limit + 1)
    .toArray();
  const { items, headers } = toPage(rows, limit);
  return NextResponse.json(items, { headers: { ...headers, "Cache-Control": "private, no-store" } });
});

/** Checkout is open to guests, so it is rate limited per IP. */
export const POST = route(async (request) => {
  await enforceRateLimit(request, { key: "orders", limit: 10, windowMs: 10 * 60_000 });
  const input = await readJson(request, orderCreateSchema);

  const order = await createOrder(await getDb(), input, await getSessionUser(request));
  return NextResponse.json(order, { status: 201 });
});
