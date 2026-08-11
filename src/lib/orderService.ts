import { ApiError } from "@/lib/api";
import { buildTotals, parseDueDate } from "@/lib/orders";
import { toObjectId } from "@/lib/payments";
import type { UpdateOrderInput } from "@/lib/schemas";
import type { HydratedDocument } from "mongoose";
import { Order, type OrderDoc } from "@/models/Order";

export async function loadOwnedOrder(
  userId: string,
  orderId: string,
): Promise<HydratedDocument<OrderDoc>> {
  const order = await Order.findOne({ _id: toObjectId(orderId), userId });
  if (!order) throw new ApiError("not_found", "That order does not exist.");
  return order;
}

export async function updateOrder(
  userId: string,
  orderId: string,
  input: UpdateOrderInput,
): Promise<HydratedDocument<OrderDoc>> {
  const order = await loadOwnedOrder(userId, orderId);

  if (input.lineItems) {
    if (order.paidCents > 0) {
      throw new ApiError(
        "order_locked",
        "Line items cannot be changed once a payment has been recorded against this order.",
        "Edit the customer or due date instead, or create a new order for the difference.",
        { lineItems: ["Locked: this order already has payments."] },
      );
    }
    const totals = buildTotals(input.lineItems);
    order.lineItems = totals.lineItems as typeof order.lineItems;
    order.subtotalCents = totals.subtotalCents;
    order.totalCents = totals.totalCents;
  }

  if (input.customer !== undefined) order.customer = input.customer;
  if (input.dueDate !== undefined) order.dueDate = parseDueDate(input.dueDate);

  await order.save();
  return order;
}

export async function deleteOrder(userId: string, orderId: string): Promise<void> {
  const order = await loadOwnedOrder(userId, orderId);

  if (order.paidCents > 0) {
    throw new ApiError(
      "order_locked",
      "Orders with recorded payments cannot be deleted.",
      "Keep the record for audit purposes, or reverse the payments first.",
    );
  }

  await order.deleteOne();
}
