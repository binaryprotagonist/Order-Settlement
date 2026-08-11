
export const MAX_CENTS = 1_000_000_000_00; // $1B ceiling, guards absurd input

// Parse a user-supplied dollar amount into integer cents. Throws on bad input. 
export function toCents(dollars: unknown): number {
  const n = typeof dollars === "string" ? Number(dollars) : dollars;
  if (typeof n !== "number" || !Number.isFinite(n)) {
    throw new Error("Amount must be a number");
  }
  // Round half-up on the cent to absorb representation error (1.005 -> 101).
  const cents = Math.round((n + Number.EPSILON) * 100);
  if (!Number.isSafeInteger(cents)) throw new Error("Amount is out of range");
  return cents;
}

// Integer cents -> dollars as a number, safe for JSON. 
export function toDollars(cents: number): number {
  return Math.round(cents) / 100;
}

// Integer cents -> display string, e.g. 123456 -> "$1,234.56". 
export function formatMoney(cents: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(toDollars(cents));
}

// Line total for a single item. Both inputs are integers. 
export function lineTotalCents(quantity: number, unitPriceCents: number): number {
  return quantity * unitPriceCents;
}

// Subtotal across line items. 
export function subtotalCents(
  items: ReadonlyArray<{ quantity: number; unitPriceCents: number }>,
): number {
  return items.reduce((sum, i) => sum + lineTotalCents(i.quantity, i.unitPriceCents), 0);
}
