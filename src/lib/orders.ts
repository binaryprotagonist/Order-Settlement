import type { QueryFilter } from "mongoose";
import { ApiError } from "@/lib/api";
import { toCents, subtotalCents } from "@/lib/money";
import type { OrderStatus } from "@/lib/status";
import type { OrderDoc } from "@/models/Order";
import type { CreateOrderInput } from "@/lib/schemas";

export function parseDueDate(input: string): Date {
  const d = new Date(input);
  if (Number.isNaN(d.getTime())) {
    throw new ApiError("validation_error", "Due date is not a valid date.", undefined, {
      dueDate: ["Must be a valid date (YYYY-MM-DD)."],
    });
  }
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
}

export function startOfUtcToday(now = new Date()): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

// Converts request line items into stored (cents) form and computes the totals. 
export function buildTotals(lineItems: CreateOrderInput["lineItems"]) {
  const stored = lineItems.map((item) => ({
    description: item.description,
    quantity: item.quantity,
    unitPriceCents: toCents(item.unitPrice),
  }));

  const subtotal = subtotalCents(stored);
  if (subtotal <= 0) {
    throw new ApiError(
      "validation_error",
      "An order must total more than zero.",
      "Add a line item with a quantity and unit price above zero.",
      { lineItems: ["Order total must be greater than 0."] },
    );
  }

  return { lineItems: stored, subtotalCents: subtotal, totalCents: subtotal };
}

// Translates a derived status into a Mongo filter. 
export function statusFilter(status: OrderStatus, now = new Date()): QueryFilter<OrderDoc> {
  const cutoff = startOfUtcToday(now); 

  switch (status) {
    case "paid":
      return { $expr: { $gte: ["$paidCents", "$totalCents"] } };

    case "overdue":
      return {
        dueDate: { $lt: cutoff },
        $expr: { $lt: ["$paidCents", "$totalCents"] },
      };

    case "partially_paid":
      return {
        dueDate: { $gte: cutoff },
        $expr: { $and: [{ $gt: ["$paidCents", 0] }, { $lt: ["$paidCents", "$totalCents"] }] },
      };

    case "pending":
      return {
        dueDate: { $gte: cutoff },
        paidCents: 0,
        $expr: { $lt: ["$paidCents", "$totalCents"] },
      };
  }
}
