import mongoose from "mongoose";

const FailedLoginSchema = new mongoose.Schema({
  mobileNumber: { type: String, required: true, unique: true },
  attempts: { type: Number, default: 0 },
  lastAttempt: { type: Date, default: Date.now },
  blockedUntil: { type: Date, default: null },
});

export const FailedLogin = mongoose.model("FailedLogin", FailedLoginSchema);

export default FailedLogin;
