import express from "express";
import {
  getSubmissions,
  getFormDefinition,
  submitForm,
  listForms,
  getAllSubmissionsForAdmin,
} from "../controllers/formSubmission.controller.js";
import requireAuth from "../middleware/auth.js";
import upload from "../middleware/multer.js";

const router = express.Router();

// Public: List forms
router.get("/", listForms);
// Public: Get form definition
router.get("/:formId", getFormDefinition);
// Public: Submit form
router.post("/:formId/submit", upload.any(), submitForm);
// Admin: List submissions
router.get("/:formId/submissions", requireAuth, getSubmissions);
// Admin: List all submissions across my forms
router.get("/all", requireAuth, getAllSubmissionsForAdmin);

export default router;
