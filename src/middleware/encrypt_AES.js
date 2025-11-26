// // utils/encryptResponse.js
// import crypto from "crypto";
// import dotenv from "dotenv";
// dotenv.config();

// const SECRET_KEY_BASE64 = process.env.AES_GCM_KEY_BASE64;
// if (!SECRET_KEY_BASE64) {
//   throw new Error("AES_GCM_KEY_BASE64 not set in environment variables");
// }
// const AES_KEY = Buffer.from(SECRET_KEY_BASE64, "base64");

// export const encryptResponse = (payload) => {
//   const iv = crypto.randomBytes(12);

//   const cipher = crypto.createCipheriv("aes-256-gcm", AES_KEY, iv);
//   const encrypted = Buffer.concat([
//     cipher.update(JSON.stringify(payload), "utf8"),
//     cipher.final(),
//   ]);
//   const authTag = cipher.getAuthTag();

//   const encryptedBuffer = Buffer.concat([encrypted, authTag]);

//   return {
//     ct: encryptedBuffer.toString("base64"),
//     iv: iv.toString("base64"),
//   };
// };
