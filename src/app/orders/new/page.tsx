import { redirect } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { OrderForm } from "@/components/OrderForm";
import { PageHeader } from "@/components/ui";
import { getSession } from "@/lib/auth";

export const metadata = { title: "New order · Orders & Settlements" };

export default async function NewOrderPage() {
  const session = await getSession();
  if (!session) redirect("/login");

  return (
    <AppShell email={session.email}>
      <PageHeader
        title="New order"
        subtitle="The order total is the sum of every line item; payments are recorded afterwards."
      />
      <OrderForm />
    </AppShell>
  );
}
