import customer_details from "../../models/auth/customer_details.js";
import { errorResponse, successResponse } from "../../middleware/error.js";
import mongoose from "mongoose";
import { catchAsyncError } from "../../middleware/catchAsyncError.js";
import dotenv from "dotenv";
import UserDetail from "../../models/auth/userDetail.model.js";
import OTPModel from "../../models/OTPMaster/otp.js";
import { generateOTP, parseDuration } from "../../utils/helperfunctions.js";
import axios from "axios";
import User from "../../models/auth/userCred.model.js";
import loginHistory from "../../models/auth/loginHistory.model.js";
dotenv.config();
import CryptoJS from "crypto-js";

import jwt from "jsonwebtoken";
import useragent from "useragent";
import { v4 as uuidv4 } from "uuid";
import geoip from "geoip-lite";
import { getTemplateHtml } from "../../template/mailTemplate.js";
import Queue from "../../models/queue/mailQueue.js";
import FailedLogin from "../../models/failed_login_attempts/failed_logins.js";

const createAccessToken = (id, role, sessionIdCurrent) => {
  return jwt.sign(
    { id, role, sessionIdCurrent },
    process.env.ACCESS_TOKEN_SECRET,
    {
      expiresIn: process.env.ACCESS_TOKEN_EXPIRES,
    }
  );
};

const createRefreshToken = (id, role, sessionIdCurrent) => {
  return jwt.sign(
    { id, role, sessionIdCurrent },
    process.env.REFRESH_TOKEN_SECRET,
    {
      expiresIn: process.env.REFRESH_TOKEN_EXPIRES,
    }
  );
};
export const userSignup = catchAsyncError(async (req, res) => {
  let session = null;
  try {
    session = await mongoose.startSession();
    await session.startTransaction();

    const {
      name,
      customerType,
      email,
      phoneNumber,
      bankAccountNumber,
      ifscCode,
      bankName,
      accountHolderName,
      GSTNumber,
      businessName,
      status,
    } = req.body;

    if (!name || typeof name !== "string" || name.trim() === "") {
      await session.abortTransaction();
      return errorResponse(res, "Name is required", 400);
    }
    if (!/^[A-Za-z\s]+$/.test(name)) {
      await session.abortTransaction();
      return errorResponse(
        res,
        "Name can only contain alphabets and spaces",
        400
      );
    }
    if (name.trim().length < 3) {
      await session.abortTransaction();
      return errorResponse(res, "Name must be at least 3 characters", 400);
    }
    if (name.trim().length > 50) {
      await session.abortTransaction();
      return errorResponse(res, "Name cannot exceed 50 characters", 400);
    }

    if (!customerType) {
      await session.abortTransaction();
      return errorResponse(res, "Customer type is required", 400);
    }
    if (!["0", "1"].includes(customerType)) {
      await session.abortTransaction();
      return errorResponse(
        res,
        "Invalid customer type. Must be '0' (Individual) or '1' (Business)",
        400
      );
    }

    if (!email || typeof email !== "string" || email.trim() === "") {
      await session.abortTransaction();
      return errorResponse(res, "Email is required", 400);
    }
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!emailRegex.test(email)) {
      await session.abortTransaction();
      return errorResponse(res, "Invalid email format", 400);
    }

    const existingEmail = await customer_details.findOne({
      email: email.toLowerCase(),
    });
    if (existingEmail) {
      await session.abortTransaction();
      return errorResponse(res, "Email already registered", 400);
    }

    if (!phoneNumber || typeof phoneNumber !== "string") {
      await session.abortTransaction();
      return errorResponse(res, "Phone number is required", 400);
    }
    if (!/^[0-9]+$/.test(phoneNumber)) {
      await session.abortTransaction();
      return errorResponse(res, "Phone number can only contain numbers", 400);
    }
    if (phoneNumber.length !== 10) {
      await session.abortTransaction();
      return errorResponse(res, "Phone number must be exactly 10 digits", 400);
    }

    const existingPhone = await customer_details.findOne({ phoneNumber });
    if (existingPhone) {
      await session.abortTransaction();
      return errorResponse(res, "Phone number already registered", 400);
    }

    if (!bankAccountNumber || typeof bankAccountNumber !== "string") {
      await session.abortTransaction();
      return errorResponse(res, "Bank account number is required", 400);
    }
    if (!/^[0-9]+$/.test(bankAccountNumber)) {
      await session.abortTransaction();
      return errorResponse(
        res,
        "Bank account number can only contain numbers",
        400
      );
    }
    if (bankAccountNumber.length < 9) {
      await session.abortTransaction();
      return errorResponse(
        res,
        "Bank account number must be at least 9 digits",
        400
      );
    }
    if (bankAccountNumber.length > 18) {
      await session.abortTransaction();
      return errorResponse(
        res,
        "Bank account number cannot exceed 18 digits",
        400
      );
    }

    if (!ifscCode || typeof ifscCode !== "string") {
      await session.abortTransaction();
      return errorResponse(res, "IFSC Code is required", 400);
    }
    const ifscRegex = /^[A-Z]{4}0[A-Z0-9]{6}$/;
    if (!ifscRegex.test(ifscCode.toUpperCase())) {
      await session.abortTransaction();
      return errorResponse(
        res,
        "Invalid IFSC Code format. Must be 4 letters, followed by 0, then 6 alphanumeric characters",
        400
      );
    }

    if (!bankName || typeof bankName !== "string" || bankName.trim() === "") {
      await session.abortTransaction();
      return errorResponse(res, "Bank name is required", 400);
    }
    if (!/^[A-Za-z\s]+$/.test(bankName)) {
      await session.abortTransaction();
      return errorResponse(
        res,
        "Bank name can only contain alphabets and spaces",
        400
      );
    }
    if (bankName.trim().length < 3) {
      await session.abortTransaction();
      return errorResponse(res, "Bank name must be at least 3 characters", 400);
    }
    if (bankName.trim().length > 50) {
      await session.abortTransaction();
      return errorResponse(res, "Bank name cannot exceed 50 characters", 400);
    }

    if (
      !accountHolderName ||
      typeof accountHolderName !== "string" ||
      accountHolderName.trim() === ""
    ) {
      await session.abortTransaction();
      return errorResponse(res, "Account holder name is required", 400);
    }
    if (!/^[A-Za-z\s]+$/.test(accountHolderName)) {
      await session.abortTransaction();
      return errorResponse(
        res,
        "Account holder name can only contain alphabets and spaces",
        400
      );
    }
    if (accountHolderName.trim().length < 3) {
      await session.abortTransaction();
      return errorResponse(
        res,
        "Account holder name must be at least 3 characters",
        400
      );
    }
    if (accountHolderName.trim().length > 50) {
      await session.abortTransaction();
      return errorResponse(
        res,
        "Account holder name cannot exceed 50 characters",
        400
      );
    }

    if (customerType === "1") {
      if (
        !GSTNumber ||
        typeof GSTNumber !== "string" ||
        GSTNumber.trim() === ""
      ) {
        await session.abortTransaction();
        return errorResponse(
          res,
          "GST Number is required for business customers",
          400
        );
      }
      const gstRegex =
        /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/i;
      if (!gstRegex.test(GSTNumber)) {
        await session.abortTransaction();
        return errorResponse(
          res,
          "Invalid GST Number format. Must be 15 characters: 2 digits, 5 letters, 4 digits, 1 letter, 1 alphanumeric, Z, 1 alphanumeric",
          400
        );
      }

      const existingGST = await customer_details.findOne({
        GSTNumber: GSTNumber.toUpperCase(),
      });
      if (existingGST) {
        await session.abortTransaction();
        return errorResponse(res, "GST Number already registered", 400);
      }

      if (
        !businessName ||
        typeof businessName !== "string" ||
        businessName.trim() === ""
      ) {
        await session.abortTransaction();
        return errorResponse(
          res,
          "Business name is required for business customers",
          400
        );
      }
      if (businessName.trim().length < 3) {
        await session.abortTransaction();
        return errorResponse(
          res,
          "Business name must be at least 3 characters",
          400
        );
      }
      if (businessName.trim().length > 100) {
        await session.abortTransaction();
        return errorResponse(
          res,
          "Business name cannot exceed 100 characters",
          400
        );
      }
    }

    const customerDetails = new customer_details({
      name: name.trim(),
      customerType,
      email: email.toLowerCase().trim(),
      phoneNumber,
      bankAccountNumber,
      ifscCode: ifscCode.toUpperCase(),
      bankName: bankName.trim(),
      accountHolderName: accountHolderName.trim(),
      GSTNumber: GSTNumber ? GSTNumber.toUpperCase().trim() : undefined,
      businessName: businessName ? businessName.trim() : undefined,
      status: status || "0",
    });

    await customerDetails.save({ session });

    const userIP =
      req.ip || req.headers["x-forwarded-for"] || req.connection.remoteAddress;
    const userAgentString = req.headers["user-agent"] || "";
    const agent = useragent.parse(userAgentString);

    let userBrowser = "Unknown Browser";
    let deviceType = "Unknown Device";
    let operatingSystem = "Unknown OS";

    if (userAgentString.includes("Postman")) {
      userBrowser = "Postman API Client";
      deviceType = "Desktop";
      operatingSystem = "Unknown OS";
    } else if (agent && agent.family !== "Other") {
      userBrowser = `${agent.family} ${agent.major || ""}`.trim();
      operatingSystem = agent.os?.family || "Unknown OS";
    }

    let geolocationLat = 0;
    let geolocationLong = 0;
    if (userIP && userIP !== "::1" && userIP !== "127.0.0.1") {
      try {
        const geoLocation = getGeolocationFromIP(userIP);
        if (geoLocation) {
          geolocationLat = geoLocation.latitude || 0;
          geolocationLong = geoLocation.longitude || 0;
        }
      } catch (geoError) {}
    }

    const emailBody = getTemplateHtml("sign_up", {
      name: customerDetails.name,
      loginTime: new Date().toLocaleString(),
      device: userBrowser,
      location: `${geolocationLat}, ${geolocationLong}`,
    });

    await Queue.create(
      [
        {
          senderId: null,
          receiverId: customerDetails._id,
          receiverMailId: customerDetails.email,
          subject: "Welcome to Srinagar Development Authority",
          body: emailBody,
          emailType: "sign_up",
          payload: {
            name: customerDetails.name,
            loginTime: new Date().toLocaleString(),
            device: userBrowser,
            location: `${geolocationLat}, ${geolocationLong}`,
          },
          priority: "0",
          status: "0",
          maxAttempts: 5,
          scheduledAt: new Date(),
        },
      ],
      { session }
    );

    await session.commitTransaction();
    return successResponse(res, customerDetails, 201);
  } catch (error) {
    if (session) {
      await session.abortTransaction();
    }
    return errorResponse(res, error.message || "Internal server error", 500);
  } finally {
    if (session) {
      await session.endSession();
    }
  }
});

// FOR PROFUCTION WHEN REAL OTP SERVICE IS NEEDED
// export const SEND_OTP = catchAsyncError(async (req, res) => {
//   let session;
//   try {
//     const requiredEnvVars = [
//       "SMS_USER",
//       "SMS_PASSWORD",
//       "SENDER_ID",
//       "SMS_API_URL",
//     ];
//     for (const envVar of requiredEnvVars) {
//       if (!process.env[envVar]) {
//         throw new Error(`Missing environment variable: ${envVar}`);
//       }
//     }

//     // 1. Get mobile number from request body
//     const { mobileNumber } = req.body;
//     if (!mobileNumber || !/^\d{10}$/.test(mobileNumber)) {
//       return errorResponse(
//         res,
//         "Valid 10-digit mobile number is required",
//         400
//       );
//     }

//     // ✅ Step A: Check if customer already exists
//     const existingCustomer = await customer_details.findOne({
//       phoneNumber: mobileNumber,
//     });
//     if (existingCustomer) {
//       return errorResponse(res, "Mobile number already exists", 400);
//     }

//     const existingOtps = await OTPModel.find({
//       contactValue: mobileNumber,
//       contactType: "phone",
//       status: "unused",
//       expiresAt: { $gt: new Date() },
//     });

//     if (existingOtps.length > 0) {
//       return errorResponse(
//         res,
//         "Active OTP already exists for this mobile number",
//         400
//       );
//     }

//     // 3. Start transaction
//     session = await mongoose.startSession();
//     session.startTransaction();

//     // 4. Generate OTP
//     const phoneOtp = generateOTP();
//     const otpExpiry = new Date(Date.now() + 15 * 60 * 1000);

//     // 5. Save OTP to DB
//     const plainPhoneOtp = phoneOtp.toString();
//     const otpDoc = {
//       otp: plainPhoneOtp,
//       contactType: "phone",
//       contactValue: mobileNumber,
//       purpose: "SEND_SFTP_PUSH",
//       expiresAt: otpExpiry,
//       status: "unused",
//       statusTimestamps: { unusedAt: new Date() },
//       statusLogs: [{ status: "unused", updatedAt: new Date() }],
//     };

//     await OTPModel.create([otpDoc], { session });
//     // 6. Send SMS
//     const smsMessage = `Dear user, ${phoneOtp} is your OTP. Valid for 15 min only and do not share with anyone - INNOBLES`;
//     const smsParams = new URLSearchParams({
//       User: process.env.SMS_USER,
//       passwd: process.env.SMS_PASSWORD,
//       MobileNumber: `91${mobileNumber}`,
//       Message: smsMessage,
//       SID: process.env.SENDER_ID,
//       mType: "N",
//       DR: "Y",
//       ...(process.env.TEMPLATE_ID && { TemplateID: process.env.TEMPLATE_ID }),
//     });

//     const smsResponse = await axios.post(
//       process.env.SMS_API_URL,
//       smsParams.toString(),
//       {
//         headers: { "Content-Type": "application/x-www-form-urlencoded" },
//         timeout: 10000, // 10 second timeout
//       }
//     );

//     // Enhanced response validation
//     if (smsResponse.status !== 200) {
//       throw new Error(
//         `Failed to send SMS: ${smsResponse.data || "Unknown error"}`
//       );
//     }

//     // Check response data for error patterns
//     if (smsResponse.data) {
//       const responseStr = smsResponse.data.toString();

//       // Check for common error patterns in SMS API responses
//       const errorPatterns = ["error", "fail", "invalid", "rejected", "denied"];
//       const hasError = errorPatterns.some((pattern) =>
//         responseStr.toLowerCase().includes(pattern)
//       );

//       if (hasError) {
//         throw new Error(`SMS API Error: ${responseStr}`);
//       }
//     }

//     // 7. Commit transaction
//     await session.commitTransaction();

//     return successResponse(res, "OTP sent successfully", {
//       mobileNumber,
//     });
//   } catch (err) {
//     if (session?.inTransaction()) {
//       await session.abortTransaction();
//     }
//     return errorResponse(res, err.message || "Something went wrong", 500);
//   } finally {
//     if (session) {
//       session.endSession();
//     }
//   }
// });

export const SEND_OTP = catchAsyncError(async (req, res) => {
  let session;
  const { mobileNumber } = req.body;

  try {
    if (!mobileNumber || !/^\d{10}$/.test(mobileNumber)) {
      await incrementOtpAttempt(mobileNumber);
      return errorResponse(
        res,
        "Valid 10-digit mobile number is required",
        400
      );
    }

    const rateLimit = await checkOtpRateLimit(mobileNumber);
    if (rateLimit.blocked) {
      return errorResponse(
        res,
        `Relax! Too many attempts. Try after ${rateLimit.waitTime} min.`,
        429
      );
    }

    const existingCustomer = await customer_details.findOne({
      phoneNumber: mobileNumber,
    });
    if (existingCustomer) {
      await incrementOtpAttempt(mobileNumber);
      return errorResponse(res, "Mobile number already exists", 400);
    }

    // 4. Check existing OTP
    const existingOtps = await OTPModel.find({
      contactValue: mobileNumber,
      contactType: "phone",
      status: "unused",
      expiresAt: { $gt: new Date() },
    });

    if (existingOtps.length > 0) {
      await incrementOtpAttempt(mobileNumber);
      return errorResponse(
        res,
        "Active OTP already exists for this mobile number",
        400
      );
    }

    const isProdMongo =
      process.env.MONGO_URI === process.env.SMS_COUNTRY_MONGO_URI;
    const phoneOtp = isProdMongo ? generateOTP() : "123456";
    const otpExpiry = new Date(Date.now() + 15 * 60 * 1000);

    session = await mongoose.startSession();
    session.startTransaction();

    const otpDoc = {
      otp: phoneOtp.toString(),
      contactType: "phone",
      contactValue: mobileNumber,
      purpose: "SEND_SFTP_PUSH",
      expiresAt: otpExpiry,
      status: "unused",
      statusTimestamps: { unusedAt: new Date() },
      statusLogs: [{ status: "unused", updatedAt: new Date() }],
    };

    await OTPModel.create([otpDoc], { session });

    if (isProdMongo) {
      const requiredEnvVars = [
        "SMS_USER",
        "SMS_PASSWORD",
        "SENDER_ID",
        "SMS_API_URL",
      ];
      for (const envVar of requiredEnvVars) {
        if (!process.env[envVar])
          throw new Error(`Missing environment variable: ${envVar}`);
      }

      const smsMessage = `Dear user, ${phoneOtp} is your OTP. Valid for 15 min only and do not share with anyone - INNOBLES`;
      const smsParams = new URLSearchParams({
        User: process.env.SMS_USER,
        passwd: process.env.SMS_PASSWORD,
        MobileNumber: `91${mobileNumber}`,
        Message: smsMessage,
        SID: process.env.SENDER_ID,
        mType: "N",
        DR: "Y",
        ...(process.env.TEMPLATE_ID && { TemplateID: process.env.TEMPLATE_ID }),
      });

      const smsResponse = await axios.post(
        process.env.SMS_API_URL,
        smsParams.toString(),
        {
          headers: { "Content-Type": "application/x-www-form-urlencoded" },
          timeout: 10000,
        }
      );

      if (
        smsResponse.status !== 200 ||
        /error|fail|invalid|rejected|denied/i.test(smsResponse.data)
      ) {
        await incrementOtpAttempt(mobileNumber);
        throw new Error(`SMS API Error: ${smsResponse.data}`);
      }
    }

    await incrementOtpAttempt(mobileNumber);

    await session.commitTransaction();
    return successResponse(res, "OTP sent successfully", { mobileNumber });
  } catch (err) {
    if (session?.inTransaction()) await session.abortTransaction();
    return errorResponse(res, err.message || "Something went wrong", 500);
  } finally {
    if (session) session.endSession();
  }
});

const MAX_ATTEMPTS = 5;
const BLOCK_DURATION = 5 * 60 * 1000;
async function checkOtpRateLimit(mobileNumber) {
  const record = await FailedLogin.findOne({ mobileNumber });
  const now = new Date();

  if (record?.blockedUntil && record.blockedUntil > now) {
    const waitTime = Math.ceil((record.blockedUntil - now) / 1000 / 60);
    return { blocked: true, waitTime };
  }

  return { blocked: false, record };
}

async function checkFailedLogin(mobileNumber) {
  const record = await FailedLogin.findOne({ mobileNumber });
  const now = new Date();

  if (record?.blockedUntil && record.blockedUntil > now) {
    const waitTime = Math.ceil((record.blockedUntil - now) / 1000 / 60);
    return { blocked: true, waitTime };
  }

  return { blocked: false, record };
}

async function incrementOtpAttempt(mobileNumber) {
  const now = new Date();
  let record = await FailedLogin.findOne({ mobileNumber });

  if (!record) {
    await FailedLogin.create({
      mobileNumber,
      attempts: 1,
      lastAttempt: now,
    });
    return;
  }

  if (record.lastAttempt && now - record.lastAttempt > BLOCK_DURATION) {
    record.attempts = 1;
  } else {
    record.attempts += 1;
  }

  record.lastAttempt = now;

  if (record.attempts >= MAX_ATTEMPTS) {
    record.blockedUntil = new Date(now.getTime() + BLOCK_DURATION);
    record.attempts = 0;
  }

  await record.save();
}
async function incrementFailedLogin(mobileNumber) {
  try {
    const now = new Date();
    let record = await FailedLogin.findOne({ mobileNumber });

    if (!record) {
      record = await FailedLogin.create({
        mobileNumber,
        attempts: 1,
        lastAttempt: now,
      });
      return;
    }

    if (record.lastAttempt && now - record.lastAttempt > BLOCK_DURATION) {
      record.attempts = 1;
    } else {
      record.attempts += 1;
    }

    record.lastAttempt = now;

    if (record.attempts >= MAX_ATTEMPTS) {
      record.blockedUntil = new Date(now.getTime() + BLOCK_DURATION);
      record.attempts = 0;
    }

    await record.save();
  } catch (err) {}
}

async function resetFailedLogin(mobileNumber) {
  await FailedLogin.deleteOne({ mobileNumber });
}
// FOR production only when real OTP service is needed
// export const SEND_OTP_Login = catchAsyncError(async (req, res) => {
//   let session;
//   try {
//     // 0. Extract payload + hash
//     // const { mobileNumber, hashValues, timestamp } = req.body;
//     const { mobileNumber } = req.body;

//     // // 0a. Validate hash
//     // const payloadForHash = { mobileNumber, timestamp };
//     // const serverHash = CryptoJS.HmacSHA256(
//     //   JSON.stringify(payloadForHash),
//     //   process.env.LOGIN_HASH_KEY
//     // ).toString(CryptoJS.enc.Hex);

//     // if (!hashValues || hashValues !== serverHash) {
//     //   return errorResponse(res, "Payload tampered", 400);
//     // }

//     // // 0b. Validate timestamp (5 min tolerance)
//     // const now = new Date();
//     // if (Math.abs(new Date(timestamp) - now) > 5 * 60 * 1000) {
//     //   return errorResponse(res, "Request expired", 400);
//     // }

//     // 1. Validate mobile
//     if (!mobileNumber || !/^\d{10}$/.test(mobileNumber)) {
//       return errorResponse(
//         res,
//         "Valid 10-digit mobile number is required",
//         400
//       );
//     }

//     // 2. Rate limiter
//     const rateLimit = await checkFailedLogin(mobileNumber);
//     if (rateLimit.blocked) {
//       return errorResponse(
//         res,
//         `Relax! Too many failed attempts. Try after ${rateLimit.waitTime} min.`,
//         429
//       );
//     }

//     // 3. Check if mobile exists
//     const user = await customer_details.findOne({ phoneNumber: mobileNumber });
//     if (!user) {
//       await incrementFailedLogin(mobileNumber);
//       return errorResponse(res, "Mobile number not registered", 404);
//     }

//     // 4. Check existing OTP
//     const existingOtps = await OTPModel.find({
//       contactValue: mobileNumber,
//       contactType: "phone",
//       status: "unused",
//       expiresAt: { $gt: new Date() },
//     });

//     if (existingOtps.length > 0) {
//       // ❌ Remove this increment - not a failed login
//       return errorResponse(res, "Active OTP already exists. Please wait.", 400);
//     }

//     // 5. Generate OTP BEFORE transaction
//     const phoneOtp = generateOTP();
//     const otpExpiry = new Date(Date.now() + 15 * 60 * 1000);

//     // 6. Send SMS BEFORE saving to DB (critical change)
//     const smsMessage = `Dear user, ${phoneOtp} is your OTP. Valid for 15 min only and do not share with anyone - INNOBLES`;
//     const smsParams = new URLSearchParams({
//       User: process.env.SMS_USER,
//       passwd: process.env.SMS_PASSWORD,
//       MobileNumber: `91${mobileNumber}`,
//       Message: smsMessage,
//       SID: process.env.SENDER_ID,
//       mType: "N",
//       DR: "Y",
//       ...(process.env.TEMPLATE_ID && { TemplateID: process.env.TEMPLATE_ID }),
//     });

//     const smsResponse = await axios.post(
//       process.env.SMS_API_URL,
//       smsParams.toString(),
//       {
//         headers: { "Content-Type": "application/x-www-form-urlencoded" },
//         timeout: 15000,
//       }
//     );

//     // Validate SMS response
//     if (smsResponse.status !== 200) {
//       throw new Error(
//         `SMS API returned status ${smsResponse.status}: ${smsResponse.data}`
//       );
//     }

//     // Check for error patterns in response
//     const responseStr = String(smsResponse.data);
//     if (/(error|fail|invalid|rejected|denied)/i.test(responseStr)) {
//       throw new Error(`SMS API Error: ${responseStr}`);
//     }
//     // ✅ Increment OTP attempt count after successful send
//     await incrementOtpAttempt(mobileNumber);

//     // 7. Start transaction ONLY AFTER SMS is sent successfully
//     session = await mongoose.startSession();
//     session.startTransaction();

//     // 8. Save OTP to DB
//     const otpDoc = {
//       otp: phoneOtp.toString(),
//       contactType: "phone",
//       contactValue: mobileNumber,
//       purpose: "SEND_SFTP_PUSH",
//       expiresAt: otpExpiry,
//       status: "unused",
//       statusTimestamps: { unusedAt: new Date() },
//       statusLogs: [{ status: "unused", updatedAt: new Date() }],
//     };

//     await OTPModel.create([otpDoc], { session });

//     // 9. Commit transaction
//     await session.commitTransaction();

//     return successResponse(res, "OTP sent successfully", { mobileNumber });
//   } catch (err) {
//     // console.error("❌ Error in SEND_OTP_Login:", err.message);
//     // console.error("❌ Error stack:", err.stack);

//     if (session?.inTransaction()) {
//       await session.abortTransaction();
//     }

//     return errorResponse(res, err.message || "Something went wrong", 500);
//   } finally {
//     if (session) {
//       session.endSession();
//     }
//   }
// });

export const SEND_OTP_Login = catchAsyncError(async (req, res) => {
  const { mobileNumber } = req.body;
  let session;

  if (!mobileNumber || !/^\d{10}$/.test(mobileNumber)) {
    await incrementOtpAttempt(mobileNumber);
    return errorResponse(res, "Valid 10-digit mobile number is required", 400);
  }

  const rateLimit = await checkOtpRateLimit(mobileNumber);
  if (rateLimit.blocked) {
    return errorResponse(
      res,
      `Relax! Too many attempts. Try after ${rateLimit.waitTime} min.`,
      429
    );
  }

  const user = await customer_details.findOne({ phoneNumber: mobileNumber });
  if (!user) {
    await incrementOtpAttempt(mobileNumber);
    return errorResponse(res, "Mobile number not registered", 404);
  }

  const existingOtps = await OTPModel.find({
    contactValue: mobileNumber,
    contactType: "phone",
    status: "unused",
    expiresAt: { $gt: new Date() },
  });

  if (existingOtps.length > 0) {
    await incrementOtpAttempt(mobileNumber);
    return errorResponse(res, "Active OTP already exists. Please wait.", 400);
  }

  const isProdMongo =
    process.env.MONGO_URI === process.env.SMS_COUNTRY_MONGO_URI;
  const phoneOtp = isProdMongo ? generateOTP() : "123456";
  const otpExpiry = new Date(Date.now() + 15 * 60 * 1000);

  if (isProdMongo) {
    const requiredEnvVars = [
      "SMS_USER",
      "SMS_PASSWORD",
      "SENDER_ID",
      "SMS_API_URL",
    ];
    for (const envVar of requiredEnvVars) {
      if (!process.env[envVar])
        throw new Error(`Missing environment variable: ${envVar}`);
    }

    const smsMessage = `Dear user, ${phoneOtp} is your OTP. Valid for 15 min only and do not share with anyone - INNOBLES`;
    const smsParams = new URLSearchParams({
      User: process.env.SMS_USER,
      passwd: process.env.SMS_PASSWORD,
      MobileNumber: `91${mobileNumber}`,
      Message: smsMessage,
      SID: process.env.SENDER_ID,
      mType: "N",
      DR: "Y",
      ...(process.env.TEMPLATE_ID && { TemplateID: process.env.TEMPLATE_ID }),
    });

    const smsResponse = await axios.post(
      process.env.SMS_API_URL,
      smsParams.toString(),
      {
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        timeout: 15000,
      }
    );

    if (
      smsResponse.status !== 200 ||
      /error|fail|invalid|rejected|denied/i.test(String(smsResponse.data))
    ) {
      await incrementOtpAttempt(mobileNumber);
      throw new Error(`SMS API Error: ${smsResponse.data}`);
    }
  }
  await incrementOtpAttempt(mobileNumber);

  session = await mongoose.startSession();
  session.startTransaction();

  const otpDoc = {
    otp: phoneOtp.toString(),
    contactType: "phone",
    contactValue: mobileNumber,
    purpose: "SEND_SFTP_PUSH",
    expiresAt: otpExpiry,
    status: "unused",
    statusTimestamps: { unusedAt: new Date() },
    statusLogs: [{ status: "unused", updatedAt: new Date() }],
  };

  await OTPModel.create([otpDoc], { session });
  await session.commitTransaction();
  session.endSession();

  return successResponse(res, "OTP sent successfully", { mobileNumber });
});

const getGeolocationFromIP = (ipAddress) => {
  const geo = geoip.lookup(ipAddress);
  if (geo) {
    return {
      latitude: geo.ll[0],
      longitude: geo.ll[1],
    };
  }
  return { latitude: 0, longitude: 0 };
};
export const verifyPhoneOtpOnly = catchAsyncError(async (req, res, next) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const {
      phoneOtp,
      phoneNumber,
      hashValues,
      timestamp,
      purpose = "SEND_SFTP_PUSH",
    } = req.body;

    const payloadForHash = { phoneOtp, phoneNumber, timestamp };
    const serverHash = CryptoJS.HmacSHA256(
      JSON.stringify(payloadForHash),
      process.env.LOGIN_HASH_KEY
    ).toString(CryptoJS.enc.Hex);

    if (!hashValues || hashValues !== serverHash) {
      await session.abortTransaction();
      session.endSession();
      return errorResponse(res, "Payload tampered", 400);
    }

    if (Math.abs(new Date(timestamp) - new Date()) > 5 * 60 * 1000) {
      await session.abortTransaction();
      session.endSession();
      return errorResponse(res, "Request expired", 400);
    }

    const normalizedPhone = phoneNumber.replace(/\D/g, "");

    const rateLimit = await checkFailedLogin(normalizedPhone);
    if (rateLimit.blocked) {
      await session.abortTransaction();
      session.endSession();
      return errorResponse(
        res,
        `Relax! You entered incorrect credentials ${MAX_ATTEMPTS} times. Try again after ${rateLimit.waitTime} minute(s).`,
        429
      );
    }

    const customer = await customer_details
      .findOne({ phoneNumber: normalizedPhone })
      .session(session);
    if (!customer) {
      await incrementFailedLogin(normalizedPhone).catch(console.error);
      await session.abortTransaction();
      session.endSession();
      return errorResponse(res, "Registered phone number not found", 404);
    }

    const phoneOTPDoc = await OTPModel.findOne({
      contactValue: normalizedPhone,
      contactType: "phone",
      purpose,
      otp: phoneOtp.trim(),
    })
      .sort({ createdAt: -1 })
      .session(session);

    if (!phoneOTPDoc) {
      await incrementFailedLogin(normalizedPhone).catch(console.error);
      await session.abortTransaction();
      session.endSession();
      return errorResponse(res, "Invalid OTP", 400);
    }

    if (phoneOTPDoc.expiresAt <= new Date()) {
      phoneOTPDoc.statusLogs.push({ status: "expired", updatedAt: new Date() });
      phoneOTPDoc.status = "expired";
      await phoneOTPDoc.save({ session });
      await session.abortTransaction();
      session.endSession();
      return errorResponse(res, "OTP has expired", 400);
    }

    const latestLog =
      phoneOTPDoc.statusLogs?.[phoneOTPDoc.statusLogs.length - 1];
    if ((latestLog?.status || "unused") !== "unused") {
      await session.abortTransaction();
      session.endSession();
      return errorResponse(res, "OTP has already been used", 400);
    }

    phoneOTPDoc.statusLogs.push({ status: "used", updatedAt: new Date() });
    phoneOTPDoc.status = "used";
    await phoneOTPDoc.save({ session });

    await resetFailedLogin(normalizedPhone);

    const sessionIdCurrent = uuidv4();
    const roleForToken = customer.role || "2";
    const accessToken = createAccessToken(
      customer._id,
      roleForToken,
      sessionIdCurrent
    );
    const refreshToken = createRefreshToken(
      customer._id,
      roleForToken,
      sessionIdCurrent
    );

    if (!Array.isArray(customer.refreshToken)) customer.refreshToken = [];
    customer.currentSessionId = sessionIdCurrent;
    customer.refreshToken.push({
      token: refreshToken,
      expiresAt: new Date(
        Date.now() + parseDuration(process.env.REFRESH_TOKEN_EXPIRES)
      ),
      createdAt: new Date(),
    });
    await customer.save({ session });

    await session.commitTransaction();
    session.endSession();

    res.cookie("accessToken", accessToken, {
      httpOnly: process.env.NODE_ENV === "production" ? true : false,
      secure: process.env.NODE_ENV === "production" ? true : false,
      sameSite: process.env.NODE_ENV === "production" ? "lax" : "none",
      maxAge: 6 * 60 * 60 * 1000,
    });
    res.cookie("refreshToken", refreshToken, {
      httpOnly: process.env.NODE_ENV === "production" ? true : false,
      secure: process.env.NODE_ENV === "production" ? true : false,
      sameSite: process.env.NODE_ENV === "production" ? "lax" : "none",
      maxAge: 24 * 60 * 60 * 1000,
    });
    // res.cookie("accessToken", accessToken, {
    //   httpOnly: true, // always true
    //   secure: true, // force true since you’re on HTTPS
    //   sameSite: "lax", // must be None for cross-origin
    //   domain: ".erent.co.in",
    //   maxAge: 6 * 60 * 60 * 1000, // 6 hours in ms
    // });

    // res.cookie("refreshToken", refreshToken, {
    //   httpOnly: true,
    //   secure: true,
    //   sameSite: "lax",
    //   domain: ".erent.co.in",
    //   maxAge: 24 * 60 * 60 * 1000, // 24 hours in ms
    // });

    return successResponse(res, "OTP verified & logged in successfully", {
      id: customer._id,
      name: customer.name,
      phoneNumber: customer.phoneNumber,
      email: customer.email,
      role: roleForToken,
      accessToken,
      responseHash: hashValues,
    });
  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    return next(err);
  }
});

export const verifyPhoneOtpOnlySignup = catchAsyncError(
  async (req, res, next) => {
    try {
      const { phoneOtp, phoneNumber, purpose = "SEND_SFTP_PUSH" } = req.body;

      if (!phoneOtp || typeof phoneOtp !== "string") {
        return errorResponse(res, "OTP is required and must be a string", 400);
      }
      if (!phoneNumber || typeof phoneNumber !== "string") {
        return errorResponse(
          res,
          "Phone number is required and must be a string",
          400
        );
      }

      const normalizedPhone = phoneNumber.replace(/\D/g, "");

      const { blocked, waitTime } = await checkFailedLogin(normalizedPhone);
      if (blocked) {
        return errorResponse(
          res,
          `Too many failed attempts. Try again in ${waitTime} minute(s)`,
          429
        );
      }

      const phoneOTPDoc = await OTPModel.findOne({
        contactValue: normalizedPhone,
        contactType: "phone",
        purpose,
        otp: phoneOtp.trim(),
      }).sort({ createdAt: -1 });

      if (!phoneOTPDoc) {
        await incrementFailedLogin(normalizedPhone);
        return errorResponse(res, "Invalid OTP", 400);
      }

      if (phoneOTPDoc.expiresAt <= new Date()) {
        phoneOTPDoc.statusLogs.push({
          status: "expired",
          updatedAt: new Date(),
        });
        phoneOTPDoc.status = "expired";
        await phoneOTPDoc.save();
        await incrementFailedLogin(normalizedPhone);
        return errorResponse(res, "OTP has expired", 400);
      }

      const latestLog =
        phoneOTPDoc.statusLogs?.[phoneOTPDoc.statusLogs.length - 1];
      const currentStatus = latestLog?.status || "unused";

      if (currentStatus !== "unused") {
        return errorResponse(res, "OTP has already been used", 400);
      }

      phoneOTPDoc.statusLogs.push({ status: "used", updatedAt: new Date() });
      phoneOTPDoc.status = "used";
      await phoneOTPDoc.save();

      await resetFailedLogin(normalizedPhone);

      return successResponse(res, "OTP verified successfully ✅", {
        phoneNumber: normalizedPhone,
      });
    } catch (err) {
      return errorResponse(
        res,
        "Something went wrong during OTP verification",
        500
      );
    }
  }
);
