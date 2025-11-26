import { catchAsyncError } from "../../middleware/catchAsyncError.js";
import { errorResponse, successResponse } from "../../middleware/error.js";
import OTPModel from "../../models/OTPMaster/otp.js";

export const getOtpReport = catchAsyncError(async (req, res) => {
  const { number } = req.body; // phone number (optional)

  let query = {};
  if (number) {
    query.contactValue = number;
  }

  const results = await OTPModel.find(query).sort({ createdAt: -1 });

  if (!results.length) {
    return errorResponse(
      res,
      number ? `No OTPs found for number ${number}` : "No OTP records found",
      404
    );
  }

  // map to clean format
  const formatted = results.map((otp) => ({
    id: otp._id,
    otp: otp.otp,
    contactType: otp.contactType,
    contactValue: otp.contactValue,
    purpose: otp.purpose,
    attempts: otp.attempts,
    expiresAt: otp.expiresAt,
    createdAt: otp.createdAt,
    statusLogs:
      otp.statusLogs?.map((s) => ({
        status: s.status,
        updatedAt: s.updatedAt,
      })) || [],
  }));

  return successResponse(
    res,
    formatted,
    200,
    `Fetched ${formatted.length} OTP record(s).`
  );
});
