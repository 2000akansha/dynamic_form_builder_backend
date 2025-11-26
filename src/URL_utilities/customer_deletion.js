import mongoose from "mongoose";
import useragent from "useragent";
import geoip from "geoip-lite";
import dotenv from "dotenv";
import { getTemplateHtml } from "../template/mailTemplate.js";
import Queue from "../models/queue/mailQueue.js";
import { errorResponse, successResponse } from "../middleware/error.js";
import customer_details from "../models/auth/customer_details.js";
dotenv.config();

const MONGO_URI = process.env.MONGO_URI;
const ACCESS_PASSWORD = process.env.ACCESS_PASSWORD || "temporary";

export const deleteByMobile = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const { mobileNumber, password } = req.body;

    if (!mobileNumber) {
      await session.abortTransaction();
      session.endSession();
      return errorResponse(res, "Mobile number is required", 400);
    }

    if (MONGO_URI.includes("prod")) {
      if (!password) {
        const userIP =
          req.ip ||
          req.headers["x-forwarded-for"] ||
          req.connection.remoteAddress;
        const agent = useragent.parse(req.headers["user-agent"] || "");

        let userBrowser = "Unknown Browser";
        let operatingSystem = "Unknown OS";

        if ((req.headers["user-agent"] || "").includes("Postman")) {
          userBrowser = "Postman API Client";
        } else if (agent && agent.family !== "Other") {
          userBrowser = `${agent.family} ${agent.major || ""}`.trim();
          operatingSystem = agent.os?.family || "Unknown OS";
        }

        let geolocationLat = 0;
        let geolocationLong = 0;

        if (userIP && userIP !== "::1" && userIP !== "127.0.0.1") {
          try {
            const geoLocation = geoip.lookup(userIP);
            if (geoLocation) {
              geolocationLat = geoLocation.ll[0] || 0;
              geolocationLong = geoLocation.ll[1] || 0;
            }
          } catch {}
        }

        const emailBody = getTemplateHtml("delete_mobile_password", {
          password: ACCESS_PASSWORD,
          mobileNumber,
          requestTime: new Date().toLocaleString(),
          device: userBrowser,
          location: `${geolocationLat}, ${geolocationLong}`,
        });

        await Queue.create(
          [
            {
              senderId: null,
              receiverId: null,
              receiverMailId: "akansha.bhagat@innobles.com",
              subject: "Deletion Utility customer",
              body: emailBody,
              emailType: "delete_customer",
              payload: {
                password: ACCESS_PASSWORD,
                mobileNumber,
                requestTime: new Date().toLocaleString(),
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

        await session.abortTransaction();
        session.endSession();
        return errorResponse(
          res,
          "Password required. Sent to your email.",
          403
        );
      }

      if (password !== ACCESS_PASSWORD) {
        await session.abortTransaction();
        session.endSession();
        return errorResponse(res, "Invalid password", 401);
      }
    }

    // Delete document
    const deletedDoc = await customer_details
      .findOneAndDelete({
        phoneNumber: mobileNumber,
      })
      .session(session);

    if (!deletedDoc) {
      await session.abortTransaction();
      session.endSession();
      return errorResponse(
        res,
        "No document found with this mobile number",
        404
      );
    }

    await session.commitTransaction();
    session.endSession();

    return successResponse(
      res,
      `Document with mobile number ${mobileNumber} deleted successfully`
    );
  } catch (error) {
    await session.abortTransaction();
    session.endSession();
    return errorResponse(res, "Internal server error", 500);
  }
};
