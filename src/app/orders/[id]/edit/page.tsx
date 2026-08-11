import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import mongoose from "mongoose";
import { AppShell } from "@/components/AppShell";
import { EditOrderForm } from "@/components/EditOrderForm";
import { PageHeader } from "@/components/ui";
import { getSession } from "@/lib/auth";
import { connectDB } from "@/lib/db";
import { serializeOrder } from "@/lib/serialize";
import { Order } from "@/models/Order";

export const metadata = { title: "Edit order · Orders & Settlements" };
export const dynamic = "force-dynamic";

export default async function EditOrderPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");

  const { id } = await params;
  if (!mongoose.Types.ObjectId.isValid(id)) notFound();

  await connectDB();

  const doc = await Order.findOne({ _id: id, userId: session.userId });
  if (!doc) notFound();

  return (
    <AppShell email={session.email}>
      <Link
        href={`/orders/${id}`}
        className="mb-4 inline-block text-sm text-muted underline-offset-2 hover:underline cursor-pointer"
      >
        ← Back to order
      </Link>
      <PageHeader title="Edit order" subtitle={doc.customer} />
      <EditOrderForm order={serializeOrder(doc)} />
    </AppShell>
  );
}
