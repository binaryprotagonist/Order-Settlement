import mongoose, { type ClientSession } from "mongoose";
import { ApiError } from "@/lib/api";
import { supportsTransactions } from "@/lib/db";
import { formatMoney, toDollars } from "@/lib/money";
import { Order, type OrderDoc } from "@/models/Order";
import { Payment, type PaymentDoc } from "@/models/Payment";

// Casts a user-supplied id, treating a malformed one as "not found". 
export function toObjectId(id: string): mongoose.Types.ObjectId {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new ApiError("not_found", "That order does not exist.");
  }
  return new mongoose.Types.ObjectId(id);
}

export interface RecordPaymentArgs {
  userId: string;
  orderId: string;
  amountCents: number;
  paidAt: Date;
  note?: string;
}

export async function recordPayment({
  userId,
  orderId,
  amountCents,
  paidAt,
  note,
}: RecordPaymentArgs): Promise<{ order: OrderDoc; payment: PaymentDoc }> {
  const _id = toObjectId(orderId);

  if (supportsTransactions()) {
    const session = await mongoose.startSession();
    try {
      let result!: { order: OrderDoc; payment: PaymentDoc };
      await session.withTransaction(async () => {
        result = await applyPayment({ _id, userId, amountCents, paidAt, note }, session);
      });
      return result;
    } finally {
      await session.endSession();
    }
  }

  // No transactions available: guarded increment first, compensate on failure.
  const order = await incrementPaidOrThrow({ _id, userId, amountCents });
  try {
    const payment = await createPayment({ _id, userId, amountCents, paidAt, note });
    return { order, payment };
  } catch (err) {
    await Order.updateOne({ _id }, { $inc: { paidCents: -amountCents } });
    throw err;
  }
}

interface ApplyArgs {
  _id: mongoose.Types.ObjectId;
  userId: string;
  amountCents: number;
  paidAt: Date;
  note?: string;
}

async function applyPayment(args: ApplyArgs, session: ClientSession) {
  const order = await incrementPaidOrThrow(args, session);
  const payment = await createPayment(args, session);
  return { order, payment };
}

async function incrementPaidOrThrow(
  { _id, userId, amountCents }: Omit<ApplyArgs, "paidAt" | "note">,
  session?: ClientSession,
): Promise<OrderDoc> {
  const updated = await Order.findOneAndUpdate(
    {
      _id,
      userId,
      $expr: { $lte: [{ $add: ["$paidCents", amountCents] }, "$totalCents"] },
    },
    { $inc: { paidCents: amountCents } },
    { returnDocument: "after", session },
  );

  if (updated) return updated;

  const existing = await Order.findOne({ _id, userId }, null, { session });
  if (!existing) {
    throw new ApiError("not_found", "That order does not exist.");
  }
  throw overPaymentError(existing, amountCents);
}

async function createPayment(
  { _id, userId, amountCents, paidAt, note }: ApplyArgs,
  session?: ClientSession,
): Promise<PaymentDoc> {
  const [payment] = await Payment.create(
    [
      {
        orderId: _id,
        userId: new mongoose.Types.ObjectId(userId),
        amountCents,
        paidAt,
        ...(note ? { note } : {}),
      },
    ],
    { session },
  );
  return payment;
}

function overPaymentError(order: OrderDoc, attemptedCents: number): ApiError {
  const remainingCents = Math.max(0, order.totalCents - order.paidCents);

  if (remainingCents === 0) {
    return new ApiError(
      "over_payment",
      `This order is already paid in full (${formatMoney(order.totalCents)}). No further payments can be recorded.`,
      "If this payment was made in error, record a refund instead.",
      { amount: [`Order is fully paid; the maximum additional payment is ${formatMoney(0)}.`] },
    );
  }

  return new ApiError(
    "over_payment",
    `Payment of ${formatMoney(attemptedCents)} exceeds the ${formatMoney(remainingCents)} still outstanding on this order.`,
    `Enter ${formatMoney(remainingCents)} or less.`,
    {
      amount: [
        `Maximum allowed payment is ${formatMoney(remainingCents)} (${toDollars(remainingCents)}).`,
      ],
    },
  );
}
