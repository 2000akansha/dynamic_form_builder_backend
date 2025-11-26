import mongoose from "mongoose";
import { type } from "os";

const property_booking_details_schema = new mongoose.Schema(
  {
    propertyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "property_creation",
      required: true,
    },

    propertyPrintableId: {
      type: String,
    },

    propertyUniqueBookingId: {
      type: String,
      required: true,
      default: () => {
        const numbers = Math.floor(100000 + Math.random() * 900000);
        return `BookingId-${numbers}`;
      },
      unique: true,
    },

    bookedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "customer_details",
      required: true,
    },
    daysLeftForCancellation: {
      type: Number,
    },
    cancellationReason: {
      type: String,
    },
    cancellationDate: {
      type: Date,
    },
    cancelledBy: {
      type: String,
    },
    cancelledById: {
      type: mongoose.Schema.Types.ObjectId,
    },

    bookedOnDates: [{ type: String }], // <---- just plain strings

    bookedFromDate: {
      type: String,
    },
    bookedUptoDate: {
      type: String,
    },
    bookedForDaysCount: {
      type: Number,
    },
    bookingPurpose: {
      type: String,
    },
    bookingAmount: {
      type: String,
    },

    before_roundoff_amount: {
      type: Number,
    },
    taxAmount: {
      type: Number,
    },
    taxPercentage: {
      type: Number,
    },
    baseAmount: {
      type: Number,
    },
    bookingStatus: {
      type: String,
      enum: ["0", "1", "2", "3", "4"],
      default: "0", //0 MEANS PENDING  1 MEANS CONFIRMED 2 MEANS failed 3 COMPLETED   4-means canceled
    },
    // indianTimeZoneCreatedAt: {
    //   type: String,
    // },
  },
  {
    timestamps: true,
  }
);

const property_booking_details = mongoose.model(
  "property_booking_details",
  property_booking_details_schema
);
export default property_booking_details;
