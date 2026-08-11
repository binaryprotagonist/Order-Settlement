import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import mongoose from "mongoose";
import { AppShell } from "@/components/AppShell";
import { PaymentForm } from "@/components/PaymentForm";
import { Card, DateText, Money, PageHeader, StatusBadge } from "@/components/ui";
import { getSession } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { serializeOrder, serializePayment } from "@/lib/serialize";
import { Order } from "@/models/Order";
import { Payment } from "@/models/Payment";
import { ArrowLeft, Edit3, CircleDollarSign } from "lucide-react";

export const dynamic = "force-dynamic";

export default async function OrderDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");

  const { id } = await params;
  if (!mongoose.Types.ObjectId.isValid(id)) notFound();

  await connectDB();

  const doc = await Order.findOne({ _id: id, userId: session.userId });
  if (!doc) notFound();

  const order = serializeOrder(doc);
  const payments = (await Payment.find({ orderId: doc._id }).sort({ paidAt: 1, createdAt: 1 })).map(
    serializePayment,
  );

  return (
    <AppShell email={session.email}>
      <Link
        href="/dashboard"
        className="mb-5 inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-muted hover:text-foreground cursor-pointer transition-colors"
      >
        <ArrowLeft className="h-4.5 w-4.5" strokeWidth={2.5} />
        Back to orders
      </Link>

      <PageHeader
        title={order.customer}
        subtitle={`Invoice Due Date: ${new Date(order.dueDate).toLocaleDateString("en-US", {
          year: "numeric",
          month: "long",
          day: "numeric",
          timeZone: "UTC",
        })}`}
        action={
          <div className="flex items-center gap-2.5 shrink-0">
            <StatusBadge status={order.status} />
            <Link
              href={`/orders/${order.id}/edit`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-4 text-xs font-bold uppercase tracking-wider text-foreground hover:bg-background transition-all active:scale-[0.98] shadow-sm hover:border-muted/30 cursor-pointer whitespace-nowrap h-8"
            >
              <Edit3 className="h-3.5 w-3.5" strokeWidth={2.5} />
              Edit Details
            </Link>
          </div>
        }
      />

      {/* Financial Status Banner cards */}
      <div className="mb-8 grid gap-5 sm:grid-cols-3">
        <Stat label="Total Invoice Value" value={order.total} borderClass="border-l-accent" />
        <Stat label="Total Amount Paid" value={order.amountPaid} muted borderClass="border-l-success" />
        <Stat label="Remaining Balance Due" value={order.amountDue} emphasis borderClass="border-l-danger" />
      </div>

      <div className="grid gap-8 lg:grid-cols-[1.5fr_1fr] lg:items-start">
        {/* Left Column: Details & Payments */}
        <div className="space-y-8 animate-fade-in">
          {/* Line Items Card */}
          <Card className="overflow-hidden border border-border/80">
            <h2 className="border-b border-border bg-surface/50 px-6 py-4.5 text-sm font-bold uppercase tracking-wider text-foreground">
              Billing Line Items
            </h2>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="border-b border-border bg-surface/20 text-xs font-bold uppercase tracking-wider text-muted">
                  <tr>
                    <th scope="col" className="px-6 py-3.5">Item Description</th>
                    <th scope="col" className="px-6 py-3.5 text-right">Qty</th>
                    <th scope="col" className="px-6 py-3.5 text-right hidden sm:table-cell">Unit Price</th>
                    <th scope="col" className="px-6 py-3.5 text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60 bg-surface">
                  {order.lineItems.map((item) => (
                    <tr key={item.id} className="hover:bg-background/20 transition-colors">
                      <td className="px-6 py-4 font-medium text-foreground">{item.description}</td>
                      <td className="tabular font-mono px-6 py-4 text-right text-muted">{item.quantity}</td>
                      <td className="px-6 py-4 text-right font-mono text-muted hidden sm:table-cell">
                        <Money value={item.unitPrice} />
                      </td>
                      <td className="px-6 py-4 text-right font-semibold font-mono text-foreground">
                        <Money value={item.lineTotal} />
                      </td>
                    </tr>
                  ))}
                </tbody>
                <tfoot className="border-t-2 border-border bg-surface/40 font-semibold">
                  {/* Mobile Footer */}
                  <tr className="sm:hidden">
                    <td colSpan={2} className="px-6 py-4.5 text-right text-muted">Subtotal</td>
                    <td className="px-6 py-4.5 text-right font-mono text-muted">
                      <Money value={order.subtotal} />
                    </td>
                  </tr>
                  <tr className="border-t border-border/60 sm:hidden">
                    <td colSpan={2} className="px-6 py-4.5 text-right text-foreground">Total Invoiced</td>
                    <td className="px-6 py-4.5 text-right text-base font-bold font-mono text-accent">
                      <Money value={order.total} />
                    </td>
                  </tr>
                  {/* Desktop Footer */}
                  <tr className="hidden sm:table-row">
                    <td colSpan={3} className="px-6 py-4.5 text-right text-muted">Subtotal</td>
                    <td className="px-6 py-4.5 text-right font-mono text-muted">
                      <Money value={order.subtotal} />
                    </td>
                  </tr>
                  <tr className="border-t border-border/60 hidden sm:table-row">
                    <td colSpan={3} className="px-6 py-4.5 text-right text-foreground">Total Invoiced Amount</td>
                    <td className="px-6 py-4.5 text-right text-base font-bold font-mono text-accent">
                      <Money value={order.total} />
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </Card>

          {/* Payment History Card with Timeline UI */}
          <Card className="overflow-hidden border border-border/80">
            <h2 className="border-b border-border bg-surface/50 px-6 py-4.5 text-sm font-bold uppercase tracking-wider text-foreground flex items-center justify-between">
              <span>Receipt History</span>
              <span className="rounded-full bg-border px-2.5 py-0.5 text-xs font-semibold text-muted">
                {payments.length} Transaction{payments.length === 1 ? "" : "s"}
              </span>
            </h2>
            {payments.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-10 px-6 text-center text-muted">
                <CircleDollarSign className="h-8 w-8 mb-2 opacity-50" strokeWidth={2} />
                <p className="text-sm font-medium">No transactions recorded yet.</p>
              </div>
            ) : (
              <div className="p-6">
                <div className="relative border-l-2 border-border pl-6 ml-2 space-y-6">
                  {payments.map((p, idx) => (
                    <div key={p.id} className="relative group">
                      {/* Timeline dot */}
                      <span className="absolute -left-[31px] top-1 flex h-4 w-4 items-center justify-center rounded-full border border-border bg-surface shadow-sm transition-colors group-hover:border-accent">
                        <span className="h-1.5 w-1.5 rounded-full bg-success" />
                      </span>
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 rounded-xl border border-border/60 bg-background/30 p-4 transition-all hover:bg-background/80 hover:shadow-sm">
                        <div>
                          <p className="text-sm font-bold text-foreground">
                            Payment Received
                          </p>
                          <p className="mt-1 text-xs text-muted">
                            Settled on <DateText value={p.date} />
                          </p>
                          {p.note && (
                            <div className="mt-2 rounded bg-surface border border-border/40 px-2.5 py-1 text-xs text-muted/90 italic inline-block max-w-full break-words">
                              Note: {p.note}
                            </div>
                          )}
                        </div>
                        <div className="text-right sm:text-right">
                          <span className="text-sm font-extrabold text-success font-mono">
                            + <Money value={p.amount} />
                          </span>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>
        </div>

        {/* Right Column: Sidebar Action Card */}
        <div className="space-y-6 lg:sticky lg:top-24">
          <Card className="p-6 border border-border/80 shadow-premium">
            <h2 className="mb-1 text-base font-bold uppercase tracking-wider text-foreground">Record Payment</h2>
            <p className="mb-5 text-xs text-muted">Submit client funds to reduce outstanding invoice totals.</p>
            <PaymentForm orderId={order.id} amountDue={order.amountDue} />
          </Card>
        </div>
      </div>
    </AppShell>
  );
}

function Stat({
  label,
  value,
  muted,
  emphasis,
  borderClass = "",
}: {
  label: string;
  value: number;
  muted?: boolean;
  emphasis?: boolean;
  borderClass?: string;
}) {
  return (
    <Card className={`p-5 border-l-4 ${borderClass} relative overflow-hidden transition-all hover:shadow-premium`}>
      <p className="text-xs font-bold uppercase tracking-wider text-muted">{label}</p>
      <p
        className={`mt-2 text-2xl font-bold tracking-tight sm:text-3xl font-mono ${
          muted ? "text-muted/80" : ""
        } ${emphasis && value > 0 ? "text-danger" : ""} ${!emphasis && !muted ? "text-foreground" : ""}`}
      >
        <Money value={value} />
      </p>
    </Card>
  );
}
