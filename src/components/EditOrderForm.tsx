"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { AddLineButton, LineItemRows, rowsSubtotal, toLineItemPayload, type Row } from "@/components/LineItemRows";
import { ErrorBanner, FieldError, Money } from "@/components/ui";
import type { ApiErrorBody } from "@/lib/api";
import type { OrderJSON } from "@/lib/serialize";
import { AlertCircle, Loader2, Save, Trash2 } from "lucide-react";

export function EditOrderForm({ order }: { order: OrderJSON }) {
  const router = useRouter();
  const locked = order.amountPaid > 0;

  const [customer, setCustomer] = useState(order.customer);
  const [dueDate, setDueDate] = useState(order.dueDate.slice(0, 10));
  const [rows, setRows] = useState<Row[]>(() =>
    order.lineItems.map((item, i) => ({
      key: i,
      description: item.description,
      quantity: String(item.quantity),
      unitPrice: String(item.unitPrice),
    })),
  );

  const [error, setError] = useState<{ message: string; hint?: string } | null>(null);
  const [details, setDetails] = useState<Record<string, string[]>>({});
  const [saving, setSaving] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const subtotal = useMemo(() => rowsSubtotal(rows), [rows]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setDetails({});
    setSaving(true);

    const res = await fetch(`/api/orders/${order.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        customer,
        dueDate,
        // Omitted entirely when locked: sending them unchanged would still be
        // rejected, since the server refuses any line-item edit after a payment.
        ...(locked ? {} : { lineItems: toLineItemPayload(rows) }),
      }),
    });

    if (!res.ok) {
      const { error: err } = (await res.json()) as ApiErrorBody;
      setError({ message: err.message, hint: err.hint });
      setDetails(err.details ?? {});
      setSaving(false);
      return;
    }

    router.push(`/orders/${order.id}`);
    router.refresh();
  }

  async function onDelete() {
    setError(null);
    setDeleting(true);

    const res = await fetch(`/api/orders/${order.id}`, { method: "DELETE" });
    if (!res.ok) {
      const { error: err } = (await res.json()) as ApiErrorBody;
      setError({ message: err.message, hint: err.hint });
      setDeleting(false);
      setConfirmingDelete(false);
      return;
    }

    router.push("/dashboard");
    router.refresh();
  }

  return (
    <div className="space-y-6 w-full">
      <form onSubmit={onSubmit} className="space-y-6">
        {error && <ErrorBanner message={error.message} hint={error.hint} />}

        {/* Customer & Due Date Section */}
        <div className="rounded-xl border border-border bg-surface p-6 shadow-premium">
          <h2 className="mb-4 text-xs font-bold uppercase tracking-wider text-muted">Customer & Due Date</h2>
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="block cursor-pointer">
              <span className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-muted/80">Customer</span>
              <input
                value={customer}
                onChange={(e) => setCustomer(e.target.value)}
                required
                maxLength={200}
                className="w-full rounded-lg border border-border bg-surface px-3.5 py-2 text-sm font-medium outline-none transition-all focus:border-accent focus:ring-2 focus:ring-accent/15"
              />
              <FieldError errors={details.customer} />
            </label>

            <label className="block cursor-pointer">
              <span className="mb-1.5 block text-xs font-bold uppercase tracking-wider text-muted/80">Due date</span>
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
          <p className="mt-3 text-xs text-muted/70 italic">
            Note: Customer name and payment due dates remain editable for the lifecycle of the order.
          </p>
        </div>

        {/* Line Items Section */}
        <div className="rounded-xl border border-border bg-surface p-6 shadow-premium">
          <div className="mb-4 flex items-center justify-between gap-4 border-b border-border pb-3.5">
            <h2 className="text-xs font-bold uppercase tracking-wider text-muted">Invoice Items</h2>
            {!locked && <AddLineButton rows={rows} onChange={setRows} />}
          </div>

          {locked && (
            <div className="mb-5 rounded-lg border border-warning/35 bg-warning-bg px-4 py-3.5 text-sm text-warning shadow-sm">
              <div className="flex gap-2.5">
                <AlertCircle className="h-5 w-5 shrink-0" strokeWidth={2.5} />
                <div>
                  <p className="font-bold">Line Items Frozen</p>
                  <p className="mt-0.5 text-xs opacity-90 leading-relaxed">
                    This invoice is locked because payments totaling <Money value={order.amountPaid} /> have already been received. Line-item edits are blocked to prevent retroactively generating an over-payment error.
                  </p>
                </div>
              </div>
            </div>
          )}

          <LineItemRows rows={rows} onChange={setRows} disabled={locked} />
          <FieldError errors={details.lineItems} />

          <div className="mt-6 flex items-center justify-between border-t border-border pt-5 text-sm">
            <span className="text-sm font-bold text-muted uppercase tracking-wider">Subtotal / Order Total</span>
            <Money value={locked ? order.total : subtotal} className="text-2xl font-extrabold text-accent" />
          </div>
        </div>

        {/* Actions Button Row */}
        <div className="flex items-center gap-4.5 pt-2">
          <button
            type="submit"
            disabled={saving}
            className="rounded-lg bg-accent px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-accent-fg shadow-button transition-all hover:brightness-105 active:scale-[0.98] disabled:opacity-60 cursor-pointer flex items-center gap-2"
          >
            {saving ? (
              <>
                <Loader2 className="animate-spin h-3.5 w-3.5 text-accent-fg" />
                Saving…
              </>
            ) : (
              <>
                <Save className="h-3.5 w-3.5" strokeWidth={2.5} />
                Save changes
              </>
            )}
          </button>
          <Link
            href={`/orders/${order.id}`}
            className="rounded-lg border border-border bg-surface px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-foreground hover:bg-background transition-all active:scale-[0.98] cursor-pointer"
          >
            Cancel
          </Link>
        </div>
      </form>

      {/* Delete Section */}
      <div className="rounded-xl border border-danger/20 bg-surface p-6 shadow-premium">
        <h2 className="text-sm font-bold uppercase tracking-wider text-danger flex items-center gap-2">
          <Trash2 className="h-4.5 w-4.5" strokeWidth={2.5} />
          Delete Invoice
        </h2>
        {locked ? (
          <p className="mt-3 text-xs text-muted leading-relaxed">
            Invoices with recorded payments cannot be deleted to maintain compliance and audit logs. This order currently has a paid total of <span className="font-bold font-mono"><Money value={order.amountPaid} /></span>.
          </p>
        ) : (
          <>
            <p className="mt-3 text-xs text-muted leading-relaxed">
              This invoice has no transactions against it yet, so it can be safely and permanently removed. This action is irreversible.
            </p>
            <div className="mt-5 flex items-center gap-3">
              {confirmingDelete ? (
                <>
                  <button
                    type="button"
                    onClick={onDelete}
                    disabled={deleting}
                    className="rounded-lg bg-danger px-4.5 py-2.5 text-xs font-bold uppercase tracking-wider text-white shadow-sm transition-all hover:brightness-105 active:scale-[0.98] disabled:opacity-60 cursor-pointer flex items-center gap-1.5"
                  >
                    {deleting ? "Deleting…" : "Confirm Delete"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(false)}
                    disabled={deleting}
                    className="rounded-lg border border-border bg-surface px-4 py-2 text-xs font-bold uppercase tracking-wider text-foreground hover:bg-background transition-all active:scale-[0.98] cursor-pointer"
                  >
                    Keep Invoice
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  className="rounded-lg border border-danger/30 text-danger bg-surface px-4.5 py-2.5 text-xs font-bold uppercase tracking-wider transition-all hover:bg-danger-bg active:scale-[0.98] cursor-pointer shadow-sm"
                >
                  Delete invoice
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
