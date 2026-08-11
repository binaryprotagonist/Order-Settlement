import { jsonOk, parseBody, withAuth } from "@/lib/api";
import { deleteOrder, loadOwnedOrder, updateOrder } from "@/lib/orderService";
import { toObjectId } from "@/lib/payments";
import { updateOrderSchema } from "@/lib/schemas";
import { serializeOrder, serializePayment } from "@/lib/serialize";
import { Payment } from "@/models/Payment";

type Params = { id: string };

/** GET /api/orders/:id — order detail with its full payment history. */
export const GET = withAuth<Params>(async ({ session, params }) => {
  const order = await loadOwnedOrder(session.userId, params.id);
  const payments = await Payment.find({ orderId: toObjectId(params.id) }).sort({
    paidAt: 1,
    createdAt: 1,
  });

  return jsonOk({
    order: serializeOrder(order),
    payments: payments.map(serializePayment),
  });
});

/**
 * PATCH /api/orders/:id — update customer / due date always, line items only
 * while the order is unpaid. See `updateOrder` for the rule and its rationale.
 */
export const PATCH = withAuth<Params>(async ({ session, req, params }) => {
  const input = await parseBody(req, updateOrderSchema);
  const order = await updateOrder(session.userId, params.id, input);
  return jsonOk({ order: serializeOrder(order) });
});

/** DELETE /api/orders/:id — allowed only while the order has no payments. */
export const DELETE = withAuth<Params>(async ({ session, params }) => {
  await deleteOrder(session.userId, params.id);
  return jsonOk({ ok: true, id: params.id });
});
