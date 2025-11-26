import express from "express";
import {
  changePassword,
  loginUser,
  logout,
  refreshAccessToken,
  signupUser,
} from "../../controllers/userTasks/user.controller.js";
import requireAuth, { verifyToken } from "../../middleware/auth.js";
import {
  SEND_OTP,
  SEND_OTP_Login,
  userSignup,
  verifyPhoneOtpOnly,
  verifyPhoneOtpOnlySignup,
} from "../../controllers/customer/signup.js";
const router = express.Router();

router.post("/login", loginUser);
router.post("/register", signupUser);
router.post("/change-password", requireAuth, changePassword);
router.post("/send-otp", SEND_OTP);
router.post("/sendotp", SEND_OTP_Login);
router.post("/verify-otp", verifyPhoneOtpOnly);
router.post("/refresh", refreshAccessToken);
router.post("/verify-signup-otp", verifyPhoneOtpOnlySignup);
router.post("/sign-up", userSignup);
router.post("/logout", verifyToken, logout);

export default router;
