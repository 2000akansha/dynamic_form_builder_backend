import mongoose from "mongoose";
import property_booking_details from "../../models/property/property_booking_details.js";
import { errorResponse, successResponse } from "../../middleware/error.js";
import property_booking_payment_details from "../../models/paymentMaster/property_booking_payment_details.js";
import UserDetail from "../../models/auth/userDetail.model.js";
import { getTemplateHtml } from "../../template/mailTemplate.js";
import Queue from "../../models/queue/mailQueue.js";
import { formatAmount } from "../../utils/helperfunctions.js";
import property_creation from "../../models/property/property_creation.js";
import customer_details from "../../models/auth/customer_details.js";
export const cancelBooking = async (req, res) => {
  const session = await mongoose.startSession();
  try {
    const userId = req.user?.id;
    if (!userId) return errorResponse(res, "User ID is missing", 400);

    const {
      cancellationReason,
      bookingId,
      refundAmount,
      cancellationCharge,
      amount_to_be_refunded_after_round_off,
    } = req.body;

    if (!bookingId) return errorResponse(res, "Booking ID is required", 400);

    const mongoBookingId = new mongoose.Types.ObjectId(bookingId);

    await session.withTransaction(async () => {
      const booking = await property_booking_details
        .findById(mongoBookingId)
        .session(session);
      if (!booking) throw new Error("Booking not found");

      booking.bookingStatus = "4";
      booking.cancellationReason = cancellationReason;
      booking.cancellationDate = new Date();
      booking.cancelledById = userId;
      booking.cancelledBy = booking.bookedBy?.equals(userId)
        ? "customer"
        : "admin";

      await booking.save({ session });

      const bookPayDet =
        await property_booking_payment_details.findOneAndUpdate(
          { propertyBookingDetailsId: booking._id },
          {
            amountToBeRefunded: refundAmount,
            cancellationAmountCharge: cancellationCharge,
            amount_to_be_refunded_after_round_off,
          },
          { new: true, session }
        );
      if (!bookPayDet) throw new Error("Payment details not found");

      const customer = await customer_details.findById(booking.bookedBy);
      const propertyBookedDetail = await property_creation.findById(
        booking.propertyId
      );

      const emailQueueEntries = [];

      if (customer?.email) {
        const body = getTemplateHtml("refund_charges", {
          customerName: customer.fullName || customer.name,
          propertyName: propertyBookedDetail?.name,
          bookingId: booking._id.toString(),
          cancellationReason,
          cancelledBy: booking.cancelledBy,
          cancellationDate: booking.cancellationDate.toLocaleString(),
          refundAmount,
          cancellationCharge,
        });
        emailQueueEntries.push({
          receiverId: customer._id,
          receiverMailId: customer.email,
          subject: "Booking Cancelled - Refund Details",
          body,
          emailType: "refund_charges",
          payload: {
            type: "customer",
            customerName: customer.fullName || customer.name,
            propertyName: propertyBookedDetail?.name,
            bookingId: booking._id.toString(),
            cancellationReason,
            cancelledBy: booking.cancelledBy,
            cancellationDate: booking.cancellationDate.toLocaleString(),
            refundAmount: formatAmount(refundAmount),
            cancellationCharge: formatAmount(cancellationCharge),
          },
          priority: "0",
          status: "0",
          scheduledAt: new Date(),
        });
      }

      const adminUsers = await UserDetail.find();
      for (const admin of adminUsers) {
        if (admin.email) {
          const body = getTemplateHtml("booking_cancelled", {
            adminName: admin.fullName || admin.name,
            propertyName: propertyBookedDetail?.name,
            bookingId: booking.propertyUniqueBookingId.toString(),
            cancellationReason,
            cancelledBy: booking.cancelledBy,
            cancellationDate: booking.cancellationDate.toLocaleString(),
            refundAmount,
            cancellationCharge,
          });
          emailQueueEntries.push({
            receiverId: admin._id,
            receiverMailId: admin.email,
            subject: "Booking Cancelled - Admin Notification",
            body,
            emailType: "booking_cancelled",
            payload: {
              type: "admin",
              adminName: admin.fullName || admin.name,
              propertyName: propertyBookedDetail?.name,
              bookingId: booking.propertyUniqueBookingId.toString(),
              cancellationReason,
              cancelledBy: booking.cancelledBy,
              cancellationDate: booking.cancellationDate.toLocaleString(),
              refundAmount: formatAmount(refundAmount),
              cancellationCharge: formatAmount(cancellationCharge),
            },
            priority: "0",
            status: "0",
            scheduledAt: new Date(),
          });
        }
      }

      if (emailQueueEntries.length) {
        await Queue.create(emailQueueEntries, { session, ordered: true });
      }

      return successResponse(res, "Booking cancelled successfully", {
        booking,
        bookPayDet,
      });
    });
  } catch (err) {
    return errorResponse(res, err.message, 500);
  } finally {
    session.endSession();
  }
};

export const getBookingDetails = async (req, res) => {
  try {
    const { bookingId } = req.body;

    if (!bookingId) {
      return errorResponse(res, "Booking ID is required", 400);
    }

    const booking = await property_booking_details.findById(
      bookingId,
      "baseAmount taxAmount bookingAmount"
    );

    if (!booking) {
      return errorResponse(res, "Booking not found", 404);
    }

    return successResponse(
      res,
      "Booking details retrieved successfully",
      booking
    );
  } catch (error) {
    return errorResponse(res, "Failed to retrieve booking details", 500);
  }
};
