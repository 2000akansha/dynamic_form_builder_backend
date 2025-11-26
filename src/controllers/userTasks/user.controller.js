import jwt from "jsonwebtoken";
import CryptoJS from "crypto-js";
import bcrypt from "bcrypt";
import User from "../../models/auth/userCred.model.js";
import loginHistory from "../../models/auth/loginHistory.model.js";
import useragent from "useragent";
import { successResponse, errorResponse } from "../../middleware/error.js";
import ErrorHandler from "../../middleware/error.js";
import mongoose from "mongoose";
import { v4 as uuidv4 } from "uuid";
import geoip from "geoip-lite";
import { catchAsyncError } from "../../middleware/catchAsyncError.js";
import {
  isValidPassword,
  isAlpha,
  isAlphaUsername,
  isValidPhoneNumber,
  isValidEmail,
  matchPassword,
  formatAmount,
  parseDuration,
} from "../../utils/helperfunctions.js";
import Queue from "../../models/queue/mailQueue.js";
import { getTemplateHtml } from "../../template/mailTemplate.js";
import UserDetail from "../../models/auth/userDetail.model.js";
import decryptData from "../../middleware/decryptMiddleware.js";
import customer_details from "../../models/auth/customer_details.js";
import axios from "axios";
import dotenv from "dotenv";
dotenv.config();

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

const loginUser = async (req, res, next) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  let { password, role, username, captchaToken, hashValues, timestamp } =
    req.body;
  if (!timestamp) {
    await session.abortTransaction();
    session.endSession();
    return res.status(400).json({
      status: "error",
      message: "Timestamp missing from request.",
    });
  }

  const payloadForHash = { username, password, role, captchaToken, timestamp };
  const serverHash = CryptoJS.HmacSHA256(
    JSON.stringify(payloadForHash),
    process.env.LOGIN_HASH_KEY
  ).toString(CryptoJS.enc.Hex);

  if (!hashValues || hashValues !== serverHash) {
    await session.abortTransaction();
    session.endSession();
    return res.status(400).json({
      status: "error",
      message: "Login process has been tampered.",
    });
  }
  if (Math.abs(new Date(timestamp) - new Date()) > 5 * 60 * 1000) {
    await session.abortTransaction();
    session.endSession();
    return res.status(400).json({
      status: "error",
      message: "Request expired",
    });
  }

  const errors = [];

  if (!username || !password || !role) {
    errors.push("Username, password, and role are required.");
  }
  if (!captchaToken) {
    errors.push("CAPTCHA token is required.");
  }

  if (errors.length > 0) {
    await session.abortTransaction();
    session.endSession();
    return next(new ErrorHandler(errors.join(", "), 400));
  }

  try {
    const secretKey = process.env.RECAPTCHA_SECRET_KEY;
    const captchaRes = await axios.post(
      `https://www.google.com/recaptcha/api/siteverify?secret=${secretKey}&response=${captchaToken}`
    );

    if (!captchaRes.data.success) {
      const errorCodes = captchaRes.data["error-codes"] || [];
      await session.abortTransaction();
      session.endSession();
      return errorResponse(
        res,
        `CAPTCHA verification failed. ${
          errorCodes.length ? "Errors: " + errorCodes.join(", ") : ""
        }`,
        400
      );
    }
  } catch (captchaError) {
    await session.abortTransaction();
    session.endSession();
    return next(
      new ErrorHandler(
        `CAPTCHA verification error: ${captchaError.message}`,
        500
      )
    );
  }

  try {
    if (username) {
      username = decryptData(username);
    }
    if (password) {
      password = decryptData(password);
    }
  } catch (decryptError) {
    await session.abortTransaction();
    session.endSession();
    return next(
      new ErrorHandler(`Decryption failed: ${decryptError.message}`, 400)
    );
  }

  const usernameError = isAlphaUsername(username);
  if (usernameError) {
    await session.abortTransaction();
    session.endSession();
    return next(new ErrorHandler(usernameError, 400));
  }

  try {
    let user;
    if (role === "0") {
      user = await User.findOne({ username }).session(session);
    } else if (role === "1") {
      user = await customer_details.findOne({ username }).session(session);
    }

    if (!user) {
      await session.abortTransaction();
      session.endSession();
      return errorResponse(res, "Invalid username or password", 400);
    }

    const UseDetail = await UserDetail.findOne({ userId: user._id }).session(
      session
    );
    const userEmail = UseDetail?.email;

    if (!userEmail) {
      throw new ErrorHandler("User email not found", 400);
    }

    const isPasswordCorrect = await bcrypt.compare(
      password.trim(),
      user.cipherPassword.trim()
    );
    if (!isPasswordCorrect) {
      await session.abortTransaction();
      session.endSession();
      return errorResponse(res, "Invalid username or password", 400);
    }

    if (user.role !== role) {
      await session.abortTransaction();
      session.endSession();
      return errorResponse(res, "Invalid role", 400);
    }

    const sessionIdCurrent = uuidv4();

    const accessToken = createAccessToken(
      user._id,
      user.role,
      sessionIdCurrent
    );
    const refreshToken = createRefreshToken(
      user._id,
      user.role,
      sessionIdCurrent
    );
    user.currentSessionId = sessionIdCurrent;

    if (!Array.isArray(user.refreshToken)) user.refreshToken = [];
    user.currentSessionId = sessionIdCurrent;
    user.refreshToken.push({
      token: refreshToken,
      expiresAt: new Date(
        Date.now() + parseDuration(process.env.REFRESH_TOKEN_EXPIRES)
      ),
      createdAt: new Date(),
    });

    await user.save({ session });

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
    //   sameSite: "None", // must be None for cross-origin
    //   domain: ".erent.co.in",
    // maxAge: 6 * 60 * 60 * 1000, // 6 hours in ms
    // });

    // res.cookie("refreshToken", refreshToken, {
    //   httpOnly: true,
    //   secure: true,
    //   sameSite: "None",
    //   domain: ".erent.co.in",
    // maxAge: 24 * 60 * 60 * 1000, // 24 hours in ms
    // });

    // Device info

    const userIP =
      req.ip || req.headers["x-forwarded-for"] || req.connection.remoteAddress;
    const userAgentString = req.headers["user-agent"];
    const agent = useragent.parse(userAgentString);

    let userBrowser = "Unknown Browser";
    let deviceType = "Unknown Device";
    let operatingSystem = "Unknown OS";

    if (userAgentString.includes("Postman")) {
      userBrowser = "Postman API Client";
      deviceType = "Desktop";
      operatingSystem = "Unknown OS";
    } else if (agent.family !== "Other") {
      userBrowser = `${agent.family} ${agent.major}`;
      operatingSystem = agent.os.family;
      deviceType = agent;
    }

    // Geo info
    let geolocationLat = 0;
    let geolocationLong = 0;

    if (userIP && userIP !== "::1") {
      const { latitude, longitude } = getGeolocationFromIP(userIP);
      geolocationLat = latitude;
      geolocationLong = longitude;
    }

    // Login history
    const sessionId = uuidv4();
    const newLoginHistory = await loginHistory.create(
      [
        {
          userId: user._id,
          loginAt: new Date(),
          userIP,
          userBrowser,
          deviceType,
          operatingSystem,
          loginStatus: "success",
          sessionId,
          geolocation: { lat: geolocationLat, long: geolocationLong },
          userAgent: userAgentString,
        },
      ],
      { session }
    );

    if (!newLoginHistory[0])
      throw new ErrorHandler("Error saving login history", 500);
    const responseHash = CryptoJS.HmacSHA256(
      JSON.stringify(payloadForHash),
      process.env.LOGIN_HASH_KEY ||
        "6J6hjDoPrGp68/vGoa8ilsS1UtvAvmELqpiPL23R6sU="
    ).toString(CryptoJS.enc.Hex);

    await session.commitTransaction();
    session.endSession();

    return successResponse(res, "Logged in successfully", {
      name: UseDetail.fullName,
      username: user.username,
      id: user._id,
      role: user.role,
      accessToken,
      responseHash: hashValues,
    });
  } catch (err) {
    await session.abortTransaction();
    session.endSession();
    return next(err);
  }
};

const signupUser = catchAsyncError(async (req, res, next) => {
  const session = await mongoose.startSession();
  try {
    session.startTransaction();

    const { fullName, username, password, role, email, phoneNumber, address } =
      req.body;

    const checkUsername = await User.findOne({ username }).session(session);
    if (checkUsername) {
      await session.abortTransaction();
      return errorResponse(res, "Duplicate username. Signup not allowed", 400);
    }

    const passwordRegex =
      /^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[!@#$%^&*(),.?":{}|<>]).{8,20}$/;
    if (!passwordRegex.test(password)) {
      await session.abortTransaction();
      return errorResponse(
        res,
        "Password must meet security requirements.",
        400
      );
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const user = await User.create(
      [{ username, cipherPassword: hashedPassword, role }],
      { session }
    );

    if (!user[0]) {
      await session.abortTransaction();
      return errorResponse(res, "Error creating User", 400);
    }

    const userDetail = await UserDetail.create(
      [{ userId: user[0]._id, fullName, email, phoneNumber, address }],
      { session }
    );

    if (!userDetail[0]) {
      await session.abortTransaction();
      return errorResponse(res, "Error creating UserDetail", 400);
    }

    await session.commitTransaction();

    return successResponse(res, "Signup successful", {
      userId: user[0]._id,
      fullName: userDetail[0].fullName,
      username: user[0].username,
      role: user[0].role,
      email: userDetail[0].email,
      phoneNumber: userDetail[0].phoneNumber,
      address: userDetail[0].address,
    });
  } catch (err) {
    if (session.inTransaction()) {
      await session.abortTransaction();
    }
    return errorResponse(res, err.message, 500);
  } finally {
    session.endSession();
  }
});

const changePassword = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const { role: userRole, id: userId } = req.user;
    const { currentPassword, newPassword, confirmPassword } = req.body;

    const decryptedCurrent = decryptData(currentPassword);

    const decryptedNew = decryptData(newPassword);

    const decryptedConfirm = decryptData(confirmPassword);

    if (!decryptedCurrent || !decryptedNew || !decryptedConfirm) {
      await session.abortTransaction();
      session.endSession();
      return errorResponse(res, "Few fields missing.", 400);
    }

    const passwordError = isValidPassword(decryptedNew);
    if (passwordError) {
      await session.abortTransaction();
      session.endSession();
      return errorResponse(res, "Invalid password format.", 400);
    }

    if (decryptedNew !== decryptedConfirm) {
      await session.abortTransaction();
      session.endSession();
      return errorResponse(
        res,
        "New password and confirm password do not match.",
        400
      );
    }

    const user = await User.findById(userId).session(session);
    if (!user) {
      await session.abortTransaction();
      session.endSession();
      return errorResponse(res, "User not found", 404);
    }
    const isMatch = await bcrypt.compare(
      decryptedCurrent.trim(),
      user.cipherPassword.trim()
    );
    if (!isMatch) {
      await session.abortTransaction();
      session.endSession();
      return errorResponse(res, "Current password is incorrect", 400);
    }

    const hashedPassword = await bcrypt.hash(decryptedNew, 10);
    await User.findByIdAndUpdate(
      userId,
      {
        cipherPassword: hashedPassword,
        updatedAt: new Date(),
        passwordChangedAt: new Date(),
      },
      { session }
    );
    const userDetails = await UserDetail.findOne({ userId }).select(
      "fullName phoneNumber email"
    );
    if (!userDetails) {
      await session.abortTransaction();
      session.endSession();
      return errorResponse(res, "User details not found", 404);
    }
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

    const emailBody = getTemplateHtml("change_password", {
      name: userDetails.fullName,
      loginTime: new Date().toLocaleString(),
      device: userBrowser,
      location: `${geolocationLat}, ${geolocationLong}`,
    });

    await Queue.create(
      [
        {
          senderId: null,
          receiverId: userDetails.userId,
          receiverMailId: userDetails.email,
          subject: "Password Changed",
          body: emailBody,
          emailType: "change_password",
          payload: {
            name: userDetails.fullName,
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
    session.endSession();

    return successResponse(res, "Password updated successfully");
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    return errorResponse(res, "Internal server error", 500);
  }
};
export const refreshAccessToken = async (req, res, next) => {
  const refreshToken = req.cookies?.refreshToken;

  if (!refreshToken) {
    return next(new ErrorHandler("Refresh token required", 401));
  }

  try {
    const decoded = jwt.verify(refreshToken, process.env.REFRESH_TOKEN_SECRET);

    const user = await User.findById(decoded.id);
    if (!user || !user.refreshToken.includes(refreshToken)) {
      return next(new ErrorHandler("Invalid refresh token", 403));
    }

    const newAccessToken = createAccessToken(user._id, user.role);

    const newRefreshToken = jwt.sign(
      { id: user._id, role: user.role },
      process.env.REFRESH_TOKEN_SECRET,
      { expiresIn: "7d" }
    );

    user.refreshToken = user.refreshToken.filter((t) => t !== refreshToken);
    user.refreshToken.push(newRefreshToken);
    await user.save();

    res.cookie("accessToken", newAccessToken, {
      httpOnly: false,
      secure: process.env.NODE_ENV === "production",
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.cookie("refreshToken", newRefreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: process.env.NODE_ENV === "production" ? "none" : "lax",
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    return successResponse(res, "Access token refreshed", {
      accessToken: newAccessToken,
    });
  } catch (err) {
    return next(new ErrorHandler("Invalid or expired refresh token", 403));
  }
};
export const logout = async (req, res) => {
  try {
    const authHeader = req.headers["authorization"];
    let accessToken;
    if (authHeader?.startsWith("Bearer ")) {
      accessToken = authHeader.split(" ")[1];
    } else {
      accessToken = req.cookies?.accessToken;
    }

    const currentRefreshToken = req.cookies?.refreshToken;

    if (!accessToken && !currentRefreshToken) {
      return res.status(400).json({ message: "No tokens found for logout" });
    }

    let decoded;
    if (accessToken) {
      try {
        decoded = jwt.verify(accessToken, process.env.ACCESS_TOKEN_SECRET);
      } catch (err) {
        decoded = jwt.decode(accessToken);
      }
    }

    const userId = decoded?.id;
    const role = decoded?.role;

    let Model;
    if (role === "0") {
      Model = User;
    } else if (role === "2") {
      Model = customer_details;
    } else if (accessToken) {
      return res.status(403).json({ message: "Unauthorized role" });
    }

    if (userId && Model && currentRefreshToken) {
      await Model.findByIdAndUpdate(
        userId,
        { $pull: { refreshTokens: currentRefreshToken } },
        { new: true }
      );
    }

    const cookieOptions = {
      httpOnly: process.env.NODE_ENV === "production" ? true : false,
      secure: process.env.NODE_ENV === "production" ? true : false,
      sameSite: "None",
      // domain: ".erent.co.in",
    };

    res.clearCookie("refreshToken", cookieOptions);
    res.clearCookie("accessToken", cookieOptions);

    return res
      .status(200)
      .json({ status: "success", message: "Logged out successfully" });
  } catch (err) {
    const cookieOptions = {
      httpOnly: true,
      secure: true,
      sameSite: "None",
      domain: ".erent.co.in",
    };
    res.clearCookie("refreshToken", cookieOptions);
    res.clearCookie("accessToken", cookieOptions);

    return res
      .status(500)
      .json({ status: "error", message: "Server error during logout" });
  }
};

export { loginUser, signupUser, changePassword };
