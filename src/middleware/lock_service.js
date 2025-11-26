import PropertyBookingLock from "../models/property/property_lock.js";

export const acquireLocks = async (
  propertyId,
  bookedOnDates,
  userId,
  ttlSeconds = 900
) => {
  const acquiredLocks = [];

  try {
    for (const date of bookedOnDates) {
      try {
        const lock = await PropertyBookingLock.create({
          propertyId,
          bookedOnDate: date,
          lockedBy: userId,
        });

        acquiredLocks.push(lock._id);
      } catch (err) {
        if (err.code === 11000) {
          await releaseLocks(acquiredLocks);
          return {
            success: false,
            message: `Property is already being booked for date: ${date}. Please try again.`,
            locks: [],
          };
        }
        throw err;
      }
    }

    return {
      success: true,
      locks: acquiredLocks,
      message: "All locks acquired",
    };
  } catch (err) {
    if (acquiredLocks.length > 0) {
      await releaseLocks(acquiredLocks);
    }
    throw new Error(`Failed to acquire locks: ${err.message}`);
  }
};

export const releaseLocks = async (locks) => {
  if (!locks || locks.length === 0) {
    return;
  }

  try {
    const result = await PropertyBookingLock.deleteMany({
      _id: { $in: locks },
    });
  } catch (err) {}
};
