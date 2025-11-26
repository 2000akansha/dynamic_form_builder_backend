import mongoose from "mongoose";

const OTP = new mongoose.Schema({
  otp: {
    type: String,
    required: true,
  },
  contactType: {
    type: String,
    enum: ["email", "phone"],
    required: true,
  },
  contactValue: {
    type: String,
    required: true,
  },
  statusLogs: [
    {
      status: { type: String, enum: ["unused", "used", "expired"] },
      updatedAt: { type: Date },
    },
  ],
  phoneNumber: {
    type: String,
  },
  purpose: {
    type: String,
  },
  expiresAt: {
    type: Date,
    required: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  attempts: {
    type: Number,
    default: 0,
  },
});

const OTPModel = mongoose.model("OTP", OTP);
export default OTPModel;
