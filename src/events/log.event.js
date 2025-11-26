import { appEmitter } from "./eventEmitter.js";
import { logActivity } from "../services/logService.js"; // Service to save logs to DB or elsewhere

appEmitter.onEvent("log.activity", async (payload) => {
  try {
    const {
      userId, // User ID
      activityType, // Type of activity (e.g., 'login', 'logout', 'failed-login')
      details = {}, // Additional details (e.g., IP, device, etc.)
      timestamp = new Date(), // Activity timestamp
    } = payload;

    await logActivity({
      userId,
      activityType,
      details,
      timestamp,
    });
  } catch (err) {}
});
