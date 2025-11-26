import mongoose from "mongoose";

const property_booking_payment_details_schema = new mongoose.Schema(
  {
    propertyBookingDetailsId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "property_booking_details",
      required: true,
    },
    orderId: {
      type: String,
    },
    paymentGatewayTxnId: {
      type: String,
    },
    paymentAmount: {
      type: Number,
      required: true,
    },
    paymentStatus: {
      type: String,
      enum: ["paid", "failed", "refunded", "pending"],
      default: "pending",
    },
    paymentMode: {
      type: String,
      default: "",
    },
    paymentDateTime: {
      type: Date,
    },
    transactionReference: {
      type: String,
      default: "",
    },
    refundAmount: {
      type: Number,
      default: 0,
    },
    refundDate: {
      type: Date,
      default: null,
    },
    amountToBeRefunded: {
      type: Number,
      default: 0,
    },
    amount_to_be_refunded_after_round_off: {
      type: Number,
      default: 0,
    },
    cancellationAmountCharge: {
      type: Number,
      default: 0,
    },
    refundReference: {
      type: String,
    },
    paymentRemarks: {
      type: String,
      default: "",
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "UserDetail",
      required: true,
    },
  },
  { timestamps: true },
  { optimisticConcurrency: true }
);

const property_booking_payment_details = mongoose.model(
  "property_booking_payment_details",
  property_booking_payment_details_schema
);
export default property_booking_payment_details;
