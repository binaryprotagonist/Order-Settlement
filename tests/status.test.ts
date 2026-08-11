import { describe, expect, it } from "vitest";
import { amountDueCents, deriveStatus, isPastDue } from "@/lib/status";
import { toCents } from "@/lib/money";

const NOW = new Date("2026-03-15T12:00:00Z");
const FUTURE = new Date("2026-03-22T00:00:00Z");
const PAST = new Date("2026-03-01T00:00:00Z");

const total = toCents(1000);

describe("deriveStatus", () => {
  it("is pending when nothing has been paid and the due date is ahead", () => {
    expect(deriveStatus({ totalCents: total, paidCents: 0, dueDate: FUTURE, now: NOW })).toBe(
      "pending",
    );
  });

  it("is partially_paid when some but not all of the total is covered", () => {
    expect(
      deriveStatus({ totalCents: total, paidCents: toCents(400), dueDate: FUTURE, now: NOW }),
    ).toBe("partially_paid");
  });

  it("is paid when payments exactly cover the total", () => {
    expect(deriveStatus({ totalCents: total, paidCents: total, dueDate: FUTURE, now: NOW })).toBe(
      "paid",
    );
  });

  it("is overdue when the due date has passed and money is still outstanding", () => {
    expect(deriveStatus({ totalCents: total, paidCents: 0, dueDate: PAST, now: NOW })).toBe(
      "overdue",
    );
  });

  it("reports overdue rather than partially_paid for a late, part-paid order", () => {
    // Both rules match; lateness is the more urgent fact for the user.
    expect(
      deriveStatus({ totalCents: total, paidCents: toCents(400), dueDate: PAST, now: NOW }),
    ).toBe("overdue");
  });

  it("EDGE CASE: an order settled after its due date is paid, not overdue", () => {
    // The assignment calls this one out explicitly.
    expect(deriveStatus({ totalCents: total, paidCents: total, dueDate: PAST, now: NOW })).toBe(
      "paid",
    );
  });

  it("is not overdue on the due date itself, only after it", () => {
    const dueToday = new Date("2026-03-15T00:00:00Z");
    expect(deriveStatus({ totalCents: total, paidCents: 0, dueDate: dueToday, now: NOW })).toBe(
      "pending",
    );

    const nextDay = new Date("2026-03-16T00:00:00Z");
    expect(
      deriveStatus({ totalCents: total, paidCents: 0, dueDate: dueToday, now: nextDay }),
    ).toBe("overdue");
  });

  it("treats a zero-total order as settled", () => {
    expect(deriveStatus({ totalCents: 0, paidCents: 0, dueDate: PAST, now: NOW })).toBe("paid");
  });
});

describe("status transitions across the sample scenario", () => {
  it("walks pending -> partially_paid -> paid as payments land", () => {
    const at = (paid: number) =>
      deriveStatus({ totalCents: total, paidCents: paid, dueDate: FUTURE, now: NOW });

    let paid = 0;
    expect(at(paid)).toBe("pending");

    paid += toCents(400);
    expect(at(paid)).toBe("partially_paid");
    expect(amountDueCents(total, paid)).toBe(toCents(600));

    paid += toCents(600);
    expect(at(paid)).toBe("paid");
    expect(amountDueCents(total, paid)).toBe(0);
  });

  it("never reports a negative amount due", () => {
    expect(amountDueCents(total, toCents(1500))).toBe(0);
  });
});

describe("isPastDue", () => {
  it("uses the end of the due day as the boundary", () => {
    const due = new Date("2026-03-15T00:00:00Z");
    expect(isPastDue(due, new Date("2026-03-15T23:59:59Z"))).toBe(false);
    expect(isPastDue(due, new Date("2026-03-16T00:00:00Z"))).toBe(true);
  });
});
