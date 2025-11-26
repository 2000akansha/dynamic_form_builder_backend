import { successResponse, errorResponse } from "../../middleware/error.js";
import { catchAsyncError } from "../../middleware/catchAsyncError.js";
import prop_purpose from "../../models/property/purpose_collection.js";
import mongoose from "mongoose";
import session from "express-session";
import dotenv from "dotenv";
dotenv.config();

export const createPropertyPurpose = catchAsyncError(async (req, res, next) => {
  const session = await mongoose.startSession();
  await session.startTransaction();

  try {
    const { purpose, purposePrice, status } = req.body;

    const newPropPurpose = new prop_purpose({
      purpose,
      purposePrice,
      status,
    });

    await newPropPurpose.save({ session });

    await session.commitTransaction();

    await session.endSession();
    return successResponse(res, newPropPurpose, 201);
  } catch (error) {
    await session.abortTransaction();
    await session.endSession();
    return errorResponse(res, error.message, 400);
  }
});

export const getAllPurpose = catchAsyncError(async (req, res, next) => {
  try {
    const purposes = await prop_purpose
      .find({ isDeleted: "0", status: "0" })
      .select("_id purpose purposePrice");

    const seen = new Set();
    const uniquePurposes = [];

    for (const p of purposes) {
      const normalized = p.purpose.trim().toUpperCase();
      if (!seen.has(normalized)) {
        seen.add(normalized);
        uniquePurposes.push({
          _id: p._id,
          purpose: p.purpose.trim(),
          purposePrice: p.purposePrice,
        });
      }
    }

    return successResponse(res, uniquePurposes, 200);
  } catch (error) {
    return errorResponse(res, error.message, 400);
  }
});
