import express from "express";
import requireAuth, { verifyToken } from "../../middleware/auth.js";
import { deleteByMobile } from "../../URL_utilities/customer_deletion.js";

const router = express.Router();

// Dev/UAT/Local: no password
// Prod: password query param required
router.get("/delete/:mobileNumber", deleteByMobile);

export default router;
