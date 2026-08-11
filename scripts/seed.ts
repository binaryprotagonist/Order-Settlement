import { config } from "dotenv";
import mongoose from "mongoose";

config({ path: ".env.local", quiet: true });
config({ path: ".env", quiet: true });

import { hashPassword } from "../src/lib/auth";
import { toCents } from "../src/lib/money";
import { buildTotals, parseDueDate } from "../src/lib/orders";
import { Order } from "../src/models/Order";
import { Payment } from "../src/models/Payment";
import { User } from "../src/models/User";

const DEMO_EMAIL = "demo@example.com";
const DEMO_PASSWORD = "demo12345";

function daysFromNow(days: number): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not set — copy .env.example to .env.local first.");

  await mongoose.connect(uri);
  console.log("connected");

  const user = await User.findOneAndUpdate(
    { email: DEMO_EMAIL },
    { email: DEMO_EMAIL, passwordHash: await hashPassword(DEMO_PASSWORD) },
    { upsert: true, returnDocument: "after", setDefaultsOnInsert: true },
  );

  await Promise.all([
    Order.deleteMany({ userId: user._id }),
    Payment.deleteMany({ userId: user._id }),
  ]);

  const seeds = [
    {
      customer: "Acme Corp",
      dueDate: daysFromNow(7),
      lineItems: [{ description: "Consulting retainer", quantity: 2, unitPrice: 500 }],
      payments: [] as Array<{ amount: number; date: string; note?: string }>,
      label: "pending — the sample scenario's starting point ($1,000)",
    },
    {
      customer: "Globex Industries",
      dueDate: daysFromNow(14),
      lineItems: [
        { description: "Implementation", quantity: 1, unitPrice: 2400 },
        { description: "Training seats", quantity: 4, unitPrice: 150 },
      ],
      payments: [{ amount: 1000, date: daysFromNow(-2), note: "Deposit — wire 44821" }],
      label: "partially_paid",
    },
    {
      customer: "Initech LLC",
      dueDate: daysFromNow(21),
      lineItems: [{ description: "Annual licence", quantity: 1, unitPrice: 1200 }],
      payments: [{ amount: 1200, date: daysFromNow(-1), note: "Paid in full by card" }],
      label: "paid",
    },
    {
      customer: "Umbrella Retail",
      dueDate: daysFromNow(-10),
      lineItems: [{ description: "Q1 supply order", quantity: 30, unitPrice: 19.99 }],
      payments: [{ amount: 200, date: daysFromNow(-15), note: "Part payment" }],
      label: "overdue — past due with a balance outstanding",
    },
    {
      customer: "Stark Logistics",
      dueDate: daysFromNow(-5),
      lineItems: [{ description: "Freight settlement", quantity: 1, unitPrice: 875.5 }],
      payments: [{ amount: 875.5, date: daysFromNow(-1), note: "Settled late" }],
      label: "EDGE CASE: was overdue, now paid in full — reports as `paid`, not `overdue`",
    },
  ];

  for (const seed of seeds) {
    const totals = buildTotals(seed.lineItems);
    const order = await Order.create({
      userId: user._id,
      customer: seed.customer,
      dueDate: parseDueDate(seed.dueDate),
      paidCents: 0,
      ...totals,
    });

    for (const p of seed.payments) {
      const amountCents = toCents(p.amount);
      await Order.updateOne({ _id: order._id }, { $inc: { paidCents: amountCents } });
      await Payment.create({
        orderId: order._id,
        userId: user._id,
        amountCents,
        paidAt: new Date(p.date),
        ...(p.note ? { note: p.note } : {}),
      });
    }

    console.log(`  ${seed.customer.padEnd(20)} ${seed.label}`);
  }

  console.log(`\nSeeded ${seeds.length} orders.`);
  console.log(`Sign in with  ${DEMO_EMAIL}  /  ${DEMO_PASSWORD}`);

  await mongoose.disconnect();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
