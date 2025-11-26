import mongoose from "mongoose";

const formSchema = new mongoose.Schema(
  {
    title: { type: String, required: true },
    description: { type: String },

    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    maxFieldsAllowed: { type: Number, default: 50 }, // your requirement
    allowMultipleSubmission: { type: Boolean, default: false }, // 1-time or multi-time filling

    version: { type: Number, default: 1 },
    published: { type: Boolean, default: true },
    assignedTo: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    requireLogin: { type: Boolean, default: false },

    isDeleted: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const Form = mongoose.model("Form", formSchema);
