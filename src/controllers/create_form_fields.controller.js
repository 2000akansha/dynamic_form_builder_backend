import mongoose from "mongoose";
import { successResponse, errorResponse } from "../middleware/error.js";
import { FormField } from "../models/form_fields.js";
import { Form } from "../models/form.js";

export const createFormFields = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const userId = req.user?.id;
    if (!userId) return errorResponse(res, "User ID missing", 400);

    const { formId } = req.body;
    let { fields } = req.body;

    if (!formId) return errorResponse(res, "Form ID is required", 400);
    // Allow single field object as well as array of fields for flexibility
    if (!Array.isArray(fields)) {
      // When frontend sends a single object
      if (fields && typeof fields === "object") fields = [fields];
      else if (Object.keys(req.body || {}).length) {
        // Legacy shape where field properties are at root
        const {
          fieldLabel,
          fieldName,
          isMandatory,
          answerType,
          maxLength,
          order,
          options,
          validation,
          nestedFields,
        } = req.body;
        if (fieldLabel && fieldName && answerType) {
          fields = [
            {
              fieldLabel,
              fieldName,
              isMandatory,
              answerType,
              maxLength,
              order,
              options,
              validation,
              nestedFields,
            },
          ];
        }
      }
    }
    if (!Array.isArray(fields) || fields.length === 0) {
      return errorResponse(res, "Fields are required", 400);
    }

    // Check if form exists
    const form = await Form.findById(formId);
    if (!form) return errorResponse(res, "Form not found", 404);

    // Check maxFieldsAllowed condition
    const existingFieldCount = await FormField.countDocuments({ formId });
    const newCount = existingFieldCount + fields.length;

    if (newCount > form.maxFieldsAllowed) {
      return errorResponse(
        res,
        `Field limit exceeded. Max allowed: ${form.maxFieldsAllowed}`,
        400
      );
    }

    // transform each field (auto attach formId)
    const formattedFields = fields.map((field) => {
      // Basic validations
      if (!field.fieldLabel || !field.fieldName || !field.answerType) {
        throw new Error("Each field must have fieldLabel, fieldName and answerType");
      }
      if (["radio", "select", "checkbox"].includes(field.answerType)) {
        if (!Array.isArray(field.options) || field.options.length === 0) {
          throw new Error(
            `${field.answerType} type requires non-empty options array`
          );
        }
      }
      return {
        formId,
        fieldLabel: field.fieldLabel,
        fieldName: field.fieldName,
        isMandatory: field.isMandatory ?? false,
        answerType: field.answerType,
        maxLength: field.maxLength ?? null,
        order: field.order ?? 0,
        options: Array.isArray(field.options) ? field.options : [],
        validation: field.validation || {},
        fileConfig: field.fileConfig || undefined,
        nestedFields: Array.isArray(field.nestedFields)
          ? field.nestedFields
          : [],
      };
    });

    // insert many
    const addedFields = await FormField.insertMany(formattedFields, {
      session,
    });

    await session.commitTransaction();
    return successResponse(res, "Fields added successfully", addedFields);
  } catch (err) {
    await session.abortTransaction();
    return errorResponse(res, err.message, 500);
  } finally {
    session.endSession();
  }
};

export const getFormFields = async (req, res) => {
  try {
    const fields = await FormField.find({ formId: req.params.formId }).sort({
      order: 1,
    });
    res.json({ fields });
  } catch (err) {
    errorResponse(res, err.message, 500);
  }
};

export const updateFormField = async (req, res) => {
  try {
    const updated = await FormField.findByIdAndUpdate(
      req.params.fieldId,
      req.body,
      { new: true }
    );
    if (!updated) return errorResponse(res, "Field not found", 404);
    res.json({ field: updated });
  } catch (err) {
    errorResponse(res, err.message, 500);
  }
};

export const deleteFormField = async (req, res) => {
  try {
    await FormField.findByIdAndDelete(req.params.fieldId);
    res.json({ success: true });
  } catch (err) {
    errorResponse(res, err.message, 500);
  }
};

export const reorderFormFields = async (req, res) => {
  try {
    const { order } = req.body; // [{ fieldId, order }, ...]
    for (const item of order) {
      await FormField.findByIdAndUpdate(item.fieldId, { order: item.order });
    }
    res.json({ success: true });
  } catch (err) {
    errorResponse(res, err.message, 500);
  }
};

