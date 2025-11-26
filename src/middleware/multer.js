import multer from "multer";
import path from "path";
import crypto from "crypto";
import fs from "fs";
import dotenv from "dotenv";
dotenv.config();

// Base upload directory - using absolute path
const baseDir = path.resolve(process.cwd(), 'uploads');

// Ensure directory exists with proper permissions
const ensureDirExists = (dir) => {
  try {
    if (!fs.existsSync(dir)) {
      console.log(`Creating directory: ${dir}`);
      fs.mkdirSync(dir, { recursive: true, mode: 0o755 });
      console.log(`Directory created: ${dir}`);
    } else {
      console.log(`Directory already exists: ${dir}`);
      // Ensure directory is writable
      fs.accessSync(dir, fs.constants.W_OK);
    }
    // Ensure correct permissions
    fs.chmodSync(dir, 0o755);
  } catch (error) {
    console.error(`Error ensuring directory ${dir} exists:`, error);
    throw error;
  }
};

// Create uploads directory if it doesn't exist
ensureDirExists(baseDir);

// Set file size limit to 10MB (in bytes)
const fileSizeLimit = 10 * 1024 * 1024;

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    try {
      // Determine the destination directory based on the field name
      let destDir = baseDir;
      if (file.fieldname.includes('signPhoto') || file.fieldname.includes('idCard')) {
        destDir = path.join(baseDir, 'form_images');
      }
      
      ensureDirExists(destDir);
      console.log(`Uploading file to: ${destDir}`);
      cb(null, destDir);
    } catch (error) {
      console.error('Error in destination callback:', error);
      cb(error);
    }
  },

  filename: (req, file, cb) => {
    try {
      const randomNumber = crypto.randomBytes(4).toString("hex");
      const timestamp = Date.now();
      const ext = path.extname(file.originalname).toLowerCase();
      const userId = req.user?.id || "anonymous";
      const sanitizedFieldname = file.fieldname.replace(/[^a-zA-Z0-9]/g, '_');
      
      // Create a clean filename
      const finalFilename = `${sanitizedFieldname}_${timestamp}_${randomNumber}${ext}`;

      // Determine the public URL path based on the field name
      const isFormImage = file.fieldname.includes('signPhoto') || file.fieldname.includes('idCard');
      const publicPath = isFormImage ? 'form_images' : 'uploads';
      
      // Attach metadata to file object for later use
      file.uploadedPath = path.join(publicPath, finalFilename);
      file.publicUrl = `/uploads/${publicPath}/${finalFilename}`;

      console.log(`Processing file upload: ${file.originalname} -> ${file.uploadedPath}`);
      cb(null, finalFilename);
    } catch (err) {
      console.error('Error generating filename:', err);
      cb(new Error("Error processing file upload"), null);
    }
  },
});

// File filter to restrict uploads to allowed types
const fileFilter = (req, file, cb) => {
  const allowedMimeTypes = [
    'image/jpeg',
    'image/png',
    'image/gif',
    'image/webp',
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  ];

  const maxFileSize = 10 * 1024 * 1024; // 10MB

  // Check file type
  if (!allowedMimeTypes.includes(file.mimetype)) {
    console.error(`Rejected file: ${file.originalname} - Invalid file type: ${file.mimetype}`);
    return cb(new Error(`Invalid file type. Allowed types: ${allowedMimeTypes.join(', ')}`), false);
  }

  // Check file size
  if (file.size > maxFileSize) {
    console.error(`Rejected file: ${file.originalname} - File too large: ${file.size} bytes`);
    return cb(new Error(`File too large. Maximum size is ${maxFileSize / (1024 * 1024)}MB`), false);
  }

  console.log(`Accepted file: ${file.originalname} (${file.mimetype}, ${file.size} bytes)`);
  cb(null, true);
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: fileSizeLimit,
  },
  onError: function(err, next) {
    console.error('Multer error:', err);
    next(err);
  }
});

// Add a simple test endpoint to verify uploads
import express from 'express';
const router = express.Router();

router.post('/test-upload', upload.single('testFile'), (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: 'No file uploaded' });
  }
  res.json({
    message: 'File uploaded successfully',
    file: req.file,
    path: req.file.path
  });
});

export { upload, router as testUploadRouter };

export default upload;
