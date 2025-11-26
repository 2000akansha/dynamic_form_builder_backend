import mongoose from "mongoose";

const property_rule_master_Schema = new mongoose.Schema(
  {
    reservationPeriod: {
      type: String,
      required: true,
    },
    bookingWindow: {
      type: String,
    },
    stayDuration: {
      type: String,
      required: true,
    },

    taxPercentage: {
      type: Number,
    },
    cancelWindow: {
      type: String,
      required: true,
    },

    status: {
      type: String,
      enum: ["0", "1"],
      default: "0",
    },
    updateMasterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "UpdateMaster",
      default: null,
    },

    isDeleted: {
      type: String,
      enum: ["0", "1"],
      default: "0",
    },
    deletedAt: {
      type: Date,
    },
  },
  { timestamps: true }
);

const property_rule_master = mongoose.model(
  "property_rule_master",
  property_rule_master_Schema
);
export default property_rule_master;
