import property_booking_payment_details from "../models/paymentMaster/property_booking_payment_details.js";
import {
  razopayPayment,
  razopayRequest,
} from "../models/Razorpay_Payment/razorpay.Model.js";

/**
 * Fetch readable order details for one or multiple order IDs
 * @param {string[]} orderIds
 * @returns {Array} Array of order details in clean format
 */

export const formatDate = (date) => {
  if (!date) return "—";

  // If it's a MongoDB $date object, extract the ISO string
  let actualDate = date;
  if (typeof date === "object" && "$date" in date) {
    actualDate = date.$date;
  }

  try {
    return new Date(actualDate).toLocaleString("en-IN", {
      year: "numeric",
      month: "short",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: true,
    });
  } catch (err) {
    return "—";
  }
};
export const getReadableOrderDetails = async (ids, type = "orderId") => {
  try {
    if (!ids || !Array.isArray(ids) || !ids.length) return [];

    const trimmedIds = ids.map((id) => id.trim());

    const formatDateTime = (date) => {
      if (!date) return "—";
      let d = date;
      if (typeof date === "object" && "$date" in date) d = date.$date;
      return new Date(d).toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: true,
      });
    };

    if (type === "orderId") {
      // Fetch order info
      const orders = await razopayRequest.find({
        orderId: { $in: trimmedIds },
      });
      if (!orders.length) return [];

      // Fetch related payments
      const payments = await razopayPayment.find({
        orderId: { $in: trimmedIds },
      });
      const bookingPayments = await property_booking_payment_details.find({
        orderId: { $in: trimmedIds },
      });

      return orders.map((order) => ({
        orderId: order.orderId,
        status: order.status || "N/A",
        attempts: order.attempts || 0,
        amount: order.amount || 0,
        currency: order.currency || "INR",
        reqBody: order.reqBody
          ? {
              bookingId: order.reqBody.bookingId,
              propertyId: order.reqBody.propertyId,
              propertyPrintableId: order.reqBody.propertyPrintableId,
              bookingPurpose: order.reqBody.bookingPurpose,
              bookedFromDate: order.reqBody.bookedFromDate,
              bookedUptoDate: order.reqBody.bookedUptoDate,
              bookedForDaysCount: order.reqBody.bookedForDaysCount,
              baseAmount: order.reqBody.baseAmount,
              taxAmount: order.reqBody.taxAmount,
              taxPercentage: order.reqBody.taxPercentage,
            }
          : null,
        payments: payments
          .filter((p) => p.orderId === order.orderId)
          .map((p) => ({
            paymentId: p.paymentId,
            amount: p.amount,
            status: p.status,
            paymentMode: p.paymentMode,
            isRefunded: p.isRefunded,
            paymentDateTime: formatDateTime(p.paymentDateTime),
            createdAt: formatDateTime(p.createdAt),
            updatedAt: formatDateTime(p.updatedAt),
          })),
        bookingPayments: bookingPayments
          .filter((b) => b.orderId === order.orderId)
          .map((b) => ({
            paymentGatewayTxnId: b.paymentGatewayTxnId,
            paymentAmount: b.paymentAmount,
            paymentStatus: b.paymentStatus,
            transactionReference: b.transactionReference,
            paymentRemarks: b.paymentRemarks,
            paymentDateTime: formatDateTime(b.paymentDateTime),
            createdAt: formatDateTime(b.createdAt),
            updatedAt: formatDateTime(b.updatedAt),
          })),
      }));
    } else if (type === "paymentId") {
      // Fetch payments directly
      const payments = await razopayPayment.find({
        paymentId: { $in: trimmedIds },
      });
      if (!payments.length) return [];

      const results = [];
      for (const p of payments) {
        const order = await razopayRequest.findOne({ orderId: p.orderId });
        const bookingPayments = await property_booking_payment_details.find({
          orderId: p.orderId,
        });

        results.push({
          paymentId: p.paymentId,
          orderId: p.orderId,
          amount: p.amount,
          currency: p.currency,
          status: p.status,
          paymentMode: p.paymentMode,
          isRefunded: p.isRefunded,
          paymentDateTime: formatDateTime(p.paymentDateTime),
          createdAt: formatDateTime(p.createdAt),
          updatedAt: formatDateTime(p.updatedAt),
          reqBody: order?.reqBody
            ? {
                bookingId: order.reqBody.bookingId,
                propertyId: order.reqBody.propertyId,
                propertyPrintableId: order.reqBody.propertyPrintableId,
                bookingPurpose: order.reqBody.bookingPurpose,
                bookedFromDate: order.reqBody.bookedFromDate,
                bookedUptoDate: order.reqBody.bookedUptoDate,
                bookedForDaysCount: order.reqBody.bookedForDaysCount,
                baseAmount: order.reqBody.baseAmount,
                taxAmount: order.reqBody.taxAmount,
                taxPercentage: order.reqBody.taxPercentage,
              }
            : null,
          bookingPayments: bookingPayments.map((b) => ({
            paymentGatewayTxnId: b.paymentGatewayTxnId,
            paymentAmount: b.paymentAmount,
            paymentStatus: b.paymentStatus,
            transactionReference: b.transactionReference,
            paymentRemarks: b.paymentRemarks,
            paymentDateTime: formatDateTime(b.paymentDateTime),
            createdAt: formatDateTime(b.createdAt),
            updatedAt: formatDateTime(b.updatedAt),
          })),
        });
      }

      return results;
    } else {
      throw new Error("Invalid search type. Must be 'orderId' or 'paymentId'");
    }
  } catch (err) {
    throw err;
  }
};
