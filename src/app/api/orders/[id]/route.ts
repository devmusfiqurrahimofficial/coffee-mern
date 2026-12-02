import { NextResponse } from "next/server";
import type { Order } from "@/types";
import { ApiError, readJson, route, toObjectId } from "@/lib/http";
import { getDb } from "@/lib/mongodb";
import { isAdmin, requireAdmin, requireUser } from "@/lib/session";
import { orderStatusSchema } from "@/lib/validations";
import { canChangeStatus, canCustomerViewOrder } from "@/services/orders";

type Params = { id: string };

export const GET = route<Params>(async (request, { params }) => {
  const user = await requireUser(request);
  const id = toObjectId((await params).id, "order id");

  const db = await getDb();
  const order = await db.collection<Order>("orders").findOne({ _id: id });
  // Same 404 for "missing" and "not yours", so order ids can't be probed.
  if (!order || (!isAdmin(user) && !canCustomerViewOrder(user, order))) {
    throw new ApiError(404, "Order not found");
  }
  return NextResponse.json(order, { headers: { "Cache-Control": "private, no-store" } });
});

export const PATCH = route<Params>(async (request, { params }) => {
  await requireAdmin(request);
  const id = toObjectId((await params).id, "order id");
  const { status } = await readJson(request, orderStatusSchema);

  const orders = (await getDb()).collection<Order>("orders");
  const order = await orders.findOne({ _id: id }, { projection: { status: 1 } });
  if (!order) throw new ApiError(404, "Order not found");

  const current = order.status ?? "pending";
  if (!canChangeStatus(current, status)) {
    throw new ApiError(409, `Cannot change a ${current} order to ${status}`);
  }

  // Matching on the current status makes concurrent updates safe.
  const updated = await orders.findOneAndUpdate(
    { _id: id, status: order.status },
    { $set: { status, updatedAt: new Date() } },
    { returnDocument: "after" }
  );
  if (!updated) throw new ApiError(409, "The order was changed by someone else. Please refresh.");

  return NextResponse.json(updated);
});
