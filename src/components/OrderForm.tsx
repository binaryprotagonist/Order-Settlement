"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import {
  AddLineButton,
  LineItemRows,
  emptyRow,
  rowsSubtotal,
  toLineItemPayload,
  type Row,
} from "@/components/LineItemRows";
import { ErrorBanner, FieldError, Money } from "@/components/ui";
import type { ApiErrorBody } from "@/lib/api";
import { Loader2, CheckCircle2 } from "lucide-react";

function defaultDueDate(): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 7);
  return d.toISOString().slice(0, 10);
}

export function OrderForm() {
  const router = useRouter();
  const [customer, setCustomer] = useState("");
  const [dueDate, setDueDate] = useState(defaultDueDate);
  const [rows, setRows] = useState<Row[]>([emptyRow(0)]);
  const [error, setError] = useState<{ message: string; hint?: string } | null>(null);
  const [details, setDetails] = useState<Record<string, string[]>>({});
  const [submitting, setSubmitting] = useState(false);

  const subtotal = useMemo(() => rowsSubtotal(rows), [rows]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setDetails({});
    setSubmitting(true);

    const res = await fetch("/api/orders", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ customer, dueDate, lineItems: toLineItemPayload(rows) }),
    });

    const body = await res.json();
    
    if (!res.ok) {
      const err = (body as ApiErrorBody).error;
      setError({ message: err.message, hint: err.hint });
      setDetails(err.details ?? {});
      setSubmitting(false);
      return;
    }

    router.push(`/orders/${body.order.id}`);
    router.refresh();
  }

  return (
    <form onSubmit={onSubmit} className="space-y-6 w-full">
      {error && <ErrorBanner message={error.message} hint={error.hint} />}

      <div className="rounded-xl border border-border bg-surface p-6 shadow-premium">
        <h2 className="mb-4 text-xs font-bold uppercase tracking-wider text-muted">Customer & Due Date</h2>
        <div className="grid gap-5 sm:grid-cols-2">
          <label className="block cursor-pointer">
            <span className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-muted/80">Customer Name</span>
            <input
              value={customer}
              onChange={(e) => setCustomer(e.target.value)}
              required
              maxLength={200}
              placeholder="e.g. Stark Industries, Inc."
              className="w-full rounded-lg border border-border bg-surface px-3.5 py-2 text-sm font-medium outline-none transition-all focus:border-accent focus:ring-2 focus:ring-accent/15"
            />
            <FieldError errors={details.customer} />
          </label>

          <label className="block cursor-pointer">
            <span className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-muted/80">Due Date</span>
            <input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              required
              className="w-full rounded-lg border border-border bg-surface px-3.5 py-2 text-sm font-medium outline-none transition-all focus:border-accent focus:ring-2 focus:ring-accent/15"
            />
            <FieldError errors={details.dueDate} />
          </label>
        </div>
      </div>

      <div className="rounded-xl border border-border bg-surface p-6 shadow-premium">
        <div className="mb-4 flex items-center justify-between gap-4 border-b border-border pb-3.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-muted">Invoice Items</h2>
          <AddLineButton rows={rows} onChange={setRows} />
        </div>

        <LineItemRows rows={rows} onChange={setRows} />
        <FieldError errors={details.lineItems} />

        <div className="mt-6 flex items-center justify-between border-t border-border pt-5 text-sm">
          <span className="text-sm font-bold text-muted uppercase tracking-wider">Subtotal / Order Total</span>
          <Money value={subtotal} className="text-2xl font-extrabold text-accent" />
        </div>
      </div>

      <div className="flex items-center gap-4.5 pt-2">
        <button
          type="submit"
          disabled={submitting}
          className="rounded-lg bg-accent px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-accent-fg shadow-button transition-all hover:brightness-105 active:scale-[0.98] disabled:opacity-60 cursor-pointer flex items-center gap-2"
        >
          {submitting ? (
            <>
              <Loader2 className="animate-spin h-3.5 w-3.5 text-accent-fg" />
              Creating…
            </>
          ) : (
            <>
              <CheckCircle2 className="h-4 w-4" strokeWidth={2.5} />
              Create order
            </>
          )}
        </button>
        <Link
          href="/dashboard"
          className="rounded-lg border border-border bg-surface px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-foreground hover:bg-background transition-all active:scale-[0.98] cursor-pointer"
        >
          Cancel
        </Link>
      </div>
    </form>
  );
}
