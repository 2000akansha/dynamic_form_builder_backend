import { Form } from "../models/form.js";
import { FormField } from "../models/form_fields.js";
import FormSubmission from "../models/formSubmission.js";
import Joi from "joi";
import jwt from "jsonwebtoken";
import path from 'path';
import fs from 'fs';
import User from "../models/auth/userCred.model.js";
import { OAuth2Client } from "google-auth-library";
import customer_details from "../models/auth/customer_details.js";

const googleClientId = process.env.GOOGLE_CLIENT_ID || "";
const googleClient = googleClientId ? new OAuth2Client(googleClientId) : null;

/**
 * Get the public URL for an uploaded file
 * @param {string} filename - The name of the file
 * @param {boolean} isFormField - Whether this is a form field image
 * @returns {string} The full public URL to access the file
 */
const getFileUrl = (filename, isFormField = false) => {
  if (!filename) return null;
  
  // Extract just the filename if a full path is provided
  const baseFilename = path.basename(filename);
  
  // For form field images, use the form images URL
  if (isFormField || 
      (typeof filename === 'string' && 
       (filename.includes('signPhoto') || filename.includes('idCard')))) {
    const baseUrl = process.env.BACKEND_URL || 'http://localhost:1059';
    return `${baseUrl.replace(/\/+$/, '')}/uploads/form_images/${baseFilename}`;
  }
  
  // For other uploaded files, use the main uploads directory
  const baseUrl = process.env.BACKEND_URL || 'http://localhost:1059';
  return `${baseUrl.replace(/\/+$/, '')}/uploads/${baseFilename}`;
};

export { getFileUrl };

// Process file paths to include full URLs
const isFileString = (str) => {
  if (typeof str !== 'string') return false;
  return (
    str.startsWith('idCard_') ||
    str.startsWith('signPhoto_') ||
    str.includes('_unknown.') ||
    /\.[a-zA-Z0-9]+$/.test(str) ||
    /^[a-f0-9]+_\d+_/.test(str)  // Matches patterns like: abc123_1234567890_
  );
};

const processFileUrls = (obj, isFormField = false) => {
  if (!obj) return obj;
  
  if (Array.isArray(obj)) {
    return obj.map(item => {
      if (typeof item === 'string' && isFileString(item)) {
        return getFileUrl(item, true);
      }
      return processFileUrls(item, isFormField);
    });
  } 
  
  if (obj && typeof obj === 'object') {
    const result = {};
    for (const [key, value] of Object.entries(obj)) {
      if (Array.isArray(value)) {
        result[key] = value.map(item => {
          if (typeof item === 'string' && isFileString(item)) {
            return getFileUrl(item, true);
          }
          return processFileUrls(item, isFormField);
        });
      } else if (typeof value === 'string' && isFileString(value)) {
        result[key] = getFileUrl(value, true);
      } else if (value && typeof value === 'object') {
        result[key] = processFileUrls(value, isFormField);
      } else {
        result[key] = value;
      }
    }
    return result;
  }
  
  if (typeof obj === 'string' && isFileString(obj)) {
    return getFileUrl(obj, true);
  }
  
  return obj;
};

async function verifyGoogleIdToken(idToken) {
  if (!googleClient) return null;
  try {
    const ticket = await googleClient.verifyIdToken({ idToken, audience: googleClientId });
    const payload = ticket.getPayload();
    if (!payload) return null;
    return {
      email: payload.email || "",
      name: payload.name || payload.given_name || "",
      sub: payload.sub,
      email_verified: payload.email_verified
    };
  } catch (e) {
    return null;
  }
}

// Public: List available forms
export const listForms = async (req, res) => {
  try {
    const forms = await Form.find({ isDeleted: false, published: true })
      .select("title description version createdAt")
      .sort({ createdAt: -1 });
    res.json({ forms });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const getFormDefinition = async (req, res) => {
  try {
    const form = await Form.findById(req.params.formId);
    if (!form) return res.status(404).json({ error: "Form not found" });
    const fields = await FormField.find({ formId: form._id }).sort({
      order: 1,
    });
    res.json({ form, fields });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

export const submitForm = async (req, res) => {
  try {
    const form = await Form.findById(req.params.formId);
    if (!form) return res.status(404).json({ error: "Form not found" });
    const fields = await FormField.find({ formId: form._id });

    // Process uploaded files
    const processedFiles = {};
    if (req.files && req.files.length > 0) {
      console.log('Processing uploaded files:', req.files);
      
      for (const file of req.files) {
        try {
          // Get the field name from the fieldname (handling array fields like 'images[]')
          const fieldName = file.fieldname.replace(/\[\d*\]$/, '');
          const isArrayField = file.fieldname.endsWith('[]');
          
          console.log(`Processing file for field: ${fieldName} (array: ${isArrayField})`);
          
          // Initialize array if it doesn't exist
          if (!processedFiles[fieldName]) {
            processedFiles[fieldName] = isArrayField ? [] : null;
          }
          
          const fileInfo = {
            filename: file.filename,
            originalname: file.originalname,
            mimetype: file.mimetype,
            size: file.size,
            path: file.path,
            url: getFileUrl(file.filename, false)
          };
          
          console.log(`File info for ${fieldName}:`, fileInfo);
          
          // Handle both single file and array of files
          if (isArrayField) {
            processedFiles[fieldName].push(fileInfo);
          } else {
            processedFiles[fieldName] = fileInfo;
          }
        } catch (error) {
          console.error('Error processing file:', file.originalname, error);
          // Continue processing other files even if one fails
        }
      }
    }

    // If form requires login, validate token and resolve user
    let submitter = null;
    if (form.requireLogin) {
      try {
        // 1) Try app session token (cookie or Authorization header)
        const cookieToken = req.cookies?.accessToken;
        let token = cookieToken;
        if (!token && req.headers?.authorization) {
          const parts = String(req.headers.authorization).split(" ");
          token = parts.length === 2 ? parts[1] : null;
        }

        if (token) {
          const decoded = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET);
          let u = null;
          if (decoded.role === "2") {
            u = await customer_details.findById(decoded.id).select("_id name email");
          } else {
            u = await User.findById(decoded.id).select("_id name email");
          }
          if (!u) return res.status(401).json({ error: "User not found. Please re-login." });
          submitter = { userId: u._id, name: u.name || "", email: u.email || "" };
        } else {
          // 2) Try Google ID token header as an alternative login method
          const gIdToken = req.headers["x-google-id-token"];
          if (typeof gIdToken === "string" && gIdToken.length > 0) {
            const verified = await verifyGoogleIdToken(gIdToken);
            if (verified && verified.email) {
              submitter = { name: verified.name || "", email: verified.email };
            }
          }

          if (!submitter) {
            return res.status(401).json({ error: "Please log in to submit this form" });
          }
        }
      } catch (e) {
        return res.status(401).json({ error: "Invalid or expired session. Please log in." });
      }
    }
    // If not login-required and client provided Google identity headers, record them
    if (!submitter) {
      const gEmail = req.headers["x-google-email"];
      const gName = req.headers["x-google-name"];
      if (gEmail || gName) {
        submitter = {
          email: typeof gEmail === "string" ? gEmail : "",
          name: typeof gName === "string" ? gName : "",
        };
      }
    }

    // If Google identity headers are present, override/augment email/name
    {
      const gEmail = req.headers["x-google-email"];
      const gName = req.headers["x-google-name"];
      if (submitter && (gEmail || gName)) {
        submitter.email = typeof gEmail === "string" && gEmail ? gEmail : (submitter.email || "");
        submitter.name = typeof gName === "string" && gName ? gName : (submitter.name || "");
      }
    }

    // Build Joi schema dynamically for NON-file fields only
    const schemaObj = {};
    const fileFields = new Map();
    fields.forEach((field) => {
      if (["image", "images"].includes(field.answerType)) {
        fileFields.set(field.fieldName, field);
        return; // skip body validation for file fields, handled via req.files
      }
      let validator;
      switch (field.answerType) {
        case "text":
        case "textarea":
          validator = Joi.string();
          if (field.validation?.min)
            validator = validator.min(field.validation.min);
          if (field.validation?.max)
            validator = validator.max(field.validation.max);
          if (field.validation?.regex)
            validator = validator.pattern(new RegExp(field.validation.regex));
          break;
        case "number":
          validator = Joi.number();
          if (field.validation?.min)
            validator = validator.min(field.validation.min);
          if (field.validation?.max)
            validator = validator.max(field.validation.max);
          break;
        case "email":
          validator = Joi.string().email();
          break;
        case "date":
          validator = Joi.date();
          break;
        case "checkbox":
          validator = Joi.array().items(Joi.string());
          break;
        case "radio":
        case "select":
          validator = Joi.string().valid(...field.options);
          break;
        default:
          validator = Joi.any();
      }
      if (field.isMandatory) validator = validator.required();
      schemaObj[field.fieldName] = validator;
    });
    const schema = Joi.object(schemaObj);
    const { error, value } = schema.validate(req.body);
    if (error) {
      return res.status(400).json({ error: error.details.map((d) => d.message) });
    }

    // Validate nested fields based on selected option for radio/select
    for (const field of fields) {
      if (["radio", "select"].includes(field.answerType) && Array.isArray(field.nestedFields) && field.nestedFields.length) {
        const selected = value[field.fieldName];
        const match = field.nestedFields.find((nf) => nf.option === selected);
        if (match && Array.isArray(match.fields)) {
          // Build nested schema
          const nestedSchemaObj = {};
          match.fields.forEach((nf) => {
            let nv;
            switch (nf.answerType) {
              case "text":
              case "textarea":
                nv = Joi.string();
                if (nf.validation?.min) nv = nv.min(nf.validation.min);
                if (nf.validation?.max) nv = nv.max(nf.validation.max);
                if (nf.validation?.regex) nv = nv.pattern(new RegExp(nf.validation.regex));
                break;
              case "number":
                nv = Joi.number();
                if (nf.validation?.min) nv = nv.min(nf.validation.min);
                if (nf.validation?.max) nv = nv.max(nf.validation.max);
                break;
              case "email":
                nv = Joi.string().email();
                break;
              case "date":
                nv = Joi.date();
                break;
              case "checkbox":
                nv = Joi.array().items(Joi.string());
                break;
              case "radio":
              case "select":
                nv = Joi.string().valid(...(nf.options || []));
                break;
              default:
                nv = Joi.any();
            }
            if (nf.isMandatory) nv = nv.required();
            nestedSchemaObj[nf.fieldName] = nv;
          });
          const nestedSchema = Joi.object(nestedSchemaObj);
          const nestedPayload = req.body; // nested fields are flat in same payload
          const nestedValidation = nestedSchema.validate(nestedPayload);
          if (nestedValidation.error) {
            return res.status(400).json({
              error: nestedValidation.error.details.map((d) => d.message),
            });
          }
        }
      }
    }

    // Incorporate files for image/images fields
    const files = Array.isArray(req.files) ? req.files : [];
    const filesByField = files.reduce((acc, f) => {
      acc[f.fieldname] = acc[f.fieldname] || [];
      acc[f.fieldname].push(f);
      return acc;
    }, {});

    const answers = { ...value };
    for (const field of fields) {
      if (["image", "images"].includes(field.answerType)) {
        const uploaded = filesByField[field.fieldName] || [];
        const cfg = field.fileConfig || {};
        const maxCount = field.answerType === "images" ? (cfg.maxCount || 5) : 1;
        const maxSizeBytes = (cfg.maxSizeMB || 5) * 1024 * 1024;

        if (field.isMandatory && uploaded.length === 0) {
          return res.status(400).json({ error: [`${field.fieldLabel} is required`] });
        }
        if (uploaded.length > maxCount) {
          return res.status(400).json({ error: [`Too many files for ${field.fieldLabel}. Max ${maxCount}`] });
        }
        for (const f of uploaded) {
          if (cfg.allowedTypes && Array.isArray(cfg.allowedTypes) && cfg.allowedTypes.length) {
            if (!cfg.allowedTypes.includes(f.mimetype)) {
              return res.status(400).json({ error: [`Invalid file type for ${field.fieldLabel}`] });
            }
          }
          if (f.size > maxSizeBytes) {
            return res.status(400).json({ error: [`File too large for ${field.fieldLabel}. Max ${cfg.maxSizeMB || 5}MB`] });
          }
        }
        // Store only the filename, not the full path
        const fileNames = uploaded.map((f) => f.filename).filter(Boolean);
        if (field.answerType === "image") {
          answers[field.fieldName] = fileNames[0] || null;
        } else {
          answers[field.fieldName] = fileNames;
        }
      }
    }

    // Process file paths in answers to include full URLs
    const processAnswerFiles = (answers) => {
      if (!answers) return answers;
      
      const processed = {};
      for (const [key, value] of Object.entries(answers)) {
        if (Array.isArray(value)) {
          // Handle array of files
          processed[key] = value.map(item => 
            typeof item === 'string' && 
            (key.toLowerCase().includes('image') || 
             key.toLowerCase().includes('file') ||
             key.toLowerCase().includes('doc'))
              ? getFileUrl(item, true)
              : item
          );
        } else if (typeof value === 'string' && 
                  (key.toLowerCase().includes('image') || 
                   key.toLowerCase().includes('file') ||
                   key.toLowerCase().includes('doc'))) {
          // Always use the form images URL for form submissions
          processed[key] = getFileUrl(value, true);
        } else {
          processed[key] = value;
        }
      }
      return processed;
    };

    // Save submission
    const submission = new FormSubmission({
      formId: form._id,
      answers,
      submittedBy: {
        userId: submitter?.userId || null,
        name: submitter?.name || 'Anonymous',
        email: submitter?.email || null,
      },
      ip: req.ip,
      version: 1,
    });

    await submission.save();
    
    // Create response with full URLs for files
    const response = submission.toObject();
    response.answers = processAnswerFiles(response.answers);
    
    res.status(201).json({
      success: true,
      message: "Form submitted successfully",
      submissionId: submission._id,
      submission: response
    });
  } catch (err) {
    console.error("Error submitting form:", err);
    const errorMessage = process.env.NODE_ENV === 'production' 
      ? 'Failed to submit form. Please try again.' 
      : err.message;
    res.status(500).json({ 
      success: false, 
      error: "Failed to submit form", 
      message: errorMessage 
    });
  }
};

export const getSubmissions = async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const p = Math.max(1, parseInt(page));
    const l = Math.min(100, Math.max(1, parseInt(limit)));
    const q = { formId: req.params.formId };
    const BASE_URL = process.env.BACKEND_URL || 'http://localhost:1059';
    
    const [items, total] = await Promise.all([
      FormSubmission.find(q)
        .sort({ submittedAt: -1 })
        .skip((p - 1) * l)
        .limit(l)
        .lean(),
      FormSubmission.countDocuments(q),
    ]);

    // Process file URLs for each submission
    const submissions = items.map(submission => {
      const processedAnswers = { ...submission.answers };
      
      // Process each field in answers
      // Object.entries(processedAnswers).forEach(([key, value]) => {
      //   if (Array.isArray(value)) {
      //     processedAnswers[key] = value.map(item => 
      //       typeof item === 'string' && 
      //       (key.toLowerCase().includes('image') || 
      //        key.toLowerCase().includes('file') ||
      //        key.toLowerCase().includes('photo') ||
      //        key.toLowerCase().includes('doc'))
      //         ? getFileUrl(item, true)
      //         : item
      //     );
      //   } else if (typeof value === 'string' && 
      //             (key.toLowerCase().includes('image') || 
      //              key.toLowerCase().includes('file') ||
      //              key.toLowerCase().includes('photo') ||
      //              key.toLowerCase().includes('doc'))) {
      //     processedAnswers[key] = getFileUrl(value, true);
      //   }
      // });



      Object.entries(processedAnswers).forEach(([key, value]) => {
        if (Array.isArray(value)) {
          processedAnswers[key] = value.map(item =>
            typeof item === "string" && isFileString(item)
              ? getFileUrl(item, true)
              : item
          );
        } else if (typeof value === "string" && isFileString(value)) {
          processedAnswers[key] = getFileUrl(value, true);
        }
      });
      
      return {
        ...submission,
        answers: processedAnswers
      };
    });

    res.json({ 
      submissions, 
      total, 
      page: p, 
      limit: l 
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

// Admin: all submissions for forms created by the current user
export const getAllSubmissionsForAdmin = async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const p = Math.max(1, parseInt(page));
    const l = Math.min(100, Math.max(1, parseInt(limit)));
    const userId = req.user?.id;
    const BASE_URL = process.env.BACKEND_URL || 'http://localhost:1059';
    
    if (!userId) return res.status(401).json({ error: "Unauthorized" });

    // Find form ids created by this admin
    const adminForms = await Form.find({ createdBy: userId, isDeleted: false }).select("_id title");
    const formIds = adminForms.map((f) => f._id);
    
    if (formIds.length === 0) {
      return res.json({ submissions: [], total: 0, page: p, limit: l });
    }

    const pipeline = [
      { $match: { formId: { $in: formIds } } },
      { $sort: { submittedAt: -1 } },
      { $skip: (p - 1) * l },
      { $limit: l },
      {
        $lookup: {
          from: "forms",
          localField: "formId",
          foreignField: "_id",
          as: "form",
        },
      },
      { $unwind: "$form" },
      {
        $project: {
          _id: 1,
          formId: 1,
          answers: 1,
          submittedBy: 1,
          submittedAt: 1,
          ip: 1,
          version: 1,
          formTitle: "$form.title",
        },
      },
    ];

    const [submissions, total] = await Promise.all([
      FormSubmission.aggregate(pipeline),
      FormSubmission.countDocuments({ formId: { $in: formIds } }),
    ]);

    // Process file URLs for each submission
    const processedSubmissions = submissions.map(submission => {
      const processedAnswers = { ...submission.answers };
      
      // Process each field in answers
      Object.entries(processedAnswers).forEach(([key, value]) => {
        if (Array.isArray(value)) {
          processedAnswers[key] = value.map(item => 
            typeof item === 'string' && 
            (key.toLowerCase().includes('image') || 
             key.toLowerCase().includes('file') ||
             key.toLowerCase().includes('photo') ||
             key.toLowerCase().includes('doc'))
              ? getFileUrl(item, true)
              : item
          );
        } else if (typeof value === 'string' && 
                  (key.toLowerCase().includes('image') || 
                   key.toLowerCase().includes('file') ||
                   key.toLowerCase().includes('photo') ||
                   key.toLowerCase().includes('doc'))) {
          processedAnswers[key] = getFileUrl(value, true);
        }
      });

      return {
        ...submission,
        answers: processedAnswers
      };
    });

    res.json({ 
      submissions: processedSubmissions, 
      total, 
      page: p, 
      limit: l 
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};
