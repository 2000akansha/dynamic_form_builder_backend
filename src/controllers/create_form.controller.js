import mongoose from "mongoose";
import { successResponse, errorResponse } from "../middleware/error.js";
import { Form } from "../models/form.js";

export const createForm = async (req, res) => {
  const session = await mongoose.startSession();
  session.startTransaction();

  try {
    const userId = req.user?.id;
    if (!userId) return errorResponse(res, "User ID missing", 400);

    const { title, description, maxFieldsAllowed, allowMultipleSubmission, requireLogin } =
      req.body;

    if (!title) return errorResponse(res, "Form title is required", 400);

    const newForm = await Form.create(
      [
        {
          title,
          description,
          createdBy: userId,
          maxFieldsAllowed: maxFieldsAllowed ?? 50,
          allowMultipleSubmission: allowMultipleSubmission ?? false,
          requireLogin: requireLogin ?? false,
        },
      ],
      { session }
    );

    await session.commitTransaction();
    return successResponse(res, "Form created successfully", newForm[0]);
  } catch (err) {
    await session.abortTransaction();
    return errorResponse(res, err.message, 500);
  } finally {
    session.endSession();
  }
};

export const getForms = async (req, res) => {
  try {
    const userId = req.user?.id;
    const query = { isDeleted: false };
    if (userId) query.createdBy = userId;
    const forms = await Form.find(query).sort({ createdAt: -1 });
    res.json({ forms });
  } catch (err) {
    errorResponse(res, err.message, 500);
  }
};

export const getForm = async (req, res) => {
  try {
    const form = await Form.findById(req.params.formId);
    if (!form) return errorResponse(res, "Form not found", 404);
    res.json({ form });
  } catch (err) {
    errorResponse(res, err.message, 500);
  }
};

export const updateForm = async (req, res) => {
  try {
    const updated = await Form.findByIdAndUpdate(req.params.formId, req.body, {
      new: true,
    });
    if (!updated) return errorResponse(res, "Form not found", 404);
    res.json({ form: updated });
  } catch (err) {
    errorResponse(res, err.message, 500);
  }
};

export const deleteForm = async (req, res) => {
  try {
    const deleted = await Form.findByIdAndUpdate(
      req.params.formId,
      { isDeleted: true },
      { new: true }
    );
    if (!deleted) return errorResponse(res, "Form not found", 404);
    res.json({ success: true });
  } catch (err) {
    errorResponse(res, err.message, 500);
  }
};

// Toggle publish status
export const publishForm = async (req, res) => {
  try {
    const { published } = req.body;
    const form = await Form.findByIdAndUpdate(
      req.params.formId,
      { published: !!published },
      { new: true }
    );
    if (!form) return errorResponse(res, "Form not found", 404);
    return successResponse(res, "Publish status updated", form);
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
};

// Assign users to a form
export const assignForm = async (req, res) => {
  try {
    const { userIds = [] } = req.body;
    const form = await Form.findByIdAndUpdate(
      req.params.formId,
      { assignedTo: Array.isArray(userIds) ? userIds : [] },
      { new: true }
    );
    if (!form) return errorResponse(res, "Form not found", 404);
    return successResponse(res, "Assignments updated", form);
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
};

// Available forms for a user: published OR assigned to user (not deleted)
export const getAvailableFormsForUser = async (req, res) => {
  try {
    const uid = req.user?.id;
    const query = uid
      ? {
          isDeleted: false,
          $or: [{ published: true }, { assignedTo: uid }],
        }
      : { isDeleted: false, published: true };
    const forms = await Form.find(query)
      .select("title description createdAt published")
      .sort({ createdAt: -1 });
    return res.json({ forms });
  } catch (err) {
    return errorResponse(res, err.message, 500);
  }
};
