import type { OrderDoc } from "@/models/Order";
import type { PaymentDoc } from "@/models/Payment";
import { toDollars } from "@/lib/money";
import { amountDueCents, deriveStatus, type OrderStatus } from "@/lib/status";

/**
 * Wire shapes. Money crosses the wire in dollars (what a client expects to
 * render) while the server keeps cents internally; `status` and `amountDue` are
 * derived here so no caller has to reimplement the rules.
 */

export interface LineItemJSON {
  id: string;
  description: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface OrderJSON {
  id: string;
  customer: string;
  dueDate: string;
  status: OrderStatus;
  subtotal: number;
  total: number;
  amountPaid: number;
  amountDue: number;
  lineItems: LineItemJSON[];
  createdAt: string;
  updatedAt: string;
}

export interface PaymentJSON {
  id: string;
  orderId: string;
  amount: number;
  date: string;
  note?: string;
  createdAt: string;
}

export function serializeOrder(order: OrderDoc, now = new Date()): OrderJSON {
  return {
    id: String(order._id),
    customer: order.customer,
    dueDate: order.dueDate.toISOString(),
    status: deriveStatus({
      totalCents: order.totalCents,
      paidCents: order.paidCents,
      dueDate: order.dueDate,
      now,
    }),
    subtotal: toDollars(order.subtotalCents),
    total: toDollars(order.totalCents),
    amountPaid: toDollars(order.paidCents),
    amountDue: toDollars(amountDueCents(order.totalCents, order.paidCents)),
    lineItems: order.lineItems.map((item) => ({
      id: String(item._id),
      description: item.description,
      quantity: item.quantity,
      unitPrice: toDollars(item.unitPriceCents),
      lineTotal: toDollars(item.quantity * item.unitPriceCents),
    })),
    createdAt: order.createdAt.toISOString(),
    updatedAt: order.updatedAt.toISOString(),
  };
}

export function serializePayment(payment: PaymentDoc): PaymentJSON {
  return {
    id: String(payment._id),
    orderId: String(payment.orderId),
    amount: toDollars(payment.amountCents),
    date: payment.paidAt.toISOString(),
    ...(payment.note ? { note: payment.note } : {}),
    createdAt: payment.createdAt.toISOString(),
  };
}
