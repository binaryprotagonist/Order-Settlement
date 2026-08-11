import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import { ApiError } from "@/lib/api";
import { recordPayment } from "@/lib/payments";
import { buildTotals, parseDueDate, statusFilter } from "@/lib/orders";
import { toCents } from "@/lib/money";
import { deriveStatus, ORDER_STATUSES } from "@/lib/status";
import { Order } from "@/models/Order";
import { Payment } from "@/models/Payment";

const URI = process.env.MONGODB_URI;
const describeDB = URI ? describe : describe.skip;

const USER_A = new mongoose.Types.ObjectId();
const USER_B = new mongoose.Types.ObjectId();

async function makeOrder(totalDollars: number, dueDate = "2099-01-01", userId = USER_A) {
  const totals = buildTotals([
    { description: "Widget", quantity: 1, unitPrice: totalDollars },
  ]);
  return Order.create({
    userId,
    customer: "Acme Corp",
    dueDate: parseDueDate(dueDate),
    paidCents: 0,
    ...totals,
  });
}

async function payExpectingError(
  orderId: string,
  dollars: number,
  userId = USER_A,
): Promise<ApiError> {
  try {
    await pay(orderId, dollars, userId);
  } catch (err) {
    return err as ApiError;
  }
  throw new Error(`Expected payment of $${dollars} to be rejected, but it succeeded`);
}

const pay = (orderId: string, dollars: number, userId = USER_A) =>
  recordPayment({
    userId: String(userId),
    orderId,
    amountCents: toCents(dollars),
    paidAt: new Date("2026-03-15T00:00:00Z"),
  });

describeDB("payments (integration)", () => {
  beforeAll(async () => {
    await mongoose.connect(URI!, { serverSelectionTimeoutMS: 10_000 });
  });

  afterAll(async () => {
    await mongoose.disconnect();
  });

  beforeEach(async () => {
    await Promise.all([
      Order.deleteMany({ userId: { $in: [USER_A, USER_B] } }),
      Payment.deleteMany({ userId: { $in: [USER_A, USER_B] } }),
    ]);
  });

  describe("the assignment's sample scenario", () => {
    it("goes pending -> partially_paid -> paid, then rejects the extra $1", async () => {
      const order = await makeOrder(1000);
      const id = String(order._id);
      expect(order.totalCents).toBe(toCents(1000));

      // Read fields explicitly: spreading a Mongoose document does not expose them.
      const statusOf = (o: { totalCents: number; paidCents: number; dueDate: Date }) =>
        deriveStatus({
          totalCents: o.totalCents,
          paidCents: o.paidCents,
          dueDate: o.dueDate,
          now: new Date("2026-03-15T00:00:00Z"),
        });

      const first = await pay(id, 400);
      expect(first.order.paidCents).toBe(toCents(400));
      expect(statusOf(first.order)).toBe("partially_paid");

      const second = await pay(id, 600);
      expect(second.order.paidCents).toBe(toCents(1000));
      expect(statusOf(second.order)).toBe("paid");

      await expect(pay(id, 1)).rejects.toThrow(ApiError);

      // Nothing was written by the rejected attempt.
      const fresh = await Order.findById(id);
      expect(fresh!.paidCents).toBe(toCents(1000));
      expect(await Payment.countDocuments({ orderId: order._id })).toBe(2);
    });
  });

  describe("over-payment rejection", () => {
    it("rejects an amount larger than the remaining balance", async () => {
      const order = await makeOrder(1000);
      await pay(String(order._id), 400);

      const err = await payExpectingError(String(order._id), 700);
      expect(err.code).toBe("over_payment");
      // The error has to be actionable: it must name the maximum allowed.
      expect(err.message).toContain("$600.00");
      expect(err.hint).toContain("$600.00");
      expect(err.details?.amount?.[0]).toContain("$600.00");
    });

    it("accepts a payment for exactly the remaining balance", async () => {
      const order = await makeOrder(1000);
      await pay(String(order._id), 999.99);
      const { order: settled } = await pay(String(order._id), 0.01);
      expect(settled.paidCents).toBe(toCents(1000));
    });

    it("tells the user the order is already settled when nothing is outstanding", async () => {
      const order = await makeOrder(100);
      await pay(String(order._id), 100);

      const err = await payExpectingError(String(order._id), 0.01);
      expect(err.code).toBe("over_payment");
      expect(err.message).toContain("already paid in full");
    });

    it("leaves no orphaned payment row behind when it rejects", async () => {
      const order = await makeOrder(50);
      await pay(String(order._id), 50).catch(() => {});
      await pay(String(order._id), 25).catch(() => {});
      expect(await Payment.countDocuments({ orderId: order._id })).toBe(1);
    });
  });

  describe("concurrency", () => {
    it("lets only one of two simultaneous payments through when both cannot fit", async () => {
      const order = await makeOrder(1000);
      const id = String(order._id);
      await pay(id, 400); // $600 outstanding

      // Both would individually be valid; together they over-pay by $200.
      const results = await Promise.allSettled([pay(id, 600), pay(id, 600)]);

      const fulfilled = results.filter((r) => r.status === "fulfilled");
      const rejected = results.filter((r) => r.status === "rejected");
      expect(fulfilled).toHaveLength(1);
      expect(rejected).toHaveLength(1);
      expect((rejected[0] as PromiseRejectedResult).reason.code).toBe("over_payment");

      const fresh = await Order.findById(id);
      expect(fresh!.paidCents).toBe(toCents(1000)); // never $1,600
      expect(await Payment.countDocuments({ orderId: order._id })).toBe(2);
    });

    it("keeps the total exact under a burst of small concurrent payments", async () => {
      const order = await makeOrder(10); // $10.00 = 1000 cents
      const id = String(order._id);

      // 20 concurrent $1 payments against a $10 order: 10 must win, 10 must lose.
      const results = await Promise.allSettled(
        Array.from({ length: 20 }, () => pay(id, 1)),
      );
      expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(10);

      const fresh = await Order.findById(id);
      expect(fresh!.paidCents).toBe(toCents(10));

      // The counter must equal the sum of the payment rows it summarises.
      const [agg] = await Payment.aggregate([
        { $match: { orderId: order._id } },
        { $group: { _id: null, sum: { $sum: "$amountCents" } } },
      ]);
      expect(agg.sum).toBe(fresh!.paidCents);
    });
  });

  describe("ownership", () => {
    it("will not let one user pay another user's order", async () => {
      const order = await makeOrder(100, "2099-01-01", USER_A);
      const err = await payExpectingError(String(order._id), 10, USER_B);
      expect(err.code).toBe("not_found");
      expect(await Payment.countDocuments({ orderId: order._id })).toBe(0);
    });
  });

  describe("statusFilter matches deriveStatus", () => {
    it("returns exactly the orders deriveStatus would label with that status", async () => {
      const now = new Date();
      const past = new Date(now.getTime() - 5 * 86_400_000).toISOString().slice(0, 10);
      const future = new Date(now.getTime() + 5 * 86_400_000).toISOString().slice(0, 10);

      const pending = await makeOrder(100, future);
      const partial = await makeOrder(100, future);
      await pay(String(partial._id), 40);
      const paid = await makeOrder(100, future);
      await pay(String(paid._id), 100);
      const overdue = await makeOrder(100, past);
      const paidLate = await makeOrder(100, past);
      await pay(String(paidLate._id), 100);

      const all = await Order.find({ userId: USER_A });
      expect(all).toHaveLength(5);

      for (const status of ORDER_STATUSES) {
        const fromDb = await Order.find({ userId: USER_A, ...statusFilter(status, now) });
        const fromLogic = all.filter(
          (o) =>
            deriveStatus({
              totalCents: o.totalCents,
              paidCents: o.paidCents,
              dueDate: o.dueDate,
              now,
            }) === status,
        );
        expect(fromDb.map((o) => String(o._id)).sort()).toEqual(
          fromLogic.map((o) => String(o._id)).sort(),
        );
      }

      // And specifically: the late-but-settled order is filed under `paid`.
      const paidIds = (await Order.find({ userId: USER_A, ...statusFilter("paid", now) })).map((o) =>
        String(o._id),
      );
      expect(paidIds).toContain(String(paidLate._id));
      expect(paidIds).not.toContain(String(overdue._id));
      expect(paidIds).not.toContain(String(pending._id));
    });
  });
});
