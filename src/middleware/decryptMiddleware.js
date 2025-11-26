import CryptoJS from "crypto-js";
import dotenv from "dotenv";
dotenv.config();
// Get secret key from environment variables
const SECRET_KEY = process.env.HMAC_SECRET_KEY;

// Function to decrypt data
const decryptData = (encryptedData) => {
  if (!SECRET_KEY) {
    throw new Error("HMAC_SECRET_KEY environment variable is not set");
  }

  try {
    const bytes = CryptoJS.AES.decrypt(encryptedData, SECRET_KEY);

    const decryptedData = bytes.toString(CryptoJS.enc.Utf8);

    if (!decryptedData) {
      throw new Error(
        "Failed to decrypt data - invalid encrypted string or wrong key"
      );
    }

    return decryptedData;
  } catch (error) {
    throw new Error(`Decryption failed: ${error.message}`);
  }
};

export default decryptData;
