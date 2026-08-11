import Link from "next/link";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { ButtonLink, Card, DateText, EmptyState, Money, PageHeader, StatusBadge } from "@/components/ui";
import { getSession } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { statusFilter } from "@/lib/orders";
import { serializeOrder } from "@/lib/serialize";
import { isOrderStatus, ORDER_STATUSES, STATUS_LABELS, type OrderStatus } from "@/lib/status";
import { Order, type OrderDoc } from "@/models/Order";
import type { QueryFilter } from "mongoose";
import { Plus, FileText, ShieldCheck, AlertCircle } from "lucide-react";

export const metadata = { title: "Dashboard · Orders & Settlements" };
export const dynamic = "force-dynamic";

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ status?: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/login");

  const { status: statusParam } = await searchParams;
  const active: OrderStatus | null = isOrderStatus(statusParam) ? statusParam : null;

  await connectDB();

  const base: QueryFilter<OrderDoc> = { userId: session.userId };
  const filter = active ? { ...base, ...statusFilter(active) } : base;

  // Fetch all user orders for complete metrics calculation
  const [allDocs, docs, counts] = await Promise.all([
    Order.find(base),
    Order.find(filter).sort({ createdAt: -1 }).limit(200),
    Promise.all(
      ORDER_STATUSES.map((s) => Order.countDocuments({ ...base, ...statusFilter(s) })),
    ),
  ]);

  const orders = docs.map((doc) => serializeOrder(doc));
  const totalCount = counts.reduce((a, b) => a + b, 0);

  // Compute metrics in dollars
  const allOrders = allDocs.map((doc) => serializeOrder(doc));
  const totalInvoiced = allOrders.reduce((sum, o) => sum + o.total, 0);
  const totalCollected = allOrders.reduce((sum, o) => sum + o.amountPaid, 0);
  const totalOutstanding = allOrders.reduce((sum, o) => sum + o.amountDue, 0);
  const collectionRate = totalInvoiced > 0 ? (totalCollected / totalInvoiced) * 100 : 0;

  return (
    <AppShell email={session.email}>
      <PageHeader
        title="Dashboard"
        subtitle="Manage client orders, track payments, and analyze real-time collections."
        action={
          <ButtonLink href="/orders/new">
            <Plus className="h-4 w-4" strokeWidth={2.5} />
            New order
          </ButtonLink>
        }
      />

      {/* Enterprise Executive Stats Dashboard */}
      <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="p-4 border-l-4 border-l-accent relative overflow-hidden transition-all hover:translate-y-[-2px] hover:shadow-premium">
          <p className="text-[10px] font-bold uppercase tracking-wider text-muted">Total Invoiced</p>
          <p className="mt-1 text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
            {formatUsd(totalInvoiced)}
          </p>
        </Card>

        <Card className="p-4 border-l-4 border-l-success relative overflow-hidden transition-all hover:translate-y-[-2px] hover:shadow-premium">
          <p className="text-[10px] font-bold uppercase tracking-wider text-muted">Total Collected</p>
          <p className="mt-1 text-xl font-extrabold tracking-tight text-success sm:text-2xl">
            {formatUsd(totalCollected)}
          </p>
        </Card>

        <Card className="p-4 border-l-4 border-l-danger relative overflow-hidden transition-all hover:translate-y-[-2px] hover:shadow-premium">
          <p className="text-[10px] font-bold uppercase tracking-wider text-muted">Outstanding Balance</p>
          <p className="mt-1 text-xl font-extrabold tracking-tight text-danger sm:text-2xl">
            {formatUsd(totalOutstanding)}
          </p>
        </Card>

        <Card className="p-4 border-l-4 border-l-warning relative overflow-hidden transition-all hover:translate-y-[-2px] hover:shadow-premium">
          <p className="text-[10px] font-bold uppercase tracking-wider text-muted">Collection Rate</p>
          <div className="mt-1 flex items-baseline gap-2">
            <span className="text-xl font-extrabold tracking-tight text-foreground sm:text-2xl">
              {collectionRate.toFixed(1)}%
            </span>
          </div>
          <div className="mt-2.5 w-full bg-border/40 rounded-full h-1.5">
            <div
              className="bg-warning h-1.5 rounded-full transition-all duration-500"
              style={{ width: `${Math.min(100, collectionRate)}%` }}
            />
          </div>
        </Card>
      </div>

      {/* Filter Tabs & Navigation */}
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <nav aria-label="Filter by status" className="flex flex-wrap gap-2">
          <FilterTab href="/dashboard" label="All Orders" count={totalCount} active={!active} />
          {ORDER_STATUSES.map((s, i) => (
            <FilterTab
              key={s}
              href={`/dashboard?status=${s}`}
              label={STATUS_LABELS[s]}
              count={counts[i]}
              active={active === s}
            />
          ))}
        </nav>
        <span className="text-xs font-semibold text-muted uppercase tracking-wider tabular">
          Showing {orders.length} of {active ? counts[ORDER_STATUSES.indexOf(active)] : totalCount} items
        </span>
      </div>

      {/* Orders Table Panel */}
      <Card className="overflow-hidden border border-border/80 shadow-premium">
        {orders.length === 0 ? (
          <EmptyState
            title={active ? `No ${STATUS_LABELS[active].toLowerCase()} orders` : "No orders yet"}
            body={
              active
                ? "There are currently no orders under this status category."
                : "Create your first customer order to start tracking settlements."
            }
            cta={!active && (
              <ButtonLink href="/orders/new">
                <Plus className="h-4 w-4" strokeWidth={2.5} />
                Create Order
              </ButtonLink>
            )}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="border-b border-border bg-surface/50 text-xs font-semibold uppercase tracking-wider text-muted">
                <tr>
                  <th scope="col" className="px-6 py-4 font-bold">Customer / Client</th>
                  <th scope="col" className="px-6 py-4 font-bold">Status</th>
                  <th scope="col" className="px-6 py-4 text-right font-bold">Total Bill</th>
                  <th scope="col" className="px-6 py-4 text-right font-bold hidden sm:table-cell">Paid To Date</th>
                  <th scope="col" className="px-6 py-4 text-right font-bold">Outstanding</th>
                  <th scope="col" className="px-6 py-4 font-bold hidden md:table-cell">Due Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60 bg-surface">
                {orders.map((order) => (
                  <tr key={order.id} className="transition-all hover:bg-background/40 group">
                    <td className="px-6 py-4.5">
                      <Link
                        href={`/orders/${order.id}`}
                        title={order.customer}
                        className="font-semibold text-foreground underline-offset-3 hover:text-accent hover:underline cursor-pointer transition-colors block truncate max-w-[220px]"
                      >
                        {order.customer}
                      </Link>
                    </td>
                    <td className="px-6 py-4.5">
                      <StatusBadge status={order.status} />
                    </td>
                    <td className="px-6 py-4.5 text-right font-mono">
                      <Money value={order.total} className="text-foreground" />
                    </td>
                    <td className="px-6 py-4.5 text-right font-mono hidden sm:table-cell">
                      <Money value={order.amountPaid} className="text-muted/80" />
                    </td>
                    <td className="px-6 py-4.5 text-right font-semibold font-mono">
                      <Money
                        value={order.amountDue}
                        className={order.amountDue > 0 ? "text-foreground" : "text-success"}
                      />
                    </td>
                    <td className="px-6 py-4.5 text-muted hidden md:table-cell">
                      <DateText value={order.dueDate} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </AppShell>
  );
}

function FilterTab({
  href,
  label,
  count,
  active,
}: {
  href: string;
  label: string;
  count: number;
  active: boolean;
}) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-bold uppercase tracking-wider transition-all cursor-pointer shadow-sm active:scale-[0.98] ${
        active
          ? "border-accent bg-accent text-accent-fg"
          : "border-border bg-surface text-muted hover:bg-background hover:text-foreground"
      }`}
    >
      {label}
      <span
        className={`inline-flex h-5 items-center justify-center rounded-full px-2 text-[10px] font-extrabold ${
          active ? "bg-accent-fg/20 text-accent-fg" : "bg-border/80 text-muted"
        }`}
      >
        {count}
      </span>
    </Link>
  );
}

function formatUsd(value: number): string {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(value);
}
