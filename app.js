import dotenv from "dotenv";
dotenv.config();
import express from "express";
import path from "path";
import fs from "fs";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import compression from "compression";
import hpp from "hpp";
import mongoSanitize from "express-mongo-sanitize";
import xssClean from "xss-clean";
import sanitizeHtml from "sanitize-html";
import { fileURLToPath } from "url";
import csrfRouter from "./src/routes/csrf/csrf.js";
import userRouter from "./src/routes/authentication/user.routes.js";
import propertyRouter from "./src/routes/properties/properties.js";
import orderReportRoutes from "./src/routes/payment_audit_receipt.js";
import paymentRouter from "./src/routes/Razorpay_Payments/paymentRoutes.js";
import deleteCustomerRouter from "./src/routes/Url_Utilities/delete_customer.js";
import formRouter from "./src/routes/form.routes.js";
import formSubmissionRouter from "./src/routes/formSubmission.routes.js";
import { testUploadRouter } from "./src/middleware/multer.js";
import { errorMiddleware } from "./src/middleware/error.js";
import verifyHmac from "./src/middleware/verifyHmac.js";
import { startEmailProcessor } from "./src/controllers/Jobs/emailJobs.js";
import {
  autoUnlockStaleBookings,
  updateDaysLeftForCancellation,
} from "./src/middleware/cron.js";
import {
  logReqRes,
  morganMiddleware,
} from "./src/middleware/logger.middleware.js";
import { disallowMaliciousCode } from "./src/utils/helperfunctions.js";

const app = express();

app.use((req, res, next) => {
  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");

  res.setHeader("X-XSS-Protection", "1; mode=block");

  next();
});

app.use(morganMiddleware);
app.use(logReqRes());

app.disable("x-powered-by");

app.use((req, res, next) => {
  res.removeHeader("Server");
  res.setHeader("Server", "secure");
  next();
});

const allowedOrigins = process.env.TRUSTED_ORIGINS
  ? process.env.TRUSTED_ORIGINS.split(",")
  : [];

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Configure uploads directory
const uploadsDir = path.join(process.cwd(), 'uploads');
console.log(`Serving static files from: ${uploadsDir}`);

// Ensure uploads directory exists
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true, mode: 0o755 });
  console.log(`Created uploads directory: ${uploadsDir}`);
}

// Set proper permissions for uploads directory
fs.chmodSync(uploadsDir, 0o755);

// Serve static files from uploads directory
const staticOptions = {
  setHeaders: (res, filePath) => {
    // Set CORS headers
    res.set({
      'Access-Control-Allow-Origin': '*',
      'Cross-Origin-Resource-Policy': 'cross-origin',
      'Cache-Control': 'public, max-age=31536000',
      'Access-Control-Expose-Headers': 'Content-Disposition'
    });
    
    // Log file access
    console.log(`Serving file: ${filePath}`);
  }
};

// Serve static files from the root uploads directory
app.use('/uploads', express.static(uploadsDir, staticOptions));

// Handle 404 for static files
app.use('/uploads', (req, res, next) => {
  const filePath = path.join(uploadsDir, req.path);
  
  fs.access(filePath, fs.constants.F_OK, (err) => {
    if (err) {
      console.error('File not found:', req.path);
      return res.status(404).json({ 
        success: false, 
        message: 'File not found',
        path: req.path
      });
    }
    next();
  });
});

// Test upload endpoint
app.use('/api/test', testUploadRouter);

app.use((req, res, next) => {
  if (req.url.endsWith(".pdf") || req.url.includes("/order/download")) {
    const safeFileName = path.basename(req.url);
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${safeFileName}"`
    );
    res.setHeader("Content-Type", "application/pdf");
    return next();
  }
  next();
});

app.use(cookieParser());
app.use(express.json({ limit: "10kb" }));
app.use(express.urlencoded({ extended: true, limit: "10kb" }));

app.use(
  cors({
    origin: function (origin, callback) {
      if (!origin) return callback(null, true);
      if (allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error("Not allowed by CORS"));
      }
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "DELETE", "OPTIONS", "HEAD"],
    allowedHeaders: [
      "Content-Type",
      "Authorization",
      "X-Requested-With",
      "x-razorpay-signature",
      "skipauth",
      "x-signature",
      "Accept",
      "x-csrf-token",
      // Allow Google identity headers from the frontend
      "X-Google-Id-Token",
      "X-Google-Email",
      "X-Google-Name",
    ],
  })
);
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: [
          "'self'",
          "https://accounts.google.com",
          "https://apis.google.com",
          ...allowedOrigins,
        ],
        styleSrc: ["'self'", ...allowedOrigins],
        imgSrc: [
          "'self'",
          "data:",
          "blob:",
          "https:",
          "https://sdajk.erent.co.in:3016",
          ...allowedOrigins,
        ],
        connectSrc: [
          "'self'",
          "https://accounts.google.com",
          "https://apis.google.com",
          ...allowedOrigins,
        ],
        fontSrc: ["'self'", "data:", ...allowedOrigins],
        objectSrc: ["'none'"],
        frameAncestors: ["'self'"],
        frameSrc: [
          "'self'",
          "https://accounts.google.com",
          "https://*.gstatic.com",
        ],
      },
    },
    crossOriginEmbedderPolicy: false,
    crossOriginOpenerPolicy: false,
    crossOriginResourcePolicy: { policy: "cross-origin" },
    hidePoweredBy: true,
    xssFilter: false,
    noCache: false,
  })
)
;
app.use((req, res, next) => {
  if (req.url.endsWith(".pdf") || req.url.includes("/order/download")) {
    return next();
  }
  mongoSanitize()(req, res, () => {
    xssClean()(req, res, () => {
      hpp()(req, res, next);
    });
  });
});

app.use((req, res, next) => {
  if (req.url.endsWith(".pdf") || req.url.includes("/order/download")) {
    return next();
  }
  return compression()(req, res, next);
});

app.use((req, res, next) => {
  if (
    req.body &&
    typeof req.body === "object" &&
    !(req.url.endsWith(".pdf") || req.url.includes("/order/download"))
  ) {
    for (const key in req.body) {
      const fieldValue = req.body[key];

      const violation = disallowMaliciousCode(fieldValue, key);
      if (violation) {
        return res.status(400).json({ error: violation });
      }

      if (typeof fieldValue === "string") {
        req.body[key] = sanitizeHtml(fieldValue, {
          allowedTags: [],
          allowedAttributes: {},
        });
      }
    }
  }
  next();
});

app.use((req, res, next) => {
  if (req.is("multipart/form-data")) return next();
  if (req.url.startsWith("/uploads")) return next();
  if (req.url.endsWith(".pdf") || req.url.includes("/order/download"))
    return next();
  return verifyHmac(req, res, next);
});

const generalLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 200,
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      message: "Too many requests from this IP, try again later.",
    });
  },
});

app.use(generalLimiter);
const SpecialLimiter = rateLimit({
  windowMs: 1 * 60 * 1000,
  max: 20,
  handler: (req, res) => {
    res.status(429).json({
      success: false,
      message: "Too many requests from this IP, try again later.",
    });
  },
});

app.use(morganMiddleware);
app.use(logReqRes());

app.use("/api/v1", csrfRouter);
app.use((req, res, next) => {
  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");

  res.setHeader("X-XSS-Protection", "1; mode=block");

  next();
});

app.use("/api/v1/user", SpecialLimiter, userRouter);
app.use("/api/v1/properties", propertyRouter);
app.use("/api/v1/payment", SpecialLimiter, paymentRouter);
app.use("/api/v1/order", orderReportRoutes);
app.use("/api/v1/customer", deleteCustomerRouter);
app.use("/api/v1/form", formRouter);
app.use("/api/v1/formSubmission", formSubmissionRouter);
startEmailProcessor();
updateDaysLeftForCancellation.start();

export const safeJoin = (base, target, allowedExt = []) => {
  if (!base || !path.isAbsolute(base)) {
    throw new Error("Base must be an absolute path.");
  }

  if (!/^[a-zA-Z0-9._-]+$/.test(target)) {
    throw new Error("Invalid characters in target path.");
  }

  if (allowedExt.length && !allowedExt.includes(path.extname(target))) {
    throw new Error("Disallowed file extension.");
  }

  const resolvedBase = path.resolve(base);
  const resolvedTarget = path.resolve(resolvedBase, target);

  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw new Error("Path traversal attempt detected.");
  }

  if (!fs.existsSync(resolvedTarget)) {
    throw new Error("File does not exist.");
  }

  return resolvedTarget;
};

const validTypes = ["orders", "payments", "security_alert"];

const paymentsLogsBase = process.env.PAYMENTS_LOGS_DIR;

app.get("/paymentslogs/:type", (req, res) => {
  const { type } = req.params;

  if (!validTypes.includes(type)) {
    return res
      .status(400)
      .send("Invalid type. Use 'orders', 'payments' or 'security_alert'.");
  }

  let logDir;
  try {
    logDir = safeJoin(paymentsLogsBase, type);
  } catch (err) {
    return res.status(400).send(err.message);
  }

  if (!fs.existsSync(logDir)) {
    return res.status(404).send("Log directory not found.");
  }

  const files = fs.readdirSync(logDir);
  const list = files
    .map(
      (file) =>
        `<li><a href="/paymentslogs/${type}/${file}" target="_blank">${file}</a></li>`
    )
    .join("");

  res.send(`
    <html>
      <head><title>${type} Logs</title></head>
      <body>
        <h2>${type} Logs - All Users</h2>
        <ul>${list}</ul>
      </body>
    </html>
  `);
});
app.get("/paymentslogs/:type/:filename", (req, res) => {
  const { type, filename } = req.params;

  if (!validTypes.includes(type)) {
    return res.status(400).send("Invalid log type.");
  }

  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
    return res.status(400).send("Invalid filename.");
  }

  let filePath;
  try {
    filePath = safeJoin(path.join(paymentsLogsBase, type), filename);
  } catch (err) {
    return res.status(400).send(err.message);
  }

  if (!fs.existsSync(filePath)) {
    return res.status(404).send("Log file not found.");
  }

  res.setHeader("Content-Type", "text/plain");
  const logContent = fs.readFileSync(filePath, "utf8");
  res.send(logContent);
});

app.get("/paymentslogs/:type/:filename", (req, res) => {
  const { type, filename } = req.params;

  if (!validTypes.includes(type)) {
    return res
      .status(400)
      .send("Invalid type. Use 'orders', 'payments' or 'security_alert'.");
  }

  if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
    return res.status(400).send("Invalid filename.");
  }

  const dirPath = safeJoin(paymentsLogsBase, type);
  const filePath = safeJoin(dirPath, filename, [".log"]);

  if (!filePath.startsWith(dirPath)) {
    return res.status(400).send("Path traversal attempt detected.");
  }

  if (!fs.existsSync(filePath))
    return res.status(404).send("Log file not found.");

  const logContent = fs.readFileSync(filePath, "utf8");
  res.setHeader("Content-Type", "text/plain");
  res.send(logContent);
});

const middlewareLogsDir = process.env.MIDDLEWARE_LOGS_DIR;
app.get("/logs", (req, res) => {
  if (!fs.existsSync(middlewareLogsDir))
    return res.status(404).send("Middleware logs directory not found.");

  const files = fs
    .readdirSync(middlewareLogsDir)
    .filter((f) => f.endsWith(".log"));
  const list = files
    .map(
      (file) => `<li><a href="/logs/${file}" target="_blank">${file}</a></li>`
    )
    .join("");
  res.send(`
    <html>
      <head><title>Middleware Logs</title></head>
      <body>
        <h2>Date-wise Middleware Logs</h2>
        <ul>${list}</ul>
      </body>
    </html>
  `);
});

app.get("/logs/:file", (req, res) => {
  const { file } = req.params;

  if (!/^[a-zA-Z0-9._-]+\.log$/.test(file)) {
    return res.status(400).send("Invalid log file name.");
  }

  const filePath = safeJoin(middlewareLogsDir, file);

  if (!filePath.startsWith(middlewareLogsDir)) {
    return res.status(400).send("Path traversal attempt detected.");
  }

  if (!fs.existsSync(filePath))
    return res.status(404).send("Log file not found.");

  const logContent = fs.readFileSync(filePath, "utf8");
  res.setHeader("Content-Type", "text/plain");
  res.send(logContent);
});

const downloadReceiptLogsDir = process.env.DOWNLOAD_RECEIPT_LOGS_DIR;

app.get("/downloadReceiptLogs", (req, res) => {
  if (!fs.existsSync(downloadReceiptLogsDir))
    return res.status(404).send("Download receipt logs directory not found.");

  const files = fs
    .readdirSync(downloadReceiptLogsDir)
    .filter((f) => f.endsWith(".log"));
  const list = files
    .map(
      (file) =>
        `<li><a href="/downloadReceiptLogs/${file}" target="_blank">${file}</a></li>`
    )
    .join("");
  res.send(`
    <html>
      <head><title>Download Receipt Logs</title></head>
      <body>
        <h2>Download Receipt Logs</h2>
        <ul>${list}</ul>
      </body>
    </html>
  `);
});

app.get("/downloadReceiptLogs/:file", (req, res) => {
  const { file } = req.params;

  if (!/^[a-zA-Z0-9._-]+\.log$/.test(file)) {
    return res.status(400).send("Invalid log file name.");
  }

  const filePath = safeJoin(downloadReceiptLogsDir, file);

  if (!filePath.startsWith(downloadReceiptLogsDir)) {
    return res.status(400).send("Path traversal attempt detected.");
  }

  if (!fs.existsSync(filePath))
    return res.status(404).send("Log file not found.");

  const logContent = fs.readFileSync(filePath, "utf8");
  res.setHeader("Content-Type", "text/plain");
  res.send(logContent);
});

app.use((req, res, next) => {
  res.status(404).json({
    success: false,
    message: "Route does not exist.",
  });
});
app.use(errorMiddleware);
autoUnlockStaleBookings();
export default app;
