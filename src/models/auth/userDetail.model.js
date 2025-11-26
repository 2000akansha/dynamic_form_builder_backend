import mongoose from "mongoose";
const userDetailSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    userCreatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      // default: null,
    },
    fullName: {
      type: String,
      required: true,
    },
    address: {
      type: String,
    },
    email: {
      type: String,
    },

    phoneNumber: {
      type: String,
    },
  },
  { timestamps: true }
);

userDetailSchema.virtual("user", {
  ref: "User",
  localField: "userId",
  foreignField: "_id",
  justOne: true,
});

const UserDetail = mongoose.model("UserDetail", userDetailSchema);

export default UserDetail;
