"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ErrorBanner } from "@/components/ui";
import type { ApiErrorBody } from "@/lib/api";
import { ChevronRight, Loader2, CheckCircle2 } from "lucide-react";

export function PaymentForm({ orderId, amountDue }: { orderId: string; amountDue: number }) {
  const router = useRouter();
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState("");
  const [error, setError] = useState<{ message: string; hint?: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const settled = amountDue <= 0;

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);

    const res = await fetch(`/api/orders/${orderId}/payments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        amount: Number(amount),
        date,
        ...(note.trim() ? { note: note.trim() } : {}),
      }),
    });

    if (!res.ok) {
      const { error: err } = (await res.json()) as ApiErrorBody;
      setError({ message: err.message, hint: err.hint });
      setSubmitting(false);
      return;
    }

    setAmount("");
    setNote("");
    setSubmitting(false);
    router.refresh(); // re-derive status and balances from the server
  }

  if (settled) {
    return (
      <div className="rounded-xl border border-success/20 bg-success-bg p-4.5 text-center text-sm text-success shadow-sm">
        <CheckCircle2 className="mx-auto h-7 w-7 mb-2" strokeWidth={2} />
        <p className="font-bold">Order Settled</p>
        <p className="mt-1 text-xs opacity-90 leading-relaxed">This order is settled in full. No further payments can be recorded.</p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="space-y-5">
      {error && <ErrorBanner message={error.message} hint={error.hint} />}

      <div className="space-y-4">
        <label className="block cursor-pointer">
          <span className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-muted">Amount</span>
          <div className="relative rounded-lg shadow-sm">
            <span className="absolute inset-y-0 left-0 flex items-center pl-3 text-muted/70 font-semibold text-sm select-none">
              $
            </span>
            <input
              type="number"
              min={0.01}
              max={amountDue}
              step="0.01"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              required
              placeholder="0.00"
              className="tabular w-full rounded-lg border border-border bg-surface pl-7 pr-3 py-2 text-sm font-medium outline-none transition-all focus:border-accent focus:ring-2 focus:ring-accent/15"
            />
          </div>
          <button
            type="button"
            onClick={() => setAmount(String(amountDue))}
            className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-accent hover:text-accent/85 transition-colors cursor-pointer"
          >
            <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.5} />
            Pay remaining balance (${amountDue.toFixed(2)})
          </button>
        </label>

        <label className="block cursor-pointer">
          <span className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-muted">Payment Date</span>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm font-medium outline-none transition-all focus:border-accent focus:ring-2 focus:ring-accent/15"
          />
        </label>

        <label className="block cursor-pointer">
          <span className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-muted">
            Memo / Reference <span className="font-normal text-muted/65 italic">(optional)</span>
          </span>
          <input
            value={note}
            onChange={(e) => setNote(e.target.value)}
            maxLength={1000}
            placeholder="e.g. Wire transfer ID, check number"
            className="w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm outline-none transition-all focus:border-accent focus:ring-2 focus:ring-accent/15"
          />
        </label>
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="w-full rounded-lg bg-accent py-2.5 text-sm font-bold text-accent-fg shadow-button transition-all hover:brightness-105 active:scale-[0.99] disabled:opacity-60 cursor-pointer flex items-center justify-center gap-2"
      >
        {submitting ? (
          <>
            <Loader2 className="animate-spin h-4 w-4 text-accent-fg" />
            Recording…
          </>
        ) : (
          <>
            <CheckCircle2 className="h-4 w-4" strokeWidth={2.5} />
            Record payment
          </>
        )}
      </button>
    </form>
  );
}
