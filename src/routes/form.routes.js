import express from "express";
const router = express.Router();
import {
  createFormFields,
  updateFormField,
  deleteFormField,
  getFormFields,
  reorderFormFields,
} from "../controllers/create_form_fields.controller.js";
import {
  createForm,
  updateForm,
  deleteForm,
  getForms,
  getForm,
  publishForm,
  assignForm,
  getAvailableFormsForUser,
} from "../controllers/create_form.controller.js";
import { verifyToken } from "../middleware/auth.js";

// POST /api/order-report
router.post("/create-form", verifyToken, createForm);

// POST /api/otp/report
router.post("/create-form-fields", verifyToken, createFormFields);

// Form CRUD
router.get("/", verifyToken, getForms);
router.get("/:formId", verifyToken, getForm);
router.put("/:formId", verifyToken, updateForm);
router.delete("/:formId", verifyToken, deleteForm);

// Publish/Assign
router.put("/:formId/publish", verifyToken, publishForm);
router.put("/:formId/assign", verifyToken, assignForm);

// Public/optional-auth available listing (published or assigned)
router.get("/available", getAvailableFormsForUser);

// Field CRUD
router.get("/:formId/fields", verifyToken, getFormFields);
router.put("/:formId/fields/:fieldId", verifyToken, updateFormField);
router.delete("/:formId/fields/:fieldId", verifyToken, deleteFormField);
router.post("/:formId/fields/reorder", verifyToken, reorderFormFields);

export default router;
