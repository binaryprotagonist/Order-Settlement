import mongoose, { Schema, type Model, type Types } from "mongoose";

export interface PaymentDoc {
  _id: Types.ObjectId;
  orderId: Types.ObjectId;
  userId: Types.ObjectId;
  amountCents: number;
  paidAt: Date;
  note?: string;
  createdAt: Date;
  updatedAt: Date;
}

const PaymentSchema = new Schema<PaymentDoc>(
  {
    orderId: {
      type: Schema.Types.ObjectId,
      ref: "Order", required: true,
      index: true
    },
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true
    },
    amountCents: {
      type: Number,
      required: true,
      min: 1
    },
    paidAt: {
      type: Date,
      required: true
    },
    note: {
      type: String,
      trim: true,
      maxlength: 1000
    },
  },
  { timestamps: true },
);

PaymentSchema.index({ orderId: 1, paidAt: 1 });

export const Payment: Model<PaymentDoc> =
  (mongoose.models.Payment as Model<PaymentDoc>) ??
  mongoose.model<PaymentDoc>("Payment", PaymentSchema);
