import mongoose from "mongoose";

const prop_purpose_schema = new mongoose.Schema(
  {
    purpose: {
      type: String,
    },
    purposePrice: {
      type: Number,
    },
    propertyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "property_creation",
      default: null,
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

const prop_purpose = mongoose.model("prop_purpose", prop_purpose_schema);
export default prop_purpose;
