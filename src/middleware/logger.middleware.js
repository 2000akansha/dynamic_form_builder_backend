// import express from "express";
// import winston from "winston";
// import morgan from "morgan";
// import path from "path";
// import fs from "fs";
// import { fileURLToPath } from "url";
// import { format } from "winston";
// import DailyRotateFile from "winston-daily-rotate-file";
// import geoip from "geoip-lite";

// // Handle __dirname for ES module
// const __filename = fileURLToPath(import.meta.url);
// const __dirname = path.dirname(__filename);

// // Ensure main logs directory exists
// const logDir = path.resolve(__dirname, "logs");
// if (!fs.existsSync(logDir)) {
//   fs.mkdirSync(logDir, { recursive: true });
// }

// // Pretty JSON log format
// const logFormat = format.combine(
//   format.timestamp(),
//   format.printf(({ timestamp, level, message, ...meta }) => {
//     return JSON.stringify({ timestamp, level, message, ...meta }, null, 4);
//   })
// );

// // -------------------
// // 📌 General Logger (captures info & error)
// // -------------------
// const logger = winston.createLogger({
//   level: "info", // logs everything from info & error
//   format: logFormat,
//   transports: [
//     new DailyRotateFile({
//       filename: path.join(logDir, "requests-%DATE%.log"),
//       datePattern: "YYYY-MM-DD",
//       zippedArchive: true,
//       maxSize: "20m",
//       maxFiles: "15d",
//     }),
//     new winston.transports.Console(), // keep console output too
//   ],
// });

// // -------------------
// // 📌 Download Receipt Logger
// // -------------------
// const downloadReceiptLogDir = path.resolve(logDir, "downloadReceiptLog");
// if (!fs.existsSync(downloadReceiptLogDir)) {
//   fs.mkdirSync(downloadReceiptLogDir, { recursive: true });
// }

// const downloadReceiptLogger = winston.createLogger({
//   level: "info",
//   format: logFormat,
//   transports: [
//     new DailyRotateFile({
//       filename: path.join(downloadReceiptLogDir, "downloadReceipt-%DATE%.log"),
//       datePattern: "YYYY-MM-DD",
//       zippedArchive: true,
//       maxSize: "20m",
//       maxFiles: "15d",
//     }),
//     new winston.transports.Console(),
//   ],
// });

// // -------------------
// // 📌 Override console.log & console.error globally
// // -------------------
// console.log = (...args) => {
//   logger.info(
//     args.map((a) => (typeof a === "object" ? JSON.stringify(a) : a)).join(" ")
//   );
// };
// console.error = (...args) => {
//   logger.error(
//     args.map((a) => (typeof a === "object" ? JSON.stringify(a) : a)).join(" ")
//   );
// };

// // -------------------
// // 📌 Request-Response logger middleware (errors only)
// // -------------------
// export function logReqRes() {
//   let serialNumber = 1;

//   return (req, res, next) => {
//     const originalEnd = res.end;
//     let responseBody = "";

//     res.end = function (chunk, encoding, callback) {
//       if (chunk) {
//         responseBody += chunk instanceof Buffer ? chunk.toString() : chunk;
//       }

//       let parsedRes;
//       try {
//         parsedRes = JSON.parse(responseBody);
//       } catch {
//         parsedRes = {};
//       }

//       const sanitize = (obj) => {
//         if (obj && typeof obj === "object") {
//           for (const key in obj) {
//             if (
//               ["password", "passwordConfirmation", "POCpassword"].includes(key)
//             ) {
//               delete obj[key];
//             } else if (typeof obj[key] === "object") {
//               sanitize(obj[key]);
//             }
//           }
//         }
//         return obj;
//       };

//       const userId = req.user?.id || "No user found";
//       let ip = req.headers["x-forwarded-for"]
//         ? req.headers["x-forwarded-for"].split(",")[0]
//         : req.ip || req.connection.remoteAddress;

//       const geo = geoip.lookup(ip);
//       const location = geo ? `${geo.city}, ${geo.country}` : "Unknown";

//       const fullUrl = `${req.protocol}://${req.get("host")}${req.originalUrl}`;

//       const logData = {
//         SerialNumber: serialNumber++,
//         message: `${req.method} ${req.originalUrl} ${res.statusCode}`,
//         userId,
//         URL: fullUrl,
//         reqBody: sanitize({ ...req.body }),
//         resBody: sanitize({ ...parsedRes }),
//         ip,
//         location,
//       };

//       // // Only log errors
//       // if (res.statusCode >= 400) {
//       //   logger.error(logData);
//       // }

//       // Log everything, mark by level
//       if (res.statusCode >= 400) {
//         logger.error(logData);
//       } else {
//         logger.info(logData);
//       }

//       originalEnd.call(this, chunk, encoding, callback);
//     };

//     next();
//   };
// }

// // -------------------
// // 📌 Morgan logger for access logs (errors only)
// // -------------------
// const morganMiddleware = morgan("combined", {
//   skip: (req, res) => res.statusCode < 400,
//   stream: {
//     write: (message) => logger.error(message.trim()),
//   },
// });

// // -------------------
// // 📌 Exports
// // -------------------
// export { logger, morganMiddleware, downloadReceiptLogger };

import winston from "winston";
import path from "path";
import fs from "fs";
import { format } from "winston";
import DailyRotateFile from "winston-daily-rotate-file";
import geoip from "geoip-lite";
import morgan from "morgan";

// -------------------
// 📌 Log directories
// -------------------
const logDir = path.resolve("logs");
if (!fs.existsSync(logDir)) fs.mkdirSync(logDir, { recursive: true });

const downloadReceiptLogDir = path.resolve(logDir, "downloadReceiptLog");
if (!fs.existsSync(downloadReceiptLogDir))
  fs.mkdirSync(downloadReceiptLogDir, { recursive: true });

// -------------------
// 📌 Log format
// -------------------
const logFormat = format.combine(
  format.timestamp(),
  format.printf(({ timestamp, level, message, ...meta }) => {
    return JSON.stringify({ timestamp, level, message, ...meta }, null, 4);
  })
);

// -------------------
// 📌 General logger
// -------------------
const logger = winston.createLogger({
  level: "info",
  format: logFormat,
  transports: [
    new DailyRotateFile({
      filename: path.join(logDir, "requests-%DATE%.log"),
      datePattern: "YYYY-MM-DD",
      zippedArchive: true,
      maxSize: "20m",
      maxFiles: "15d",
    }),
  ],
});

// -------------------
// 📌 Download receipt logger
// -------------------
const downloadReceiptLogger = winston.createLogger({
  level: "info",
  format: logFormat,
  transports: [
    new DailyRotateFile({
      filename: path.join(downloadReceiptLogDir, "downloadReceipt-%DATE%.log"),
      datePattern: "YYYY-MM-DD",
      zippedArchive: true,
      maxSize: "20m",
      maxFiles: "15d",
    }),
  ],
});

// -------------------
// 📌 Morgan middleware for HTTP requests (errors only)
// -------------------
const morganMiddleware = morgan("combined", {
  skip: (req, res) => res.statusCode < 400,
  stream: {
    write: (message) => logger.error(message.trim()),
  },
});

// -------------------
// 📌 Express request-response logger middleware
// -------------------
function logReqRes() {
  let serialNumber = 1;

  return (req, res, next) => {
    const originalEnd = res.end;
    let responseBody = "";

    res.end = function (chunk, encoding, callback) {
      if (chunk)
        responseBody += chunk instanceof Buffer ? chunk.toString() : chunk;

      let parsedRes;
      try {
        parsedRes = JSON.parse(responseBody);
      } catch {
        parsedRes = {};
      }

      const sanitize = (obj) => {
        if (obj && typeof obj === "object") {
          for (const key in obj) {
            if (
              ["password", "passwordConfirmation", "POCpassword"].includes(key)
            ) {
              delete obj[key];
            } else if (typeof obj[key] === "object") {
              sanitize(obj[key]);
            }
          }
        }
        return obj;
      };

      const userId = req.user?.id || "No user";
      const ip =
        req.headers["x-forwarded-for"]?.split(",")[0] ||
        req.ip ||
        req.connection.remoteAddress;
      const geo = geoip.lookup(ip);
      const location = geo ? `${geo.city}, ${geo.country}` : "Unknown";
      const fullUrl = `${req.protocol}://${req.get("host")}${req.originalUrl}`;

      const logData = {
        SerialNumber: serialNumber++,
        message: `${req.method} ${req.originalUrl} ${res.statusCode}`,
        userId,
        URL: fullUrl,
        reqBody: sanitize({ ...req.body }),
        resBody: sanitize({ ...parsedRes }),
        ip,
        location,
      };

      if (res.statusCode >= 400) {
        logger.error(logData);
      } else {
        logger.info(logData);
      }

      originalEnd.call(this, chunk, encoding, callback);
    };

    next();
  };
}

// -------------------
// 📌 Exports
// -------------------
export { logger, downloadReceiptLogger, logReqRes, morganMiddleware };
