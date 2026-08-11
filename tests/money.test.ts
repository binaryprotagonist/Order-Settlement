import { describe, expect, it } from "vitest";
import { lineTotalCents, subtotalCents, toCents, toDollars, formatMoney } from "@/lib/money";

describe("toCents", () => {
  it("converts whole and fractional dollars", () => {
    expect(toCents(0.01)).toBe(1);
    expect(toCents(500)).toBe(50_000);
    expect(toCents(1234.56)).toBe(123_456);
  });

  it("absorbs binary floating point error instead of truncating a cent", () => {
    // 19.99 * 100 === 1998.9999999999998 in IEEE 754; a bare Math.trunc loses a cent.
    expect(toCents(19.99)).toBe(1999);
    expect(toCents(0.29)).toBe(29);
    expect(toCents(1.005)).toBe(101);
  });

  it("accepts numeric strings from form inputs", () => {
    expect(toCents("42.50")).toBe(4250);
  });

  it("rejects values that are not finite numbers", () => {
    expect(() => toCents("abc")).toThrow();
    expect(() => toCents(Infinity)).toThrow();
    expect(() => toCents(null)).toThrow();
  });
});

describe("line item math", () => {
  it("multiplies quantity by unit price", () => {
    expect(lineTotalCents(2, toCents(500))).toBe(100_000); // 2 x $500 = $1,000
  });

  it("sums line totals into a subtotal without drift", () => {
    // Three items at $0.10 is exactly $0.30 — this is the case float dollars fail.
    const items = Array.from({ length: 3 }, () => ({ quantity: 1, unitPriceCents: toCents(0.1) }));
    expect(subtotalCents(items)).toBe(30);
    expect(toDollars(subtotalCents(items))).toBe(0.3);
  });

  it("handles the assignment's sample order", () => {
    const items = [{ quantity: 2, unitPriceCents: toCents(500) }];
    expect(toDollars(subtotalCents(items))).toBe(1000);
  });

  it("stays exact across many small lines", () => {
    const items = Array.from({ length: 1000 }, () => ({ quantity: 3, unitPriceCents: toCents(0.07) }));
    expect(subtotalCents(items)).toBe(21_000); // 1000 x 3 x 7c = $210.00
  });
});

describe("formatMoney", () => {
  it("renders cents as currency", () => {
    expect(formatMoney(123_456)).toBe("$1,234.56");
    expect(formatMoney(0)).toBe("$0.00");
  });
});
