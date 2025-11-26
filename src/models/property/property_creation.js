import mongoose from "mongoose";

const propertyCreationSchema = new mongoose.Schema(
  {
    name: {
      type: "String",
      required: true,
    },

    propertyUniqueId: {
      type: String,
      required: true,
      default: () => {
        const numbers = Math.floor(100000 + Math.random() * 900000);
        return `BUID-${numbers}`;
      },
      unique: true,
    },

    photo: {
      type: [String],
    },
    purposeType: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: "prop_purpose",
      },
    ],
    address: {
      type: String,
      required: true,
    },
    description: {
      type: String,
    },
    capacity: {
      type: Number,
    },
    termsCondition: {
      type: String,
    },
    basePrice: {
      type: Number,
    },
    isBooked: {
      type: Boolean,
      default: false,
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

const property_creation = mongoose.model(
  "property_creation",
  propertyCreationSchema
);
export default property_creation;
