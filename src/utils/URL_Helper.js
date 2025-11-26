// src/utils/urlHelper.js

/**
 * Generates the base URL dynamically from the request
 * Supports both HTTP/1.1 and HTTP/2
 * @param {Object} req - Express request object
 * @returns {string} Base URL (e.g., https://example.com or http://localhost:3000)
 */
export const getBaseURL = (req) => {
  // Get protocol - checks for proxy headers first
  const protocol =
    req.secure ||
    req.headers["x-forwarded-proto"] === "https" ||
    req.protocol === "https"
      ? "https"
      : "http";

  // Get host - checks for proxy headers first
  const host =
    req.headers["x-forwarded-host"] || req.headers.host || req.hostname;

  return `${protocol}://${host}`;
};

/**
 * Generates the full URL from a relative path
 * @param {Object} req - Express request object
 * @param {string} relativePath - Relative path (e.g., /uploads/acitve_property_image_folder)
 * @returns {string} Full URL (e.g., https://example.com/uploads/acitve_property_image_folder)
 */
export const getFullURL = (req, relativePath) => {
  const baseURL = getBaseURL(req);
  // Remove leading slash from relativePath if present to avoid double slashes
  const cleanPath = relativePath.startsWith("/")
    ? relativePath
    : `/${relativePath}`;
  return `${baseURL}${cleanPath}`;
};
