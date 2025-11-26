// import crypto from "crypto";
// import dotenv from "dotenv";
// import Redis from "ioredis"; // For nonce storage
// dotenv.config();

// const SECRET_KEY_BASE64 = process.env.AES_GCM_KEY_BASE64;
// if (!SECRET_KEY_BASE64) {
//   throw new Error("AES_GCM_KEY_BASE64 not set in environment variables");
// }
// const AES_KEY = Buffer.from(SECRET_KEY_BASE64, "base64");

// // ✅ Connect to Redis for nonce tracking
// const redis = new Redis(process.env.REDIS_URL);

// /**
//  * Decrypt AES-256-GCM payload from frontend
//  * Payload structure: { ct: "<base64>", iv: "<base64>" }
//  * Expected fields after decryption: username, password, role, captchaToken, nonce, timestamp
//  */
// export const decryptAESMiddleware = async (req, res, next) => {
//   try {
//     const { ct, iv } = req.body;
//     if (!ct || !iv) {
//       return res
//         .status(400)
//         .json({ status: "error", message: "Missing ct or iv in request" });
//     }

//     const encryptedBuffer = Buffer.from(ct, "base64");
//     const ivBuffer = Buffer.from(iv, "base64");

//     // AES-GCM auth tag is last 16 bytes
//     const authTag = encryptedBuffer.slice(encryptedBuffer.length - 16);
//     const ciphertext = encryptedBuffer.slice(0, encryptedBuffer.length - 16);

//     const decipher = crypto.createDecipheriv("aes-256-gcm", AES_KEY, ivBuffer);
//     decipher.setAuthTag(authTag);

//     const decryptedBuffer = Buffer.concat([
//       decipher.update(ciphertext),
//       decipher.final(),
//     ]);

//     const payload = JSON.parse(decryptedBuffer.toString("utf8"));

//     // ✅ Nonce and timestamp validation
//     const { username, password, role, captchaToken, nonce, timestamp } =
//       payload;

//     // Log each field individually
//     console.log("Decrypted Payload Fields:");
//     console.log("Username:", username);
//     console.log("Password:", password);
//     console.log("Role:", role);
//     console.log("Captcha Token:", captchaToken);
//     console.log("Nonce:", nonce);
//     console.log("Timestamp:", timestamp);

//     if (!nonce) {
//       return res
//         .status(400)
//         .json({ status: "error", message: "Missing nonce in payload" });
//     }

//     // Check Redis if nonce already exists → prevent replay attacks
//     const exists = await redis.get(`login_nonce:${nonce}`);
//     if (exists) {
//       return res
//         .status(400)
//         .json({ status: "error", message: "Replay attack detected" });
//     }

//     // Optional timestamp check: max 5 minutes
//     const now = Date.now();
//     if (!timestamp || now - timestamp > 5 * 60 * 1000) {
//       return res
//         .status(400)
//         .json({ status: "error", message: "Request expired" });
//     }

//     // Store nonce in Redis with 5-minute TTL
//     await redis.set(`login_nonce:${nonce}`, "1", "EX", 5 * 60);

//     // ✅ Replace req.body with decrypted payload
//     req.body = payload;

//     next();
//   } catch (err) {
//     console.error("Decryption error:", err);
//     return res.status(400).json({
//       status: "error",
//       message: "AES Decryption failed: " + err.message,
//     });
//   }
// };

// // import crypto from "crypto";
// // import dotenv from "dotenv";
// // import Redis from "ioredis"; // For nonce storage
// // dotenv.config();

// // const SECRET_KEY_BASE64 = process.env.AES_GCM_KEY_BASE64;
// // if (!SECRET_KEY_BASE64) {
// //   throw new Error("AES_GCM_KEY_BASE64 not set in environment variables");
// // }
// // const AES_KEY = Buffer.from(SECRET_KEY_BASE64, "base64");

// // // ✅ Connect to Redis for nonce tracking
// // const redis = new Redis(process.env.REDIS_URL);

// // /**
// //  * Decrypt AES-256-GCM payload from frontend
// //  * Payload structure: { ct: "<base64>", iv: "<base64>" }
// //  * Expected fields after decryption: username, password, role, captchaToken, nonce, timestamp
// //  */
// // export const decryptAESMiddleware = async (req, res, next) => {
// //   try {
// //     const { ct, iv } = req.body;
// //     if (!ct || !iv) {
// //       return res
// //         .status(400)
// //         .json({ status: "error", message: "Missing ct or iv in request" });
// //     }

// //     const encryptedBuffer = Buffer.from(ct, "base64");
// //     const ivBuffer = Buffer.from(iv, "base64");

// //     // AES-GCM auth tag is last 16 bytes
// //     const authTag = encryptedBuffer.slice(encryptedBuffer.length - 16);
// //     const ciphertext = encryptedBuffer.slice(0, encryptedBuffer.length - 16);

// //     const decipher = crypto.createDecipheriv("aes-256-gcm", AES_KEY, ivBuffer);
// //     decipher.setAuthTag(authTag);

// //     const decryptedBuffer = Buffer.concat([
// //       decipher.update(ciphertext),
// //       decipher.final(),
// //     ]);

// //     const payload = JSON.parse(decryptedBuffer.toString("utf8"));

// //     // ✅ Nonce and timestamp validation
// //     const { nonce, timestamp } = payload;
// //     if (!nonce) {
// //       return res
// //         .status(400)
// //         .json({ status: "error", message: "Missing nonce in payload" });
// //     }

// //     // Check Redis if nonce already exists → prevent replay attacks
// //     const exists = await redis.get(`login_nonce:${nonce}`);
// //     if (exists) {
// //       return res
// //         .status(400)
// //         .json({ status: "error", message: "Replay attack detected" });
// //     }

// //     // Optional timestamp check: max 5 minutes
// //     const now = Date.now();
// //     if (!timestamp || now - timestamp > 5 * 60 * 1000) {
// //       return res
// //         .status(400)
// //         .json({ status: "error", message: "Request expired" });
// //     }

// //     // Store nonce in Redis with 5-minute TTL
// //     await redis.set(`login_nonce:${nonce}`, "1", "EX", 5 * 60);

// //     // ✅ Replace req.body with decrypted payload
// //     req.body = payload;

// //     console.log("Decrypted payload with nonce:", req.body);

// //     next();
// //   } catch (err) {
// //     console.error("Decryption error:", err);
// //     return res.status(400).json({
// //       status: "error",
// //       message: "AES Decryption failed: " + err.message,
// //     });
// //   }
// // };
