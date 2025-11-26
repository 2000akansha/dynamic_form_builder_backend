import mongoose from "mongoose";

const responseHistorySchema = new mongoose.Schema(
  {
    formId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Form",
      required: true,
    },
    submittedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    // user answers stored as dynamic key:value
    responses: {},

    submittedDateTime: {
      type: Date,
      default: Date.now,
    },

    edited: { type: Boolean, default: false },
    editedAt: { type: Date },

    // For update master integration
    updateMasterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "UpdateMaster",
      default: null,
    },
  },
  { timestamps: true }
);

export const ResponseHistory = mongoose.model(
  "ResponseHistory",
  responseHistorySchema
);
