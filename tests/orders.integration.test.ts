import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import mongoose from "mongoose";
import { ApiError } from "@/lib/api";
import { deleteOrder, loadOwnedOrder, updateOrder } from "@/lib/orderService";
import { buildTotals, parseDueDate } from "@/lib/orders";
import { recordPayment } from "@/lib/payments";
import { toCents } from "@/lib/money";
import { Order } from "@/models/Order";
import { Payment } from "@/models/Payment";

const URI = process.env.MONGODB_URI;
const describeDB = URI ? describe : describe.skip;

const USER_A = new mongoose.Types.ObjectId();
const USER_B = new mongoose.Types.ObjectId();

async function makeOrder(totalDollars = 1000, userId = USER_A) {
  const totals = buildTotals([{ description: "Widget", quantity: 1, unitPrice: totalDollars }]);
  return Order.create({
    userId,
    customer: "Acme Corp",
    dueDate: parseDueDate("2099-01-01"),
    paidCents: 0,
    ...totals,
  });
}

async function expectApiError(promise: Promise<unknown>): Promise<ApiError> {
  try {
    await promise;
  } catch (err) {
    return err as ApiError;
  }
  throw new Error("Expected the operation to be rejected, but it succeeded");
}

describeDB("order editability (integration)", () => {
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

  describe("while the order has no payments", () => {
    it("updates customer and due date", async () => {
      const order = await makeOrder();
      const updated = await updateOrder(String(USER_A), String(order._id), {
        customer: "Globex Industries",
        dueDate: "2030-06-01",
      });

      expect(updated.customer).toBe("Globex Industries");
      expect(updated.dueDate.toISOString()).toBe("2030-06-01T00:00:00.000Z");
    });

    it("replaces line items and recomputes the totals", async () => {
      const order = await makeOrder();
      const updated = await updateOrder(String(USER_A), String(order._id), {
        lineItems: [
          { description: "Design", quantity: 2, unitPrice: 500 },
          { description: "Hosting", quantity: 3, unitPrice: 19.99 },
        ],
      });

      expect(updated.lineItems).toHaveLength(2);
      expect(updated.subtotalCents).toBe(toCents(1059.97));
      expect(updated.totalCents).toBe(updated.subtotalCents);
    });

    it("deletes the order", async () => {
      const order = await makeOrder();
      await deleteOrder(String(USER_A), String(order._id));
      expect(await Order.findById(order._id)).toBeNull();
    });
  });

  describe("once a payment exists", () => {
    async function paidOrder() {
      const order = await makeOrder();
      await recordPayment({
        userId: String(USER_A),
        orderId: String(order._id),
        amountCents: toCents(400),
        paidAt: new Date("2026-03-15T00:00:00Z"),
      });
      return order;
    }

    it("still allows customer and due date edits", async () => {
      const order = await paidOrder();
      const updated = await updateOrder(String(USER_A), String(order._id), {
        customer: "Acme Corp (renamed)",
        dueDate: "2031-01-31",
      });

      expect(updated.customer).toBe("Acme Corp (renamed)");
      expect(updated.paidCents).toBe(toCents(400)); // payments untouched
    });

    it("refuses to change line items, with an actionable error", async () => {
      const order = await paidOrder();
      const err = await expectApiError(
        updateOrder(String(USER_A), String(order._id), {
          lineItems: [{ description: "Cheaper", quantity: 1, unitPrice: 100 }],
        }),
      );

      expect(err.code).toBe("order_locked");
      expect(err.hint).toContain("create a new order");
      expect(err.details?.lineItems?.[0]).toContain("Locked");
    });

    it("leaves the total intact after a refused line-item edit", async () => {
      const order = await paidOrder();
      await expectApiError(
        updateOrder(String(USER_A), String(order._id), {
          lineItems: [{ description: "Cheaper", quantity: 1, unitPrice: 100 }],
        }),
      );

      const fresh = await Order.findById(order._id);
      expect(fresh!.totalCents).toBe(toCents(1000));
      expect(fresh!.lineItems).toHaveLength(1);
    });

    it("refuses to delete the order", async () => {
      const order = await paidOrder();
      const err = await expectApiError(deleteOrder(String(USER_A), String(order._id)));

      expect(err.code).toBe("order_locked");
      expect(await Order.findById(order._id)).not.toBeNull();
    });
  });

  describe("ownership", () => {
    it("hides another user's order from read, update, and delete alike", async () => {
      const order = await makeOrder(100, USER_A);
      const id = String(order._id);

      const operations = [
        () => loadOwnedOrder(String(USER_B), id),
        () => updateOrder(String(USER_B), id, { customer: "Hijacked" }),
        () => deleteOrder(String(USER_B), id),
      ];

      for (const op of operations) {
        expect((await expectApiError(op())).code).toBe("not_found");
      }

      const fresh = await Order.findById(id);
      expect(fresh!.customer).toBe("Acme Corp");
    });
  });

  describe("malformed ids", () => {
    it("treats an unparseable id as not found rather than throwing a cast error", async () => {
      const err = await expectApiError(loadOwnedOrder(String(USER_A), "not-an-object-id"));
      expect(err.code).toBe("not_found");
    });
  });
});
