import jwt from "jsonwebtoken";
import User from "../models/auth/userCred.model.js";
import UserDetail from "../models/auth/userDetail.model.js";
import ErrorHandler from "./error.js";
import customer_details from "../models/auth/customer_details.js";
import dotenv from "dotenv";
import { catchAsyncError } from "./catchAsyncError.js";
dotenv.config();
const DISABLE_SESSION_ENFORCEMENT =
  process.env.DISABLE_SESSION_ENFORCEMENT === "true";





export const requireAuth = catchAsyncError(async (req, res, next) => {
  // Prefer cookie token, fallback to Authorization header (bearer <token>)
  let token = req.cookies?.accessToken;
  if (!token && req.headers?.authorization) {
    const parts = String(req.headers.authorization).split(" ");
    token = parts.length === 2 ? parts[1] : null;
  }

  if (!token) {
    return next(new ErrorHandler("Authorization token required", 401));
  }

  try {
    let decodedToken;
    try {
      decodedToken = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET);
    } catch (err) {
      if (err.name === "TokenExpiredError" && DISABLE_SESSION_ENFORCEMENT) {
        decodedToken = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET, {
          ignoreExpiration: true,
        });
      } else {
        throw err;
      }
    }

    let user;
    if (decodedToken.role === "2") {
      user = await customer_details
        .findById(decodedToken.id)
        .select("_id name role passwordChangedAt currentSessionId");
    } else if (decodedToken.role === "0") {
      user = await User.findById(decodedToken.id).select(
        "_id name role passwordChangedAt currentSessionId"
      );
    } else {
      return next(new ErrorHandler("Unauthorized role", 403));
    }

    if (!user) {
      return next(new ErrorHandler("User not found", 401));
    }

    if (!DISABLE_SESSION_ENFORCEMENT && user.passwordChangedAt) {
      const passwordChangedAt = parseInt(
        user.passwordChangedAt.getTime() / 1000,
        10
      );
      if (decodedToken.iat < passwordChangedAt) {
        return next(
          new ErrorHandler("Session expired. Please log in again.", 401)
        );
      }
    }

    // if (
    //   !DISABLE_SESSION_ENFORCEMENT &&
    //   decodedToken.sessionIdCurrent !== user.currentSessionId
    // ) {
    //   return res.status(401).json({
    //     status: "error",
    //     code: "SINGLE_SESSION_VIOLATION",
    //     message:
    //       "You have been logged out because your account was logged in elsewhere.",
    //   });
    // }

    req.user = {
      id: user._id,
      role: user.role,
      name: user.name,
    };

    next();
  } catch (error) {
    if (error.name === "TokenExpiredError") {
      return next(new ErrorHandler("Access token expired", 401));
    }

    return next(new ErrorHandler("Unauthorized, invalid token", 401));
  }
});

export const PaymentRequireAuth = catchAsyncError(async (req, res, next) => {
  const token = req.cookies?.accessToken;

  if (!token) {
    return next(new ErrorHandler("Authorization token required", 401));
  }

  try {
    const decodedToken = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET);

    const user = await customer_details
      .findById(decodedToken.id)
      .select("_id name role passwordChangedAt currentSessionId");

    if (!user) {
      return next(new ErrorHandler("User not found", 401));
    }

    if (!DISABLE_SESSION_ENFORCEMENT && user.passwordChangedAt) {
      const passwordChangedAt = parseInt(
        user.passwordChangedAt.getTime() / 1000,
        10
      );
      if (decodedToken.iat < passwordChangedAt) {
        return next(
          new ErrorHandler("Session expired. Please log in again.", 401)
        );
      }
    }

    // if (
    //   !DISABLE_SESSION_ENFORCEMENT &&
    //   decodedToken.sessionIdCurrent !== user.currentSessionId
    // ) {
    //   return res.status(401).json({
    //     status: "error",
    //     code: "SINGLE_SESSION_VIOLATION",
    //     message:
    //       "You have been logged out because your account was logged in elsewhere.",
    //   });
    // }

    req.user = {
      id: user._id.toString(),
      role: user.role,
      name: user.name,
    };

    next();
  } catch (error) {
    if (error.name === "TokenExpiredError") {
      if (DISABLE_SESSION_ENFORCEMENT) {
        // treat as allowed when disabled
        return next();
      }
      return next(new ErrorHandler("Access token expired", 401));
    }
    return next(new ErrorHandler("Unauthorized, invalid token", 401));
  }
});

export const AllTypeUserRequireAuth = catchAsyncError(
  async (req, res, next) => {
    const token = req.cookies?.accessToken;

    if (!token) {
      return next(new ErrorHandler("Authorization token required", 401));
    }

    try {
      let decodedToken;
      try {
        decodedToken = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET);
      } catch (err) {
        if (err.name === "TokenExpiredError" && DISABLE_SESSION_ENFORCEMENT) {
          decodedToken = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET, {
            ignoreExpiration: true,
          });
        } else {
          throw err;
        }
      }

      let user = null;

      user = await customer_details
        .findById(decodedToken.id)
        .select("_id name role passwordChangedAt currentSessionId");

      if (!user) {
        user = await User.findById(decodedToken.id).select(
          "_id name role passwordChangedAt currentSessionId"
        );
      }

      if (!user) {
        return next(new ErrorHandler("User not found", 401));
      }

      // if (!DISABLE_SESSION_ENFORCEMENT && user.passwordChangedAt) {
      //   const passwordChangedAt = parseInt(
      //     user.passwordChangedAt.getTime() / 1000,
      //     10
      //   );
      //   if (decodedToken.iat < passwordChangedAt) {
      //     return next(
      //       new ErrorHandler("Session expired. Please log in again.", 401)
      //     );
      //   }
      // }

      if (
        !DISABLE_SESSION_ENFORCEMENT &&
        decodedToken.sessionIdCurrent !== user.currentSessionId
      ) {
        return res.status(401).json({
          status: "error",
          code: "SINGLE_SESSION_VIOLATION",
          message:
            "You have been logged out because your account was logged in elsewhere.",
        });
      }

      req.user = {
        id: user._id.toString(),
        role: user.role,
        name: user.name,
      };

      next();
    } catch (error) {
      if (error.name === "TokenExpiredError") {
        if (DISABLE_SESSION_ENFORCEMENT) {
          return next();
        }
        return next(new ErrorHandler("Access token expired", 401));
      }
      return next(new ErrorHandler("Unauthorized, invalid token", 401));
    }
  }
);

export const verifyToken = (req, res, next) => {
  const authHeader = req.headers["authorization"];

  if (!authHeader) {
    return res.status(401).json({ message: "No token provided" });
  }

  const token = authHeader.split(" ")[1];

  if (!token) {
    return res.status(401).json({ message: "Invalid token format" });
  }

  const options = DISABLE_SESSION_ENFORCEMENT ? { ignoreExpiration: true } : {};
  jwt.verify(
    token,
    process.env.ACCESS_TOKEN_SECRET,
    options,
    (err, decoded) => {
      if (err) {
        return res.status(403).json({ message: "Token is not valid" });
      }

      req.user = decoded;
      next();
    }
  );
};

export default requireAuth;
