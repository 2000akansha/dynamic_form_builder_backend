import crypto from "crypto";
import fs from "fs";
import mongoose from "mongoose";
import useragent from "useragent";
import path from "path";
import { fileURLToPath } from "url";
import {
  razopayRequest,
  razopayPayment,
} from "../../models/Razorpay_Payment/razorpay.Model.js";
import razorpay from "../../utils/razorpay.js";
import property_creation from "../../models/property/property_creation.js";
import {
  errorResponse,
  errorResponseCustom,
  successResponse,
} from "../../middleware/error.js";
import dotenv from "dotenv";
import geoip from "geoip-lite";
import customer_details from "../../models/auth/customer_details.js";
import property_booking_payment_details from "../../models/paymentMaster/property_booking_payment_details.js";
import property_booking_details from "../../models/property/property_booking_details.js";
import { getTemplateHtml } from "../../template/mailTemplate.js";
import UserDetail from "../../models/auth/userDetail.model.js";
import Queue from "../../models/queue/mailQueue.js";
import { formatAmount } from "../../utils/helperfunctions.js";
import decryptData from "../../middleware/decryptMiddleware.js";
import PropertyBookingLock from "../../models/property/property_lock.js";
import { acquireLocks } from "../../middleware/lock_service.js";
import { safeJoin } from "../../../app.js";
// import { acquireLocks } from "../../middleware/lock_service.js";
dotenv.config();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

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

const BASE_LOG_DIR = path.resolve(__dirname, "../../paymentslogs");

const ALLOWED_FOLDERS = ["orders", "payments", "security_alert"];

const appendLog = (folder, userId, message) => {
  try {
    if (!ALLOWED_FOLDERS.includes(folder)) {
      return;
    }

    const dirPath = path.resolve(BASE_LOG_DIR, folder);
    fs.mkdirSync(dirPath, { recursive: true });

    const safeFileName = `${userId || "unknown"}.txt`;

    const filePath = safeJoin(dirPath, safeFileName, [".txt"]);

    const safeMessage = `[${new Date().toISOString()}] ${String(message)}\n`;

    fs.appendFileSync(filePath, safeMessage, { encoding: "utf8" });
  } catch (err) {}
};

const formatDate = (date) => {
  if (!date) return null;
  return new Date(date).toISOString().split("T")[0];
};

function getDatesBetween(startDate, endDate) {
  const dates = [];
  let current = new Date(startDate);
  const last = new Date(endDate);

  while (current <= last) {
    const d = current.toISOString().split("T")[0];
    dates.push(d);
    current.setDate(current.getDate() + 1);
  }

  return dates;
}

export const saveBookingDetailsPriorPayment = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction({
    readConcern: { level: "snapshot" },
    writeConcern: { w: "majority" },
  });

  try {
    const userId = req.user.id;
    const {
      propertyId,
      amount,
      bookedOnDates,
      bookedFromDate,
      bookedUptoDate,
      bookedForDaysCount,
      before_roundoff_amount,
      bookedBy: propertyPrintableId,
      taxAmount,
      taxPercentage,
      baseAmount,
      bookingPurpose,
      isUsingBookedOnDates,
    } = req.body;

    const amountDecrypted = decryptData(amount);
    const baseAmountDecrypted = decryptData(baseAmount);

    const finalBookedOnDates = isUsingBookedOnDates
      ? bookedOnDates
      : getDatesBetween(bookedFromDate, bookedUptoDate);

    const LOCK_TTL_MINUTES = 15;
    const now = new Date();
    const staleCutoff = new Date(now.getTime() - LOCK_TTL_MINUTES * 60 * 1000);

    await PropertyBookingLock.deleteMany(
      {
        propertyId,
        bookedOnDate: { $in: finalBookedOnDates },
        lockedAt: { $lt: staleCutoff },
      },
      { session }
    );

    for (const date of finalBookedOnDates) {
      const existingLock = await PropertyBookingLock.findOne(
        { propertyId, bookedOnDate: date },
        null,
        { session }
      );

      if (
        existingLock &&
        existingLock.lockedBy.toString() !== userId.toString()
      ) {
        throw new Error(`Property already locked/booked for ${date}`);
      }

      await PropertyBookingLock.updateOne(
        { propertyId, bookedOnDate: date },
        {
          $set: {
            lockedBy: userId,
            lockedAt: new Date(),
          },
        },
        { upsert: true, session }
      );
    }

    const newBooking = await property_booking_details.create(
      [
        {
          bookedBy: userId,
          propertyId,
          bookingPurpose,
          propertyPrintableId,
          before_roundoff_amount,
          bookedFromDate: isUsingBookedOnDates
            ? null
            : formatDate(bookedFromDate),
          bookedUptoDate: isUsingBookedOnDates
            ? null
            : formatDate(bookedUptoDate),
          bookedOnDates: finalBookedOnDates,
          bookedForDaysCount,
          bookingAmount: amountDecrypted,
          taxAmount,
          taxPercentage,
          baseAmount: baseAmountDecrypted,
          bookingStatus: "0",
          refundAmount: 0,
          refundPercentage: 0,
          propertyUniqueBookingId: `BookingId-${Math.floor(
            100000 + Math.random() * 900000
          )}`,
        },
      ],
      { session }
    );

    await session.commitTransaction();
    session.endSession();

    return res.status(201).json({
      success: true,
      message:
        "Booking created successfully and locked until payment is completed.",
      bookingId: newBooking[0]._id,
    });
  } catch (error) {
    if (session.inTransaction()) await session.abortTransaction();
    session.endSession();

    return res.status(409).json({
      success: false,
      message: error.message || "Booking failed due to concurrency conflict",
    });
  }
};

export const createOrder = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  const userId = req.user.id;

  try {
    const {
      propertyId,
      amount,
      bookedOnDates,
      bookedFromDate,
      bookedUptoDate,
      bookedForDaysCount,
      bookingAmount,
      propertyPrintableId,
      taxAmount,
      taxPercentage,
      baseAmount,
      bookingPurpose,
      bookingId,
    } = req.body;
    const propertyUsedForBooking = await property_creation.findById(propertyId);
    if (!propertyUsedForBooking) {
      await session.abortTransaction();
      session.endSession();
      return errorResponseCustom(
        res,
        404,
        "PROPERTY_NOT_FOUND",
        "Property not found"
      );
    }

    const existingBooking = await property_booking_details.findById(bookingId);
    if (!existingBooking) {
      await session.abortTransaction();
      session.endSession();
      return errorResponseCustom(
        res,
        400,
        "INVALID_BOOKING",
        "Invalid booking reference. Booking not found."
      );
    }

    if (
      existingBooking.isLocked &&
      existingBooking.bookedBy.toString() !== userId.toString()
    ) {
      appendLog(
        "booking_attempt_race",
        userId,
        `Race attempt detected: UserID: ${userId} tried to create order for BookingID: ${bookingId} which is currently being processed by UserID: ${existingBooking.bookedBy}`
      );
      await session.abortTransaction();
      session.endSession();
      return errorResponseCustom(
        res,
        409,
        "BOOKING_IN_PROGRESS",
        "Booking is currently being processed by another user."
      );
    }

    if (existingBooking.bookedBy.toString() !== userId.toString()) {
      await session.abortTransaction();
      session.endSession();
      return errorResponseCustom(
        res,
        403,
        "UNAUTHORIZED",
        "Unauthorized access to booking."
      );
    }

    const savedBookingAmount = Number(existingBooking.bookingAmount);
    const requestAmount = Number(amount);
    if (Math.abs(savedBookingAmount - requestAmount) > 0.01) {
      await session.abortTransaction();
      session.endSession();

      return errorResponseCustom(
        res,
        400,
        "AMOUNT_TAMPERED",
        "The provided amount does not match the booking amount."
      );
    }

    if (existingBooking.bookingStatus !== "0") {
      await session.abortTransaction();
      session.endSession();
      return errorResponseCustom(
        res,
        400,
        "BOOKING_PROCESSED",
        "Booking has already been processed."
      );
    }

    const existingPayment = await property_booking_payment_details.findOne({
      propertyBookingDetailsId: bookingId,
      paymentStatus: { $nin: ["failed", "cancelled"] },
    });
    if (existingPayment) {
      await session.abortTransaction();
      session.endSession();
      return errorResponseCustom(
        res,
        400,
        "PAYMENT_EXISTS",
        "Payment order already exists for this booking."
      );
    }

    const options = {
      amount: requestAmount * 100,
      currency: "INR",
      receipt: `order_rcptid_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      payment_capture: 1,
      notes: {
        bookingId: existingBooking._id.toString(),
        userId: userId.toString(),
        propertyId: propertyId.toString(),
      },
    };
    const order = await razorpay.orders.create(options);

    await razopayRequest.create(
      [
        {
          userId,
          orderId: order.id,
          amount: requestAmount,
          studentId: propertyUsedForBooking.studentId,
          currency: order.currency,
          attempts: order.attempts,
          status: "pending",
          reqBody: req.body,
          propertyBookingDetailsId: existingBooking._id,
        },
      ],
      { session }
    );

    await property_booking_payment_details.create(
      [
        {
          propertyBookingDetailsId: existingBooking._id,
          orderId: order.id,
          paymentGatewayTxnId: "",
          paymentAmount: requestAmount,
          paymentStatus: "pending",
          paymentMode: "",
          paymentDateTime: null,
          transactionReference: "",
          refundAmount: 0,
          refundDate: null,
          refundReference: "",
          paymentRemarks: "",
          createdBy: userId,
        },
      ],
      { session }
    );

    appendLog(
      "orders",
      userId,
      `Order Created: UserID: ${userId},Razorpay_OrderID: ${order.id}, Amount: ${requestAmount} ${order.currency}, status_request_log: ${JSON.stringify(
        {
          amount: requestAmount,
          currency: order.currency,
          bookingId: existingBooking._id.toString(),
          propertyId: propertyId,
          bookingPurpose,
          propertyPrintableId,
          taxAmount,
          taxPercentage,
          baseAmount,
          bookedFromDate,
          bookedUptoDate,
          bookedForDaysCount,
        }
      )}`
    );

    await session.commitTransaction();
    session.endSession();
    return successResponse(res, 200, {
      message: "Payment order created successfully.",
      orderId: order.id,
      amount: requestAmount,
      currency: order.currency,
      bookingId: existingBooking._id,
    });
  } catch (error) {
    if (session.inTransaction()) await session.abortTransaction();
    session.endSession();

    return errorResponseCustom(
      res,
      500,
      "INTERNAL_SERVER_ERROR",
      "Internal server error while creating order."
    );
  }
};

export const unlockPropertyBooking = async (
  propertyBookingId,
  userId = null,
  reason = "unknown"
) => {
  try {
    if (!propertyBookingId) return;

    await property_booking_details.findByIdAndUpdate(
      propertyBookingId,
      { isLocked: false, lockedAt: null },
      { new: true }
    );

    appendLog(
      "lock",
      userId,
      `🔓 Property booking unlocked | PropertyBookingID:${propertyBookingId} | Reason:${reason}`
    );
  } catch (err) {
    appendLog(
      "lock",
      userId,
      `Unlock failed | PropertyBookingID:${propertyBookingId} | Error:${err.message}`
    );
  }
};

export const verifyPayment = async (req, res) => {
  const BASE_URL = process.env.BACKEND_URL;
  const FRONTEND_BASE_URL = process.env.FRONTEND_BASE_URL;

  let isMobile = false;

  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    let {
      razorpay_order_id,
      razorpay_payment_id,
      razorpay_signature,
      paymentStatus,
      isMobile: isMobileRaw,
    } = req.body;

    isMobile = isMobileRaw === true;

    if (req.body?.error && !razorpay_order_id) {
      try {
        const metadata = JSON.parse(req.body.error.metadata);
        razorpay_order_id = metadata.order_id;
        razorpay_payment_id = razorpay_payment_id || metadata.payment_id;
      } catch (parseError) {
        appendLog(
          "payments",
          null,
          `Metadata parsing error: ${parseError.message}, OrderID: ${razorpay_order_id || "unknown"}`
        );
      }
    }

    const order = await razopayRequest.findOne({ orderId: razorpay_order_id });

    if (!order) {
      appendLog(
        "payments",
        null,
        `Order not found: OrderID:${razorpay_order_id}, Amount: 0`
      );
      await unlockPropertyBooking(
        order?.propertyBookingDetailsId,
        null,
        "order_not_found"
      );

      await session.abortTransaction();
      session.endSession();
      return isMobile
        ? res.status(200).json({
            success: false,
            message: "Payment failed",
            orderId: razorpay_order_id,
            amount: 0,
            imageUrl: `${BASE_URL}/uploads/fail.svg`,
          })
        : res.redirect(
            `${FRONTEND_BASE_URL}/failed?orderId=${razorpay_order_id}&amount=0`
          );
    }

    const customer = await customer_details.findById(order.userId);
    if (!customer) {
      appendLog(
        "payments",
        order.userId,
        `Customer not found: userId:${order.userId}, OrderID:${razorpay_order_id}, Amount: ${order.amount} INR`
      );

      await session.abortTransaction();
      session.endSession();
      return res.redirect(
        `${FRONTEND_BASE_URL}/failed?orderId=${razorpay_order_id}&amount=${order.amount}`
      );
    }

    const customerId = customer._id;
    const userId = customer._id;

    const propertyBooking = await property_booking_details.findById(
      order.propertyBookingDetailsId
    );

    if (propertyBooking?.isLocked) {
      if (!propertyBooking.bookedBy.equals(userId)) {
        appendLog(
          "payments",
          userId,
          `Race Condition Attempt: PropertyID:${order.reqBody.propertyId} already locked by another userId:${propertyBooking.bookedBy}, Current user attempted userId:${userId}`
        );

        await session.abortTransaction();
        session.endSession();

        return isMobile
          ? res.status(400).json({
              success: false,
              message:
                "This property is currently in booking process by another user.",
              imageUrl: `${BASE_URL}/uploads/fail.svg`,
            })
          : res.redirect(
              `${FRONTEND_BASE_URL}/failed?orderId=${razorpay_order_id}&amount=${order.amount}&reason=locked_by_other_user`
            );
      }
    }

    appendLog(
      "payments",
      userId,
      `Payment verification started: userId:${userId}, OrderID:${razorpay_order_id}, PaymentID:${razorpay_payment_id || "unknown"}, Amount: ${order.amount} INR`
    );

    if (req.body?.error) {
      const updatedOrder = await razopayRequest.findOneAndUpdate(
        { orderId: razorpay_order_id },
        { status: "failed" },
        { new: true, session }
      );
      await unlockPropertyBooking(
        order.propertyBookingDetailsId,
        userId,
        "razorpay_error"
      );
      const updatedPayment =
        await property_booking_payment_details.findOneAndUpdate(
          {
            orderId: razorpay_order_id,
            propertyBookingDetailsId: order.propertyBookingDetailsId,
          },
          {
            paymentGatewayTxnId: razorpay_payment_id || null,
            paymentAmount: order.amount,
            paymentStatus: "failed",
            paymentMode: null,
            paymentDateTime: new Date(),
            paymentRemarks: req.body?.error?.description || "Payment failed",
          },
          { new: true, session }
        );

      const updatedBooking = await property_booking_details.findByIdAndUpdate(
        order.propertyBookingDetailsId,
        { bookingStatus: "2" },
        { new: true, session }
      );

      appendLog(
        "payments",
        userId,
        `Payment Error Processed: userId:${userId}, OrderID:${razorpay_order_id}, PaymentID:${razorpay_payment_id || "unknown"}, Amount: ${order.amount} INR, verification_status: failed, error_description: ${req.body?.error?.description || "unknown error"}, status_response_log: ${JSON.stringify(req.body?.error || {})}`
      );

      await session.commitTransaction();
      session.endSession();

      return isMobile
        ? res.status(200).json({
            success: false,
            message: "Payment failed",
            orderId: razorpay_order_id,
            amount: order.amount,
            imageUrl: `${BASE_URL}/uploads/fail.svg`,
          })
        : res.redirect(
            `${FRONTEND_BASE_URL}/failed?orderId=${razorpay_order_id}&amount=${order.amount}`
          );
    }

    if (paymentStatus === "0") {
      await razopayRequest.findOneAndUpdate(
        { orderId: razorpay_order_id },
        { status: "failed" },
        { new: true, session }
      );
      await unlockPropertyBooking(
        order.propertyBookingDetailsId,
        userId,
        "payment_declined_by_bank"
      );
      await property_booking_payment_details.findOneAndUpdate(
        {
          orderId: razorpay_order_id,
          propertyBookingDetailsId: order.propertyBookingDetailsId,
        },
        {
          paymentGatewayTxnId: razorpay_payment_id,
          paymentAmount: order.amount,
          paymentStatus: "failed",
          paymentDateTime: new Date(),
          paymentRemarks: "Payment declined by bank",
        },
        { new: true, session }
      );

      await property_booking_details.findByIdAndUpdate(
        order.propertyBookingDetailsId,
        { bookingStatus: "2" },
        { session }
      );

      appendLog(
        "payments",
        userId,
        `Payment Declined by Bank: userId:${userId}, OrderID:${razorpay_order_id}, PaymentID:${razorpay_payment_id}, Amount: ${order.amount} INR, verification_status: bank_declined, status_response_log: {"paymentStatus":"0","reason":"declined_by_bank"}`
      );

      await session.commitTransaction();
      session.endSession();

      return isMobile
        ? res.status(200).json({
            success: false,
            message: "Payment failed",
            orderId: razorpay_order_id,
            amount: order.amount,
            imageUrl: `${BASE_URL}/uploads/fail.svg`,
          })
        : res.redirect(
            `${FRONTEND_BASE_URL}/failed?orderId=${razorpay_order_id}&amount=${order.amount}`
          );
    }

    const existingCapturedPayment = await razopayPayment.findOne({
      orderId: razorpay_order_id,
      status: "captured",
    });
    if (existingCapturedPayment) {
      appendLog(
        "payments",
        userId,
        `Payment Already Captured: userId:${userId}, OrderID:${razorpay_order_id}, PaymentID:${existingCapturedPayment.paymentId}, Amount: ${existingCapturedPayment.amount} INR, verification_status: already_captured, status_response_log: {"duplicate_verification":"true","original_capture_date":"${existingCapturedPayment.createdAt}"}`
      );

      await session.abortTransaction();
      session.endSession();
      return isMobile
        ? res.status(200).json({
            success: true,
            message: "Payment already successful",
            paymentId: existingCapturedPayment.paymentId,
            orderId: existingCapturedPayment.orderId,
            amountPaid: existingCapturedPayment.amount,
            transactionId: existingCapturedPayment.transactionId || null,
            imageUrl: `${BASE_URL}/uploads/success.svg`,
          })
        : res.redirect(
            `${FRONTEND_BASE_URL}/success?orderId=${existingCapturedPayment.orderId}&paymentId=${existingCapturedPayment.paymentId}&amount=${existingCapturedPayment.amount}&transactionId=${existingCapturedPayment.transactionId || ""}`
          );
    }

    const generated_signature = crypto
      .createHmac("sha256", process.env.RAZORPAY_KEY_SECRET)
      .update(`${razorpay_order_id}|${razorpay_payment_id}`)
      .digest("hex");

    if (generated_signature !== razorpay_signature) {
      appendLog(
        "payments",
        userId,
        `Signature Verification Failed: userId:${userId},  OrderID:${razorpay_order_id}, PaymentID:${razorpay_payment_id}, Amount: ${order.amount} INR, verification_status: signature_mismatch, status_response_log: {"generated_signature":"${generated_signature}","received_signature":"${razorpay_signature}"}`
      );
      await unlockPropertyBooking(
        order.propertyBookingDetailsId,
        userId,
        "signature_mismatch"
      );
      await session.abortTransaction();
      session.endSession();
      return isMobile
        ? res.status(200).json({
            success: false,
            message: "Payment verification failed",
            orderId: razorpay_order_id,
            amount: order.amount,
            imageUrl: `${BASE_URL}/uploads/fail.svg`,
          })
        : res.redirect(
            `${FRONTEND_BASE_URL}/failed?orderId=${razorpay_order_id}&amount=${order.amount}`
          );
    }

    const timeoutMs = Number(process.env.RAZORPAY_TIMEOUT);

    const payments = await Promise.race([
      razorpay.payments.fetch(razorpay_payment_id),
      new Promise((_, reject) =>
        setTimeout(
          () => reject(new Error("Razorpay request timed out")),
          timeoutMs
        )
      ),
    ]);

    const paidAmount = payments.amount / 100;
    const expectedAmount = order.amount;

    if (paidAmount !== expectedAmount) {
      appendLog(
        "payments",
        userId,
        `Amount Mismatch: userId:${userId}, OrderID:${razorpay_order_id}, PaymentID:${razorpay_payment_id}, Expected: ${expectedAmount} INR, Received: ${paidAmount} INR, verification_status: amount_mismatch, status_response_log: {"expected_amount":${expectedAmount},"received_amount":${paidAmount}}`
      );

      await razopayRequest.findOneAndUpdate(
        { orderId: razorpay_order_id },
        { status: "failed" },
        { new: true, session }
      );
      await session.abortTransaction();
      session.endSession();
      return isMobile
        ? res.status(200).json({
            success: false,
            message: "Payment amount mismatch",
            orderId: razorpay_order_id,
            amount: expectedAmount,
            imageUrl: `${BASE_URL}/uploads/fail.svg`,
          })
        : res.redirect(
            `${FRONTEND_BASE_URL}/failed?orderId=${razorpay_order_id}&amount=${expectedAmount}`
          );
    }

    await razopayPayment.create(
      [
        {
          userId,
          orderId: razorpay_order_id,
          paymentId: razorpay_payment_id,
          amount: paidAmount,
          paymentMode: payments.method,
          currency: payments.currency,
          customerId,
          transactionId: payments.acquirer_data?.bank_transaction_id || null,
          status: payments.status,
          reqBody: req.body,
        },
      ],
      { session }
    );

    await property_booking_payment_details.findOneAndUpdate(
      {
        orderId: razorpay_order_id,
        propertyBookingDetailsId: order.propertyBookingDetailsId,
      },
      {
        propertyBookingDetailsId: order.propertyBookingDetailsId,
        orderId: razorpay_order_id,
        paymentGatewayTxnId: razorpay_payment_id,
        paymentAmount: paidAmount,
        paymentStatus:
          payments.status === "captured" ? "paid" : payments.status,
        paymentMode: payments.method,
        paymentDateTime: new Date(payments.created_at * 1000),
        transactionReference:
          payments.acquirer_data?.bank_transaction_id || null,
        refundAmount: payments.amount_refunded
          ? payments.amount_refunded / 100
          : 0,
        refundDate:
          payments.refund_status === "processed" &&
          payments.refunds?.[0]?.created_at
            ? new Date(payments.refunds[0].created_at * 1000)
            : null,
        refundReference: payments.refunds?.[0]?.id || null,
        paymentRemarks:
          payments.status === "captured"
            ? "Payment captured successfully via Razorpay"
            : `Payment status: ${payments.status}`,
        createdBy: customerId,
      },
      { new: true, session }
    );

    if (payments.status === "captured") {
      await razopayRequest.findOneAndUpdate(
        { orderId: razorpay_order_id },
        { status: "captured" },
        { session }
      );

      await property_creation.findByIdAndUpdate(
        order.reqBody.propertyId,
        { isBooked: true },
        { session }
      );

      appendLog(
        "payments",
        userId,
        `Property Booking Updated: userId:${userId}, OrderID:${razorpay_order_id}, PropertyID:${order.reqBody.propertyId}, Status: booked`
      );
    }

    await property_booking_details.findByIdAndUpdate(
      order.propertyBookingDetailsId,
      { bookingStatus: "1" },
      { session }
    );

    const propBookPayDetail = await property_booking_payment_details
      .find({ propertyBookingDetailsId: order.propertyBookingDetailsId })
      .sort({ paymentDateTime: -1 });

    const payStatus = propBookPayDetail[0]?.paymentStatus;
    if (payStatus === "paid") {
      await property_booking_details.findByIdAndUpdate(
        order.propertyBookingDetailsId,
        {
          bookingStatus: "1",
          status: order.status,
        },
        { session }
      );
    } else if (payStatus === "failed") {
      await property_booking_details.findByIdAndUpdate(
        order.propertyBookingDetailsId,
        {
          bookingStatus: "2",
          status: order.status,
        },
        { session }
      );
    }

    if (payments.status === "captured") {
      const userIP =
        req.ip ||
        req.headers["x-forwarded-for"] ||
        req.connection.remoteAddress;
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
        } catch (geoError) {
          appendLog(
            "payments",
            userId,
            `Geolocation lookup failed: OrderID:${razorpay_order_id}, IP:${userIP}, Error: ${geoError.message}`
          );
        }
      }

      let propertyDetails = null;
      try {
        if (order.reqBody?.propertyId) {
          propertyDetails = await property_creation.findById(
            order.reqBody.propertyId
          );
        }
      } catch (error) {
        appendLog(
          "payments",
          userId,
          `Property details fetch failed: OrderID:${razorpay_order_id}, PropertyID:${order.reqBody?.propertyId}, Error: ${error.message}`
        );
      }

      const emailQueueEntries = [];

      if (customer.email) {
        const customerEmailBody = getTemplateHtml("booking_confirmed", {
          customerName: customer.fullName || customer.name,
          propertyName: propertyDetails?.name,
          bookingDate: new Date().toLocaleString(),
          date: new Date().toLocaleString(),
          orderId: razorpay_order_id,
          amount: formatAmount(paidAmount),
          paymentId: razorpay_payment_id,
          transactionId: payments.acquirer_data?.bank_transaction_id || "N/A",
          paymentMethod: payments.method,
          portalUrl: `${FRONTEND_BASE_URL}/my-bookings`,
        });

        emailQueueEntries.push({
          senderId: null,
          receiverId: customerId,
          receiverMailId: customer.email,
          subject: "Booking Confirmed - Payment Successful",
          body: customerEmailBody,
          emailType: "booking_confirmed",
          payload: {
            customerName: customer.fullName || customer.name,
            propertyName: propertyDetails?.name,
            bookingDate: new Date().toLocaleString(),
            orderId: razorpay_order_id,
            amount: formatAmount(paidAmount),
            paymentId: razorpay_payment_id,
            type: "customer",
          },
          priority: "0",
          status: "0",
          maxAttempts: 5,
          scheduledAt: new Date(),
        });

        appendLog(
          "payments",
          userId,
          `Customer Email Queued: userId:${userId}, OrderID:${razorpay_order_id}, Email:${customer.email}, Type: booking_confirmed`
        );
      }

      const adminUsers = await UserDetail.find();
      if (adminUsers && adminUsers.length > 0) {
        for (const admin of adminUsers) {
          if (admin.email) {
            const adminEmailBody = getTemplateHtml("booking_confirmed", {
              isAdmin: true,
              adminName: admin.fullName || admin.name,
              customerName: customer.fullName || customer.name,
              customerEmail: customer.email || "N/A",
              customerPhone: customer.phone || customer.mobile || "N/A",
              propertyNameAdmin: propertyDetails?.name,
              bookingDate: new Date().toLocaleString(),
              date: new Date().toLocaleString(),
              orderId: razorpay_order_id,
              amount: formatAmount(paidAmount),
              paymentId: razorpay_payment_id,
              device: userBrowser,
              location: `${geolocationLat}, ${geolocationLong}`,
              transactionId:
                payments.acquirer_data?.bank_transaction_id || "N/A",
            });

            emailQueueEntries.push({
              senderId: null,
              receiverId: admin._id || admin.userId,
              receiverMailId: admin.email,
              subject: "New Booking Alert - Payment Received",
              body: adminEmailBody,
              emailType: "booking_confirmed",
              payload: {
                adminName: admin.fullName || admin.name,
                propertyName: propertyDetails?.name,

                customerName: customer.fullName || customer.name,
                bookingDate: new Date().toLocaleString(),
                orderId: razorpay_order_id,
                amount: formatAmount(paidAmount),
                paymentId: razorpay_payment_id,
                type: "admin",
              },
              priority: "0",
              status: "0",
              maxAttempts: 5,
              scheduledAt: new Date(),
            });
          }
        }

        appendLog(
          "payments",
          userId,
          `Admin Emails Queued: userId:${userId}, OrderID:${razorpay_order_id}, AdminCount:${adminUsers.filter((admin) => admin.email).length}, Type: booking_confirmed`
        );
      } else {
        appendLog(
          "payments",
          userId,
          `No Admin Users Found: OrderID:${razorpay_order_id}, AdminEmailsSkipped: true`
        );
      }

      if (emailQueueEntries.length > 0) {
        await Queue.create(emailQueueEntries, { session, ordered: true });

        appendLog(
          "payments",
          userId,
          `Email Queue Completed: userId:${userId}, OrderID:${razorpay_order_id}, TotalEmails:${emailQueueEntries.length}, CustomerEmails:${emailQueueEntries.filter((e) => e.payload?.type === "customer").length}, AdminEmails:${emailQueueEntries.filter((e) => e.payload?.type === "admin").length}`
        );
      } else {
        appendLog(
          "payments",
          userId,
          `No Emails Queued: userId:${userId}, OrderID:${razorpay_order_id}, Reason: missing_email_addresses`
        );
      }
    }

    await session.commitTransaction();

    await unlockPropertyBooking(
      order.propertyBookingDetailsId,
      userId,
      "payment_success"
    );

    appendLog(
      "payments",
      userId,
      `Payment Captured: userId:${userId}, OrderID:${razorpay_order_id}, PaymentID:${razorpay_payment_id}, Amount: ${paidAmount} INR, verification_status: captured status_response_log: ${JSON.stringify(
        {
          razorpay_payment_id: razorpay_payment_id,
          razorpay_order_id: razorpay_order_id,
          razorpay_signature: razorpay_signature,
          payment_method: payments.method,
          currency: payments.currency,
          transaction_id: payments.acquirer_data?.bank_transaction_id || null,
          payment_status: payments.status,
          created_at: payments.created_at,
        }
      )}`
    );

    return isMobile
      ? res.status(200).json({
          success: true,
          message: "Payment successful",
          paymentId: razorpay_payment_id,
          orderId: razorpay_order_id,
          amountPaid: paidAmount,
          transactionId: payments.acquirer_data?.bank_transaction_id || null,
          imageUrl: `${BASE_URL}/uploads/success.svg`,
        })
      : res.redirect(
          `${FRONTEND_BASE_URL}/success?orderId=${razorpay_order_id}&paymentId=${razorpay_payment_id}&amount=${paidAmount}&transactionId=${payments.acquirer_data?.bank_transaction_id || ""}`
        );
  } catch (error) {
    if (session.inTransaction()) {
      await session.abortTransaction();
      await unlockPropertyBooking(
        req.body?.propertyBookingDetailsId,
        null,
        "exception_catch_block"
      );
    }
    session.endSession();

    appendLog(
      "payments",
      null,
      `Payment Verification Error: OrderID:${req.body?.razorpay_order_id || "unknown"}, PaymentID:${req.body?.razorpay_payment_id || "unknown"}, Error: ${error.message}, Stack: ${error.stack}`
    );

    return isMobile
      ? res.status(500).json({
          success: false,
          message: "Server error",
          imageUrl: `${BASE_URL}/uploads/fail.svg`,
        })
      : res.redirect(`${FRONTEND_BASE_URL}/failed`);
  }
};
