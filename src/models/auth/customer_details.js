import mongoose from "mongoose";
import { type } from "os";
const customer_details_Schema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
    },
    customerType: {
      type: String,
      enum: ["0", "1"],
      required: true, // 0 - Individual, 1 - Business
    },
    email: {
      type: String,
    },

    customerRole: {
      type: String,
      default: "2",
    },

    phoneNumber: {
      type: String,
    },
    bankAccountNumber: {
      type: String,
    },
    ifscCode: {
      type: String,
    },
    bankName: {
      type: String,
    },
    accountHolderName: {
      type: String,
    },
    GSTNumber: {
      type: String,
    },
    businessName: {
      type: String,
    },

    updateMasterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "UpdateMaster",
      default: null,
    },

    refreshToken: [
      {
        token: { type: String, required: true },
        expiresAt: { type: Date, required: true },
        createdAt: { type: Date, default: Date.now },
      },
    ],

    currentSessionId: {
      type: String,
    },
    status: {
      type: String,
      enum: ["0", "1"],
      default: "0",
    },
    isDeleted: {
      type: String,
      enum: ["0", "1"],
      default: "0",
    },
  },
  { timestamps: true }
);

const customer_details = mongoose.model(
  "customer_details",
  customer_details_Schema
);

export default customer_details;
