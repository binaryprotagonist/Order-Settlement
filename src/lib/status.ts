
export const ORDER_STATUSES = ["pending", "partially_paid", "paid", "overdue"] as const;

export type OrderStatus = (typeof ORDER_STATUSES)[number];

export function isOrderStatus(v: unknown): v is OrderStatus {
  return typeof v === "string" && (ORDER_STATUSES as readonly string[]).includes(v);
}

export interface StatusInput {
  totalCents: number;
  paidCents: number;
  dueDate: Date;
  now?: Date;
}


export function deriveStatus({
  totalCents,
  paidCents,
  dueDate,
  now = new Date(),
}: StatusInput): OrderStatus {
  if (totalCents <= 0 || paidCents >= totalCents) return "paid";
  if (isPastDue(dueDate, now)) return "overdue";
  if (paidCents > 0) return "partially_paid";
  return "pending";
}

export function isPastDue(dueDate: Date, now: Date): boolean {
  const endOfDueDay = Date.UTC(
    dueDate.getUTCFullYear(),
    dueDate.getUTCMonth(),
    dueDate.getUTCDate() + 1,
  );
  return now.getTime() >= endOfDueDay;
}

export function amountDueCents(totalCents: number, paidCents: number): number {
  return Math.max(0, totalCents - paidCents);
}

export const STATUS_LABELS: Record<OrderStatus, string> = {
  pending: "Pending",
  partially_paid: "Partially paid",
  paid: "Paid",
  overdue: "Overdue",
};
