import mongoose from "mongoose";

const PaymentOrderSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    orderId: { type: String },
    paymentReferenceId: { type: String },
    amount: { type: Number, required: true },
    usage: {
      type: String,
      enum: ["single_use", "multiple_use"],
      default: "single_use",
    },
    qrCodeUrl: { type: String },
    qrCodeId: { type: String },
    entity: { type: String },
    currency: { type: String, default: "INR" },
    status: { type: String, enum: ["pending", "captured", "failed"] },
    attempts: { type: Number, default: 0 },
    propertyBookingDetailsId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "property_booking_details",
    },

    reqBody: { type: mongoose.Schema.Types.Mixed },
    description: { type: String },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date },
  },
  { optimisticConcurrency: true }
);

export const razopayRequest = mongoose.model(
  "RazorpayRequest",
  PaymentOrderSchema
);

const PaymentSchema = new mongoose.Schema(
  {
    paymentId: { type: String, required: true, unique: true },
    orderId: { type: String },
    qrCodeId: { type: String },
    paymentReferenceId: { type: String },
    paymentBy: {
      type: String,
      enum: ["user", "admin", "system"],
    },
    tenantId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "TenantRegistration",
    },
    unitId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Unit",
    },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    billId: { type: mongoose.Schema.Types.ObjectId, ref: "Billing" },
    amount: { type: Number, required: true },
    currency: { type: String, default: "INR" },
    status: {
      type: String,
      enum: ["pending", "captured", "failed", "refunded"],
      default: "pending",
    },
    paymentMode: {
      type: String,
    },
    reqBody: { type: mongoose.Schema.Types.Mixed },
    responseBody: { type: mongoose.Schema.Types.Mixed },
    email: { type: String },
    contact: { type: String },
    isRefunded: { type: Boolean, default: false },
    refundAmount: { type: Number, default: 0 },
    refundDate: { type: Date },
  },
  { timestamps: true },
  { optimisticConcurrency: true }
);

export const razopayPayment = mongoose.model("RazorpayPayment", PaymentSchema);
