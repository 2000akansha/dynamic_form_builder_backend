import property_creation from "../../models/property/property_creation.js";
import { successResponse, errorResponse } from "../../middleware/error.js";
import { catchAsyncError } from "../../middleware/catchAsyncError.js";
import prop_purpose from "../../models/property/purpose_collection.js";
import mongoose from "mongoose";
import session from "express-session";
import dotenv from "dotenv";
import property_rule_master from "../../models/property/property_rule_master.js";
import property_booking_details from "../../models/property/property_booking_details.js";
import customer_details from "../../models/auth/customer_details.js";
import { disallowMaliciousCode, isAlpha } from "../../utils/helperfunctions.js";
import { getFullURL } from "../../utils/URL_Helper.js";
import Joi from "joi";
dotenv.config();

const propertySchema = Joi.object({
  name: Joi.string()
    .min(3)
    .max(50)
    .pattern(/^[a-zA-Z\s]+$/)
    .required()
    .custom((value, helpers) => {
      if (disallowMaliciousCode(value)) {
        return helpers.error("any.invalid");
      }
      return value;
    }, "Malicious code check"),

  address: Joi.string()
    .min(3)
    .max(200)
    .required()
    .custom((value, helpers) => {
      if (disallowMaliciousCode(value)) return helpers.error("any.invalid");
      return value;
    }, "Malicious code check"),

  description: Joi.string()
    .min(3)
    .max(300)
    .required()
    .custom((value, helpers) => {
      if (disallowMaliciousCode(value)) return helpers.error("any.invalid");
      return value;
    }, "Malicious code check"),

  capacity: Joi.number().integer().min(1).required(),

  termsCondition: Joi.string()
    .min(3)
    .max(500)
    .required()
    .custom((value, helpers) => {
      if (disallowMaliciousCode(value)) return helpers.error("any.invalid");
      return value;
    }, "Malicious code check"),

  status: Joi.string()
    .valid("0", "1")
    .required()
    .custom((value, helpers) => {
      if (disallowMaliciousCode(value)) return helpers.error("any.invalid");
      return value;
    }, "Malicious code check"),

  purposes: Joi.array()
    .items(
      Joi.object({
        purpose: Joi.string()
          .pattern(/^[a-zA-Z\s]+$/)
          .required()
          .custom((value, helpers) => {
            if (disallowMaliciousCode(value))
              return helpers.error("any.invalid");
            return value;
          }, "Malicious code check"),

        purposePrice: Joi.number().min(0).required(),

        purposeStatus: Joi.string().valid("0", "1").optional(),
      })
    )
    .required(),
});

export const createProperty = catchAsyncError(async (req, res, next) => {
  const session = await mongoose.startSession();
  await session.startTransaction();

  try {
    const userId = req.user?.id;
    const role = req.user?.role;

    if (!userId) {
      await session.abortTransaction();
      await session.endSession();
      return errorResponse(res, "userId is missing", 400);
    }

    if (role !== "0") {
      await session.abortTransaction();
      await session.endSession();
      return errorResponse(
        res,
        "Only admin is allowed to create the property rule",
        403
      );
    }

    const { error, value } = propertySchema.validate(req.body, {
      abortEarly: false,
    });

    if (error) {
      await session.abortTransaction();
      await session.endSession();
      return errorResponse(
        res,
        error.details.map((d) => d.message).join(", "),
        400
      );
    }

    const {
      name,
      address,
      description,
      capacity,
      termsCondition,
      basePrice,
      status,
      purposes,
    } = value;
    const photos = req.files?.map((file) => file.filename) || [];

    const newProperty = new property_creation({
      name,
      purposeType: [],
      address,
      description,
      capacity,
      termsCondition,
      basePrice,
      status,
      photo: photos,
    });

    await newProperty.save({ session });

    const createdPurposes = [];
    for (const p of purposes) {
      const newPurpose = new prop_purpose({
        purpose: p.purpose,
        purposePrice: p.purposePrice,
        status: p.purposeStatus || "0",
        propertyId: newProperty._id,
      });
      const savedPurpose = await newPurpose.save({ session });
      createdPurposes.push(savedPurpose._id);
    }

    newProperty.purposeType = createdPurposes;
    await newProperty.save({ session });

    await session.commitTransaction();
    await session.endSession();

    const propertyWithPurposes = await property_creation
      .findById(newProperty._id)
      .populate("purposeType");

    return successResponse(res, propertyWithPurposes, 201);
  } catch (error) {
    await session.abortTransaction();
    await session.endSession();
    return errorResponse(res, error.message, 400);
  }
});

export const getAllProperties = catchAsyncError(async (req, res, next) => {
  try {
    const BASE_URL = process.env.PROPERTY_IMAGE_GET_URL;

    const { search = "", purposeFlag } = req.body;

    let propertyIds = [];
    let query = {};

    if (purposeFlag) {
      const normalizedPurposeFlag = purposeFlag
        .replace(/\s|-/g, "")
        .toLowerCase();

      const allPurposes = await prop_purpose
        .find({ isDeleted: "0", status: "0" })
        .select("propertyId purpose");

      const matchingPurposes = allPurposes.filter((p) => {
        const normalizedDbPurpose = p.purpose
          .replace(/\s|-/g, "")
          .toLowerCase();
        return normalizedDbPurpose === normalizedPurposeFlag;
      });

      propertyIds = matchingPurposes.map((p) => p.propertyId);

      if (propertyIds.length === 0) return successResponse(res, []);
      query._id = { $in: propertyIds };
    }

    if (search) {
      const searchRegex = new RegExp(search, "i");
      query.$or = [
        { name: searchRegex },
        { address: searchRegex },
        { description: searchRegex },
        { termsCondition: searchRegex },
        { propertyUniqueId: searchRegex },
        { status: searchRegex },
        { basePrice: isNaN(Number(search)) ? undefined : Number(search) },
        { capacity: isNaN(Number(search)) ? undefined : Number(search) },
      ].filter(Boolean);
    }

    const propertiesListing = await property_creation
      .find(query)
      .sort({ _id: -1 });

    const taxDoc = await property_rule_master
      .findOne()
      .select("taxPercentage")
      .lean();
    const taxPercent = taxDoc ? taxDoc.taxPercentage : null;
    const propertyRule = await property_rule_master.findOne().lean();

    const formattedProperties = await Promise.all(
      propertiesListing.map(async (prop) => {
        let purposes = [];

        if (purposeFlag) {
          const normalizedPurposeFlag = purposeFlag
            .replace(/\s|-/g, "")
            .toLowerCase();
          const allPurposesForProperty = await prop_purpose.find({
            propertyId: prop._id,
            isDeleted: "0",
            status: "0",
          });

          purposes = allPurposesForProperty.filter((p) => {
            const normalizedDbPurpose = p.purpose
              .replace(/\s|-/g, "")
              .toLowerCase();
            return normalizedDbPurpose === normalizedPurposeFlag;
          });
        } else {
          purposes = await prop_purpose.find({
            propertyId: prop._id,
            isDeleted: "0",
            status: "0",
          });
        }

        const purposeData = purposes.map((p) => ({
          purpose: p.purpose,
          purposePrice: p.purposePrice,
        }));

        const photoURLs = (prop.photo || []).map(
          (filename) => `${BASE_URL}/${filename}`
        );

        const bookedDates = await property_booking_details.find(
          { propertyId: prop._id, bookingStatus: "1" },
          {
            bookedOnDates: 1,
            bookingPurpose: 1,
            bookedFromDate: 1,
            bookedUptoDate: 1,
            daysLeftForCancellation: 1,
            _id: 0,
          }
        );

        return {
          ...prop.toObject(),
          taxPercent,
          purposeType: purposeData,
          propertyRule,
          photoURL: photoURLs,
          bookedDates,
        };
      })
    );

    return successResponse(res, formattedProperties);
  } catch (error) {
    return errorResponse(res, error.message, 400);
  }
});
export const createPropertyRule = catchAsyncError(async (req, res, next) => {
  let session = null;

  session = await mongoose.startSession();
  await session.startTransaction();
  try {
    const userId = req.user?.id;
    const role = req.user?.role;

    if (!userId) {
      await session.abortTransaction();
      await session.endSession();
      return errorResponse(res, "userId is missing", 400);
    }

    if (role !== "0") {
      await session.abortTransaction();
      await session.endSession();
      return errorResponse(
        res,
        "Only admin is allowed to create the property rule",
        400
      );
    }
    const {
      taxPercentage,
      reservationPeriod,
      bookingWindow,
      stayDuration,
      cancelWindow,
      status,
    } = req.body;

    if (
      !taxPercentage ||
      !stayDuration ||
      !cancelWindow ||
      !reservationPeriod ||
      !bookingWindow ||
      !status
    ) {
      await session.abortTransaction();
      await session.endSession();
      return errorResponse(res, "All fields are required", 400);
    }

    const newRule = new property_rule_master({
      taxPercentage,
      reservationPeriod,
      bookingWindow,
      stayDuration,
      cancelWindow,
      status,
    });

    await newRule.save({ session });

    await session.commitTransaction();
    await session.endSession();
    return successResponse(res, newRule, 201);
  } catch (error) {
    await session.abortTransaction();
    await session.endSession();

    return errorResponse(res, error.message, 400);
  }
});

export const getMyBookedProperties = catchAsyncError(async (req, res, next) => {
  const userId = req.user?.id;

  if (!userId) {
    return errorResponse(res, "User ID is missing", 400);
  }

  const {
    page = 1,
    limit = 10,
    propertyName,
    bookingPurpose,
    bookingStatus,
    bookingCreatedFrom,
    bookingCreatedTo,
    bookedFromDateFrom,
    bookedFromDateTo,
    bookedUptoDateFrom,
    bookedUptoDateTo,
    bookingAmountMin,
    bookingAmountMax,
  } = req.body;

  const pageNum = parseInt(page);
  const limitNum = parseInt(limit);
  const skip = (pageNum - 1) * limitNum;

  const anyFilterProvided = [
    propertyName,
    bookingPurpose,
    bookingStatus,
    bookingCreatedFrom,
    bookingCreatedTo,
    bookedFromDateFrom,
    bookedFromDateTo,
    bookedUptoDateFrom,
    bookedUptoDateTo,
    bookingAmountMin,
    bookingAmountMax,
  ].some((filter) => filter !== undefined && filter !== null && filter !== "");

  let bookingFilter = { bookedBy: userId };

  if (anyFilterProvided) {
    if (bookingPurpose) {
      bookingFilter.bookingPurpose = { $regex: bookingPurpose, $options: "i" };
    }
    if (bookingStatus) {
      bookingFilter.bookingStatus = bookingStatus;
    }
    if (bookingCreatedFrom || bookingCreatedTo) {
      bookingFilter.createdAt = {};
      if (bookingCreatedFrom)
        bookingFilter.createdAt.$gte = new Date(bookingCreatedFrom);
      if (bookingCreatedTo)
        bookingFilter.createdAt.$lte = new Date(bookingCreatedTo);
    }
    if (bookedFromDateFrom || bookedFromDateTo) {
      bookingFilter.bookedFromDate = {};
      if (bookedFromDateFrom)
        bookingFilter.bookedFromDate.$gte = bookedFromDateFrom;
      if (bookedFromDateTo)
        bookingFilter.bookedFromDate.$lte = bookedFromDateTo;
    }
    if (bookedUptoDateFrom || bookedUptoDateTo) {
      bookingFilter.bookedUptoDate = {};
      if (bookedUptoDateFrom)
        bookingFilter.bookedUptoDate.$gte = bookedUptoDateFrom;
      if (bookedUptoDateTo)
        bookingFilter.bookedUptoDate.$lte = bookedUptoDateTo;
    }
    if (bookingAmountMin || bookingAmountMax) {
      bookingFilter.bookingAmount = {};
      if (bookingAmountMin)
        bookingFilter.bookingAmount.$gte = Number(bookingAmountMin);
      if (bookingAmountMax)
        bookingFilter.bookingAmount.$lte = Number(bookingAmountMax);
    }
  }

  const bookings = await property_booking_details
    .find(bookingFilter)
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limitNum);

  const totalCount =
    await property_booking_details.countDocuments(bookingFilter);

  if (!bookings.length) {
    return successResponse(
      res,
      { bookings: [], totalCount, page: pageNum, limit: limitNum },
      200
    );
  }

  if (propertyName) {
    const propertyIds = bookings.map((b) => b.propertyId);
    let propertyFilter = { _id: { $in: propertyIds } };
    propertyFilter.name = { $regex: propertyName, $options: "i" };

    const properties = await property_creation.find(propertyFilter);
    const propertyMap = new Map(properties.map((p) => [p._id.toString(), p]));

    const filteredBookings = bookings.filter((b) =>
      propertyMap.has(b.propertyId.toString())
    );

    const results = filteredBookings.map((booking) => {
      const property = propertyMap.get(booking.propertyId.toString());

      return {
        bookingRowIdMongoose: booking.propertyUniqueBookingId,
        bookingId: booking._id,
        daysLeftForCancellation: booking.daysLeftForCancellation || 0,
        propertyName: property?.name || "Unknown",
        location: property?.address || "Unknown",
        bookingCreatedAt: booking.createdAt,
        bookingCancelledBy: booking.cancelledBy,
        bookingPurpose: booking.bookingPurpose,
        bookingFromDate: booking.bookedFromDate,
        cancelDate: booking.cancellationDate,
        cancelReason: booking.cancellationReason,
        bookingUptoDate: booking.bookedUptoDate,
        bookedForDaysCount: booking.bookedForDaysCount,
        bookingStatus: booking.bookingStatus,
        baseAmount: booking.baseAmount,
        taxAmount: booking.taxAmount,
        taxPercentage: booking.taxPercentage,
        bookingAmount: booking.bookingAmount,
      };
    });

    return successResponse(
      res,
      {
        bookings: results,
        totalCount,
        page: pageNum,
        limit: limitNum,
      },
      200
    );
  }

  const propertyIds = bookings.map((b) => b.propertyId);
  const properties = await property_creation.find({
    _id: { $in: propertyIds },
  });
  const propertyMap = new Map(properties.map((p) => [p._id.toString(), p]));

  const results = bookings.map((booking) => {
    const property = propertyMap.get(booking.propertyId.toString());

    return {
      bookingRowIdMongoose: booking.propertyUniqueBookingId,
      bookingId: booking._id,

      daysLeftForCancellation: booking.daysLeftForCancellation || 0,
      cancelDate: booking.cancellationDate,
      bookingCancelledBy: booking.cancelledBy,

      cancelReason: booking.cancellationReason,
      propertyName: property?.name || "Unknown",
      location: property?.address || "Unknown",
      bookingCreatedAt: booking.createdAt,
      bookingPurpose: booking.bookingPurpose,
      bookingFromDate: booking.bookedFromDate,
      bookingUptoDate: booking.bookedUptoDate,
      bookedForDaysCount: booking.bookedForDaysCount,
      bookingStatus: booking.bookingStatus,
      baseAmount: booking.baseAmount,
      taxAmount: booking.taxAmount,
      taxPercentage: booking.taxPercentage,
      bookingAmount: booking.bookingAmount,
    };
  });

  return successResponse(
    res,
    {
      bookings: results,
      totalCount,
      page: pageNum,
      limit: limitNum,
    },
    200
  );
});

export const getAllBookedPropertiesAdmin = catchAsyncError(
  async (req, res, next) => {
    const { role: userRole } = req.user;
    if (!req.user?.id) {
      return errorResponse(res, "User ID is missing", 400);
    }
    if (userRole !== "0") {
      return errorResponse(res, "Only admins can access", 403);
    }

    const {
      page = 1,
      limit = 10,
      propertyName,
      bookingPurpose,
      bookingStatus,
      bookingCreatedFrom,
      bookingCreatedTo,
      bookedFromDateFrom,
      bookedFromDateTo,
      bookedUptoDateFrom,
      bookedUptoDateTo,
      bookingAmountMin,
      bookingAmountMax,
    } = req.body;

    const pageNum = parseInt(page);
    const limitNum = parseInt(limit);
    const skip = (pageNum - 1) * limitNum;

    const anyFilterProvided = [
      propertyName,
      bookingPurpose,
      bookingStatus,
      bookingCreatedFrom,
      bookingCreatedTo,
      bookedFromDateFrom,
      bookedFromDateTo,
      bookedUptoDateFrom,
      bookedUptoDateTo,
      bookingAmountMin,
      bookingAmountMax,
    ].some(
      (filter) => filter !== undefined && filter !== null && filter !== ""
    );

    let bookingFilter = {};

    if (anyFilterProvided) {
      if (bookingPurpose) {
        bookingFilter.bookingPurpose = {
          $regex: bookingPurpose,
          $options: "i",
        };
      }
      if (bookingStatus) {
        bookingFilter.bookingStatus = bookingStatus;
      }
      if (bookingCreatedFrom || bookingCreatedTo) {
        bookingFilter.createdAt = {};
        if (bookingCreatedFrom)
          bookingFilter.createdAt.$gte = new Date(bookingCreatedFrom);
        if (bookingCreatedTo)
          bookingFilter.createdAt.$lte = new Date(bookingCreatedTo);
      }
      if (bookedFromDateFrom || bookedFromDateTo) {
        bookingFilter.bookedFromDate = {};
        if (bookedFromDateFrom)
          bookingFilter.bookedFromDate.$gte = bookedFromDateFrom;
        if (bookedFromDateTo)
          bookingFilter.bookedFromDate.$lte = bookedFromDateTo;
      }
      if (bookedUptoDateFrom || bookedUptoDateTo) {
        bookingFilter.bookedUptoDate = {};
        if (bookedUptoDateFrom)
          bookingFilter.bookedUptoDate.$gte = bookedUptoDateFrom;
        if (bookedUptoDateTo)
          bookingFilter.bookedUptoDate.$lte = bookedUptoDateTo;
      }
      if (bookingAmountMin || bookingAmountMax) {
        bookingFilter.bookingAmount = {};
        if (bookingAmountMin)
          bookingFilter.bookingAmount.$gte = Number(bookingAmountMin);
        if (bookingAmountMax)
          bookingFilter.bookingAmount.$lte = Number(bookingAmountMax);
      }
    }

    const bookings = await property_booking_details
      .find(bookingFilter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limitNum);

    const totalCount =
      await property_booking_details.countDocuments(bookingFilter);

    if (!bookings.length) {
      return successResponse(
        res,
        { bookings: [], totalCount, page: pageNum, limit: limitNum },
        200
      );
    }

    const propertyIds = bookings.map((b) => b.propertyId);
    const customerIds = bookings.map((b) => b.bookedBy);

    if (propertyName) {
      let propertyFilter = { _id: { $in: propertyIds } };
      propertyFilter.name = { $regex: propertyName, $options: "i" };

      const properties = await property_creation.find(propertyFilter);
      const propertyMap = new Map(properties.map((p) => [p._id.toString(), p]));

      const filteredBookings = bookings.filter((b) =>
        propertyMap.has(b.propertyId.toString())
      );

      const filteredCustomerIds = filteredBookings.map((b) => b.bookedBy);
      const customers = await customer_details.find(
        { _id: { $in: filteredCustomerIds } },
        { name: 1, email: 1, phoneNumber: 1 }
      );
      const customerMap = new Map(customers.map((c) => [c._id.toString(), c]));

      const results = filteredBookings.map((booking) => {
        const property = propertyMap.get(booking.propertyId.toString());
        const customer = customerMap.get(booking.bookedBy.toString());

        return {
          bookingRowIdMongoose: booking.propertyUniqueBookingId,
          bookingId: booking._id,

          propertyName: property?.name || "Unknown",
          customerDetails: {
            name: customer?.name || "Unknown",
            email: customer?.email || "Unknown",
            phone: customer?.phoneNumber || "Unknown",
          },
          bookingCancelledBy: booking.cancelledBy,

          propertyId: booking.propertyId,
          propertyLocation: property?.address || "Unknown",
          location: property?.address || "Unknown",
          bookingCreatedAt: booking.createdAt,
          daysLeftForCancellation: booking.daysLeftForCancellation || 0,
          cancelDate: booking.cancellationDate,
          cancelReason: booking.cancellationReason,
          bookingPurpose: booking.bookingPurpose,
          bookingFromDate: booking.bookedFromDate,
          bookingUptoDate: booking.bookedUptoDate,
          bookedForDaysCount: booking.bookedForDaysCount,
          bookingStatus: booking.bookingStatus,
          baseAmount: booking.baseAmount,
          taxAmount: booking.taxAmount,
          taxPercentage: booking.taxPercentage,
          bookingAmount: booking.bookingAmount,
        };
      });

      return successResponse(
        res,
        {
          bookings: results,
          totalCount,
          page: pageNum,
          limit: limitNum,
        },
        200
      );
    }

    const properties = await property_creation.find({
      _id: { $in: propertyIds },
    });
    const customers = await customer_details.find(
      { _id: { $in: customerIds } },
      { name: 1, email: 1, phoneNumber: 1 }
    );
    const propertyMap = new Map(properties.map((p) => [p._id.toString(), p]));
    const customerMap = new Map(customers.map((c) => [c._id.toString(), c]));

    const results = bookings.map((booking) => {
      const property = propertyMap.get(booking.propertyId.toString());
      const customer = customerMap.get(booking.bookedBy.toString());

      return {
        bookingRowIdMongoose: booking.propertyUniqueBookingId,
        bookingId: booking._id,

        propertyName: property?.name || "Unknown",
        customerDetails: {
          name: customer?.name || "Unknown",
          email: customer?.email || "Unknown",
          phone: customer?.phoneNumber || "Unknown",
        },
        propertyId: booking.propertyId,
        propertyLocation: property?.address || "Unknown",
        location: property?.address || "Unknown",
        bookingCreatedAt: booking.createdAt,
        bookingCancelledBy: booking.cancelledBy,

        daysLeftForCancellation: booking.daysLeftForCancellation || 0,
        cancelDate: booking.cancellationDate,
        cancelReason: booking.cancellationReason,
        bookingPurpose: booking.bookingPurpose,
        bookingFromDate: booking.bookedFromDate,
        bookingUptoDate: booking.bookedUptoDate,
        bookedForDaysCount: booking.bookedForDaysCount,
        bookingStatus: booking.bookingStatus,
        baseAmount: booking.baseAmount,
        taxAmount: booking.taxAmount,
        taxPercentage: booking.taxPercentage,
        bookingAmount: booking.bookingAmount,
      };
    });

    return successResponse(
      res,
      {
        bookings: results,
        totalCount,
        page: pageNum,
        limit: limitNum,
      },
      200
    );
  }
);
