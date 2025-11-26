import express from "express";
import { getOrderReport } from "../controllers/utilities/payment_report.js";
import { getOtpReport } from "../controllers/utilities/otp_report.js";

const router = express.Router();

// POST /api/order-report
router.post("/report", getOrderReport);

// POST /api/otp/report
router.post("/otp-report", getOtpReport);

export default router;
