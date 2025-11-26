import mongoose from "mongoose";

const formSubmissionSchema = new mongoose.Schema({
  formId: { type: mongoose.Schema.Types.ObjectId, ref: "Form", required: true },
  answers: { type: Object, required: true },
  submittedAt: { type: Date, default: Date.now },
  ip: { type: String },
  version: { type: Number, default: 1 },
  submittedBy: {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    name: { type: String },
    email: { type: String },
  },
});

export default mongoose.model("FormSubmission", formSubmissionSchema);
