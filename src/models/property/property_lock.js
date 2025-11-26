import mongoose from "mongoose";

const PropertyBookingLockSchema = new mongoose.Schema({
  propertyId: { type: mongoose.Schema.Types.ObjectId, required: true },
  bookedOnDate: { type: String, required: true }, // store as string like "2025-10-10"
  lockedBy: { type: mongoose.Schema.Types.ObjectId, required: true },
  lockedAt: { type: Date, default: Date.now },
});

// Unique lock per property/date
PropertyBookingLockSchema.index(
  { propertyId: 1, bookedOnDate: 1 },
  { unique: true }
);

const PropertyBookingLock = mongoose.model(
  "PropertyBookingLock",
  PropertyBookingLockSchema
);

export default PropertyBookingLock;
