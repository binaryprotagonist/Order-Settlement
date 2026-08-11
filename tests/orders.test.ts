import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/api";
import { buildTotals, parseDueDate, startOfUtcToday } from "@/lib/orders";
import { toDollars } from "@/lib/money";
import { createOrderSchema, createPaymentSchema } from "@/lib/schemas";

describe("buildTotals", () => {
  it("computes subtotal from quantity x unit price across all lines", () => {
    const { subtotalCents, lineItems } = buildTotals([
      { description: "Design", quantity: 2, unitPrice: 500 },
      { description: "Hosting", quantity: 3, unitPrice: 19.99 },
    ]);

    expect(lineItems[1].unitPriceCents).toBe(1999);
    expect(subtotalCents).toBe(100_000 + 5997);
    expect(toDollars(subtotalCents)).toBe(1059.97);
  });

  it("sets order total equal to subtotal (no order-level tax or discount)", () => {
    const { subtotalCents, totalCents } = buildTotals([
      { description: "Widget", quantity: 2, unitPrice: 500 },
    ]);
    expect(totalCents).toBe(subtotalCents);
    expect(toDollars(totalCents)).toBe(1000);
  });

  it("rejects an order that totals zero", () => {
    expect(() => buildTotals([{ description: "Freebie", quantity: 1, unitPrice: 0 }])).toThrow(
      ApiError,
    );
  });
});

describe("parseDueDate", () => {
  it("normalises to UTC midnight so day comparisons are stable", () => {
    expect(parseDueDate("2026-03-15").toISOString()).toBe("2026-03-15T00:00:00.000Z");
    expect(parseDueDate("2026-03-15T22:45:10Z").toISOString()).toBe("2026-03-15T00:00:00.000Z");
  });

  it("rejects an unparseable date", () => {
    expect(() => parseDueDate("not-a-date")).toThrow(ApiError);
  });
});

describe("startOfUtcToday", () => {
  it("truncates the clock to midnight", () => {
    expect(startOfUtcToday(new Date("2026-03-15T18:20:00Z")).toISOString()).toBe(
      "2026-03-15T00:00:00.000Z",
    );
  });
});

describe("request validation", () => {
  it("requires at least one line item on an order", () => {
    const result = createOrderSchema.safeParse({
      customer: "Acme",
      dueDate: "2026-03-15",
      lineItems: [],
    });
    expect(result.success).toBe(false);
  });

  it("rejects a quantity below 1 and a negative unit price", () => {
    const base = { customer: "Acme", dueDate: "2026-03-15" };
    expect(
      createOrderSchema.safeParse({
        ...base,
        lineItems: [{ description: "x", quantity: 0, unitPrice: 5 }],
      }).success,
    ).toBe(false);
    expect(
      createOrderSchema.safeParse({
        ...base,
        lineItems: [{ description: "x", quantity: 1, unitPrice: -5 }],
      }).success,
    ).toBe(false);
  });

  it("rejects a payment below one cent", () => {
    expect(createPaymentSchema.safeParse({ amount: 0, date: "2026-03-15" }).success).toBe(false);
    expect(createPaymentSchema.safeParse({ amount: 0.001, date: "2026-03-15" }).success).toBe(
      false,
    );
    expect(createPaymentSchema.safeParse({ amount: 0.01, date: "2026-03-15" }).success).toBe(true);
  });
});
