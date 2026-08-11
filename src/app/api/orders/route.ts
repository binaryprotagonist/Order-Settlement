import { ApiError, jsonOk, parseBody, withAuth } from "@/lib/api";
import { buildTotals, parseDueDate, statusFilter } from "@/lib/orders";
import { createOrderSchema, listOrdersQuerySchema } from "@/lib/schemas";
import { serializeOrder } from "@/lib/serialize";
import { Order } from "@/models/Order";
import type { QueryFilter } from "mongoose";
import type { OrderDoc } from "@/models/Order";

/** GET /api/orders?status=&page=&limit= — the dashboard list, scoped to the caller. */
export const GET = withAuth(async ({ session, req }) => {
  const url = new URL(req.url);
  const parsed = listOrdersQuerySchema.safeParse(Object.fromEntries(url.searchParams));
  if (!parsed.success) {
    throw new ApiError(
      "validation_error",
      "Invalid query parameters.",
      "`status` must be one of pending, partially_paid, paid, overdue.",
    );
  }
  const { status, page, limit } = parsed.data;

  const filter: QueryFilter<OrderDoc> = { userId: session.userId };
  if (status) Object.assign(filter, statusFilter(status));

  const [orders, total] = await Promise.all([
    Order.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Order.countDocuments(filter),
  ]);

  return jsonOk({
    orders: orders.map((o) => serializeOrder(o)),
    pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) },
  });
});

/** POST /api/orders — create an order; totals are computed server-side. */
export const POST = withAuth(async ({ session, req }) => {
  const input = await parseBody(req, createOrderSchema);
  const totals = buildTotals(input.lineItems);

  const order = await Order.create({
    userId: session.userId,
    customer: input.customer,
    dueDate: parseDueDate(input.dueDate),
    paidCents: 0,
    ...totals,
  });

  return jsonOk({ order: serializeOrder(order) }, 201);
});
