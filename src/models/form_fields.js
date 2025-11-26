import mongoose from "mongoose";

const formFieldSchema = new mongoose.Schema(
  {
    formId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Form",
      required: true,
    },

    fieldLabel: { type: String, required: true },
    fieldName: { type: String, required: true }, // unique within form
    isMandatory: { type: Boolean, default: false },

    answerType: {
      type: String,
      enum: [
        "text",
        "textarea",
        "number",
        "email",
        "date",
        "checkbox",
        "radio",
        "select",
        // New file/image types
        "image", // single image
        "images", // multiple images
      ],
      required: true,
    },

    maxLength: { type: Number }, // based on your requirement

    order: { type: Number, default: 0 }, // display order

    options: [{ type: String }], // for select/radio/checkbox
    validation: {
      min: { type: Number },
      max: { type: Number },
      regex: { type: String },
    },
    // Optional file constraints for image/images
    fileConfig: {
      maxSizeMB: { type: Number, default: 5 }, // per file
      maxCount: { type: Number, default: 5 }, // for images
      allowedTypes: {
        type: [String],
        default: ["image/jpeg", "image/png", "image/webp", "image/gif"],
      },
    },
    nestedFields: [
      {
        option: String,
        fields: [
          {
            fieldLabel: String,
            fieldName: String,
            answerType: String,
            isMandatory: Boolean,
            options: [String],
            validation: {
              min: Number,
              max: Number,
              regex: String,
            },
            order: Number,
          },
        ],
      },
    ],
  },
  { timestamps: true }
);

export const FormField = mongoose.model("FormField", formFieldSchema);
