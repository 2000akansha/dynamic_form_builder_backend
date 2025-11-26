import mongoose from "mongoose";

const orderSchema = new mongoose.Schema(
  {
    billId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Bill", // or whatever your bill/booking collection/model name is
      required: true,
    },
    orderId: {
      type: String,
      required: true, // Razorpay order ID
      unique: true,
    },
    amount: {
      type: Number,
      required: true,
    },
    currency: {
      type: String,
      default: "INR",
      required: true,
    },
    status: {
      type: String,
      enum: ["created", "paid", "failed", "cancelled"],
      default: "created",
    },
  },
  { timestamps: true } // adds createdAt and updatedAt automatically
);

const Order = mongoose.model("Order", orderSchema);

export default Order;
