import {
  createProperty,
  createPropertyRule,
  getAllBookedPropertiesAdmin,
  getAllProperties,
  getMyBookedProperties,
} from "../../controllers/property_master/property.js";

import express from "express";
import requireAuth, {
  AllTypeUserRequireAuth,
  PaymentRequireAuth,
} from "../../middleware/auth.js";
import upload from "../../middleware/multer.js";
import {
  createPropertyPurpose,
  getAllPurpose,
} from "../../controllers/property_master/property_purpose.js";
import {
  cancelBooking,
  getBookingDetails,
} from "../../controllers/property_master/bookings.js";
import { downloadInvoice } from "../../controllers/invoice_generator/invoice_generation.js";
const router = express.Router();

router.post(
  "/create-properties",
  requireAuth,
  upload.array("photo", 5),
  createProperty
);
router.post("/get-all-properties", getAllProperties);
router.post("/create-property-purpose", createPropertyPurpose);
router.get("/get-all-purpose", getAllPurpose);

router.post("/create-property-rule-master", requireAuth, createPropertyRule);

router.post(
  "/get-my-booked-properties",
  PaymentRequireAuth,
  getMyBookedProperties
);

router.post(
  "/get-all-booked-properties-admin",
  requireAuth,
  getAllBookedPropertiesAdmin
);

router.post("/cancel-booking", AllTypeUserRequireAuth, cancelBooking);

router.post(
  "/get-property-booking-details",
  AllTypeUserRequireAuth,
  getBookingDetails
);

router.get("/bookings/:bookingId/receipt", requireAuth, downloadInvoice);

export default router;
