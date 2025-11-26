import mongoose from "mongoose";

// Define the UpdateMaster schema
const updateMasterSchema = new mongoose.Schema({
  userDetailsCollectionMasterId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "UserDetail",
  },
  responseSchemaMasterId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "ResponseHistory",
  },
  updateDetailsMasterId: [
    {
      type: mongoose.Schema.Types.ObjectId,
      ref: "UpdateDetails",
      default: null, // Reference to the BillPriceMaster model
      // Reference to the UpdateDetails model
    },
  ],
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User", // Reference to the User who made the update
  },
  updatedAt: {
    type: Date,
    default: Date.now,
  },
  status: {
    type: String,
    enum: ["0", "1"],
    default: "0",
  },
});

const UpdateMaster = mongoose.model("UpdateMaster", updateMasterSchema);

// Define the UpdateDetails schema
const updateDetailsSchema = new mongoose.Schema({
  userDetailsCollectionMasterId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "UserDetail",
  },
  responseSchemaMasterId: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "ResponseHistory",
  },
  fieldsUpdated: [
    {
      fieldName: {
        type: String,
      },
      oldValue: {
        type: mongoose.Schema.Types.Mixed, // Stores any data type (string, number, object, etc.)
      },
      newValue: {
        type: mongoose.Schema.Types.Mixed, // Stores any data type (string, number, object, etc.)
      },
    },
  ],
  updatedOn: {
    type: Date,
    default: Date.now,
  },
  updatedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User", // Reference to the User who made the update
  },
});

const UpdateDetails = mongoose.model("UpdateDetails", updateDetailsSchema);

export { UpdateMaster, UpdateDetails };
