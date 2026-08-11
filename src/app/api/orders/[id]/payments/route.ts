import { ApiError, jsonOk, parseBody, withAuth } from "@/lib/api";
import { toCents } from "@/lib/money";
import { recordPayment, toObjectId } from "@/lib/payments";
import { createPaymentSchema } from "@/lib/schemas";
import { serializeOrder, serializePayment } from "@/lib/serialize";
import { Order } from "@/models/Order";
import { Payment } from "@/models/Payment";

type Params = { id: string };

/** GET /api/orders/:id/payments — payment history, oldest first. */
export const GET = withAuth<Params>(async ({ session, params }) => {
  const _id = toObjectId(params.id);

  const order = await Order.findOne({ _id, userId: session.userId }).select("_id");
  if (!order) throw new ApiError("not_found", "That order does not exist.");

  const payments = await Payment.find({ orderId: _id }).sort({ paidAt: 1, createdAt: 1 });
  return jsonOk({ payments: payments.map(serializePayment) });
});

/**
 * POST /api/orders/:id/payments — record a full or partial payment.
 *
 * The over-payment check is enforced atomically in the database, not here; see
 * the commentary in src/lib/payments.ts for why.
 */
export const POST = withAuth<Params>(async ({ session, req, params }) => {
  const input = await parseBody(req, createPaymentSchema);

  const amountCents = toCents(input.amount);
  if (amountCents < 1) {
    throw new ApiError(
      "validation_error",
      "Payment amount must be at least $0.01.",
      "Enter an amount of $0.01 or more.",
      { amount: ["Must be at least 0.01."] },
    );
  }

  const { order, payment } = await recordPayment({
    userId: session.userId,
    orderId: params.id,
    amountCents,
    paidAt: new Date(input.date),
    note: input.note,
  });

  return jsonOk({ payment: serializePayment(payment), order: serializeOrder(order) }, 201);
});
