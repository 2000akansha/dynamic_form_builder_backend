import cron from "node-cron";
import { errorResponse, successResponse } from "./error.js";
import property_booking_details from "../models/property/property_booking_details.js";
import mongoose from "mongoose";
import User from "../models/auth/userCred.model.js";
import customer_details from "../models/auth/customer_details.js";
import PropertyBookingLock from "../models/property/property_lock.js";

export const updateDaysLeftForCancellation = cron.schedule(
  "*/5 * * * * *",
  async () => {
    try {
      const currentDate = new Date();
      const bookings = await property_booking_details.find({
        bookingStatus: "1",
        bookedUptoDate: { $exists: true },
      });

      for (const booking of bookings) {
        const bookedUptoDate = new Date(booking.bookedUptoDate);
        const daysLeft = Math.ceil(
          (bookedUptoDate - currentDate) / (1000 * 60 * 60 * 24)
        );

        if (daysLeft >= 0) {
          booking.daysLeftForCancellation = daysLeft;
          await booking.save();
        }
      }
    } catch (error) {}
  }
);

export const cleanExpiredRefreshTokens = () => {
  cron.schedule("*/15 * * * *", async () => {
    const now = new Date();

    try {
      const users = await User.find({
        "refreshToken.expiresAt": { $lte: now },
      });
      for (const user of users) {
        const originalLength = user.refreshToken.length;
        user.refreshToken = user.refreshToken.filter(
          (rt) => rt.expiresAt > now
        );

        if (user.refreshToken.length !== originalLength) {
          await user.save();
        }
      }

      const customers = await customer_details.find({
        "refreshToken.expiresAt": { $lte: now },
      });
      for (const customer of customers) {
        const originalLength = customer.refreshToken.length;
        customer.refreshToken = customer.refreshToken.filter(
          (rt) => rt.expiresAt > now
        );

        if (customer.refreshToken.length !== originalLength) {
          await customer.save();
        }
      }
    } catch (error) {}
  });
};

cleanExpiredRefreshTokens();

export const autoUnlockStaleBookings = (ttlMinutes = 15) => {
  cron.schedule("*/1 * * * *", async () => {
    try {
      const cutoff = new Date(Date.now() - ttlMinutes * 60 * 1000);

      const result = await PropertyBookingLock.deleteMany({
        lockedAt: { $lt: cutoff },
      });

      if (result.deletedCount > 0) {
      }
    } catch (error) {}
  });
};
