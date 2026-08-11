import mongoose, { Schema, type Model, type Types } from "mongoose";

export interface LineItemDoc {
  _id: Types.ObjectId;
  description: string;
  quantity: number;
  unitPriceCents: number;
}

export interface OrderDoc {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  customer: string;
  dueDate: Date;
  lineItems: LineItemDoc[];
  subtotalCents: number;
  totalCents: number;
  paidCents: number;
  createdAt: Date;
  updatedAt: Date;
}

const LineItemSchema = new Schema<LineItemDoc>({
  description: { type: String, required: true, trim: true, maxlength: 500 },
  quantity: { type: Number, required: true, min: 1 },
  unitPriceCents: { type: Number, required: true, min: 0 },
});

const OrderSchema = new Schema<OrderDoc>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User", required: true,
      index: true
    },
    customer: {
      type: String,
      required: true,
      trim: true,
      maxlength: 200
    },
    dueDate: {
      type: Date,
      required: true
    },
    lineItems: {
      type: [LineItemSchema],
      required: true,
      validate: [(v: LineItemDoc[]) => v.length > 0, "An order needs at least one line item"],
    },
    subtotalCents: {
      type: Number, required: true,
      min: 0
    },
    totalCents: {
      type: Number, required: true,
      min: 0
    },
    paidCents: {
      type: Number, required: true,
      min: 0, default: 0
    },
  },
  { timestamps: true },
);

OrderSchema.index({ userId: 1, createdAt: -1 });
OrderSchema.index({ userId: 1, dueDate: 1 });

export const Order: Model<OrderDoc> =
  (mongoose.models.Order as Model<OrderDoc>) ?? mongoose.model<OrderDoc>("Order", OrderSchema);
