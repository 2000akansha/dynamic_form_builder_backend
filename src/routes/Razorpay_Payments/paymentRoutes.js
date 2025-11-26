import express from "express";
import {
  createOrder,
  // saveBookingDetailsPriorPayment,
  verifyPayment,
} from "../../controllers/Razorpay_Payment/razorpayController.js";
import { PaymentRequireAuth } from "../../middleware/auth.js";
import { bookingQueueMiddleware } from "../../middleware/Request_Queue.js";
const router = express.Router();

router.post("/create-order", PaymentRequireAuth, createOrder);
router.post("/verify-payment", express.json(), verifyPayment);
router.post(
  "/save-booking-details-prior-payment",
  PaymentRequireAuth,
  bookingQueueMiddleware
  // saveBookingDetailsPriorPayment
);
// router.post("/initiate-hosted", initiateHostedCheckout);
export default router;
