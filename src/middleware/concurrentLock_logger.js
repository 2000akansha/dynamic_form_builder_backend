// // logger.concurrentLock.js
// import winston from "winston";
// import path from "path";
// import fs from "fs";
// import DailyRotateFile from "winston-daily-rotate-file";

// // Directory for concurrent lock logs
// const concurrentLockDir = path.resolve("src/middleware/logs/concurrent_lock");
// if (!fs.existsSync(concurrentLockDir))
//   fs.mkdirSync(concurrentLockDir, { recursive: true });

// // Log format
// const logFormat = winston.format.combine(
//   winston.format.timestamp(),
//   winston.format.printf(({ timestamp, level, message, meta }) => {
//     return JSON.stringify({ timestamp, level, message, ...meta }, null, 4);
//   })
// );

// // Logger
// const concurrentLockLogger = winston.createLogger({
//   level: "info",
//   format: logFormat,
//   transports: [
//     new DailyRotateFile({
//       filename: path.join(concurrentLockDir, "concurrentLock-%DATE%.log"),
//       datePattern: "YYYY-MM-DD",
//       zippedArchive: true,
//       maxSize: "20m",
//       maxFiles: "30d",
//     }),
//     new winston.transports.Console(), // optional: log to console too
//   ],
// });

// export default concurrentLockLogger;
