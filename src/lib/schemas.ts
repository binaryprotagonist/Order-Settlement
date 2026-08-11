import { z } from "zod";
import { ORDER_STATUSES } from "@/lib/status";

const money = z
  .number({ message: "Must be a number" })
  .finite("Must be a number")
  .nonnegative("Cannot be negative")
  .max(10_000_000, "Too large");

const isoDate = z
  .string("Required")
  .refine((v) => !Number.isNaN(Date.parse(v)), "Must be a valid date (YYYY-MM-DD)");

export const credentialsSchema = z.object({
  email: z.email("Enter a valid email address").max(255).toLowerCase().trim(),
  password: z
    .string("Required")
    .min(8, "Use at least 8 characters")
    .max(200, "Use at most 200 characters"),
});

export const lineItemSchema = z.object({
  description: z.string("Required").trim().min(1, "Required").max(500, "Too long"),
  quantity: z
    .number("Must be a number")
    .int("Must be a whole number")
    .min(1, "Must be at least 1")
    .max(1_000_000, "Too large"),
  unitPrice: money,
});

export const createOrderSchema = z.object({
  customer: z.string("Required").trim().min(1, "Required").max(200, "Too long"),
  dueDate: isoDate,
  lineItems: z.array(lineItemSchema).min(1, "Add at least one line item"),
});


export const updateOrderSchema = z
  .object({
    customer: z.string().trim().min(1, "Required").max(200, "Too long").optional(),
    dueDate: isoDate.optional(),
    lineItems: z.array(lineItemSchema).min(1, "Add at least one line item").optional(),
  })
  .refine((v) => Object.keys(v).length > 0, "Provide at least one field to update");

export const createPaymentSchema = z.object({
  amount: z
    .number("Must be a number")
    .finite("Must be a number")
    .min(0.01, "Must be at least 0.01")
    .max(10_000_000, "Too large"),
  date: isoDate,
  note: z.string().trim().max(1000, "Too long").optional(),
});

export const listOrdersQuerySchema = z.object({
  status: z.enum(ORDER_STATUSES).optional(),
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
});

export type CreateOrderInput = z.infer<typeof createOrderSchema>;
export type UpdateOrderInput = z.infer<typeof updateOrderSchema>;
export type CreatePaymentInput = z.infer<typeof createPaymentSchema>;
export type CredentialsInput = z.infer<typeof credentialsSchema>;
