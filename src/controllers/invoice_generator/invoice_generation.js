import ejs from "ejs";
import fs from "fs";
import path from "path";
import puppeteer from "puppeteer";
import mongoose from "mongoose";
import convertToINRWords, {
  formatAmount,
} from "../../utils/helperfunctions.js";
import property_booking_details from "../../models/property/property_booking_details.js";
import property_booking_payment_details from "../../models/paymentMaster/property_booking_payment_details.js";
import { errorResponse } from "../../middleware/error.js";
import customer_details from "../../models/auth/customer_details.js";
import { downloadReceiptLogger } from "../../middleware/logger.middleware.js";
import dotenv from "dotenv";
dotenv.config();

const formatDate = (dateString) => {
  return new Date(dateString).toLocaleString("en-IN", {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
};

const getTimestamp = () => {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, "0");
  const mm = String(now.getMonth() + 1).padStart(2, "0"); // Months start at 0
  const yyyy = now.getFullYear();
  const hh = String(now.getHours()).padStart(2, "0");
  const min = String(now.getMinutes()).padStart(2, "0");
  const ss = String(now.getSeconds()).padStart(2, "0");

  return `${dd}-${mm}-${yyyy}-${hh}${min}${ss}`;
};

const formatBookDate = (dateString) => {
  return new Date(dateString).toLocaleString("en-IN", {
    year: "numeric",
    month: "short",
    day: "2-digit",
  });
};
const sanitizeStringForInvoice = (str) => {
  if (typeof str !== "string") return str;
  str = str.replace(/<\s*script[^>]*>[\s\S]*?<\s*\/\s*script\s*>/gi, "");
  str = str.replace(/<\s*img[^>]*>/gi, "");
  str = str.replace(/\s(src|href)\s*=\s*("|')\s*https?:\/\/[^"']*\2/gi, "");
  str = str.replace(/https?:\/\/[^\s"'<>]+/gi, "[removed-url]");
  str = str.replace(/</g, "&lt;").replace(/>/g, "&gt;");
  return str;
};

const sanitizeObjectForInvoice = (obj) => {
  if (!obj || typeof obj !== "object") return obj;
  const out = Array.isArray(obj) ? [] : {};
  for (const key of Object.keys(obj)) {
    const val = obj[key];
    if (typeof val === "string") out[key] = sanitizeStringForInvoice(val);
    else if (typeof val === "object" && val !== null)
      out[key] = sanitizeObjectForInvoice(val);
    else out[key] = val;
  }
  return out;
};

export const downloadInvoice = async (req, res) => {
  let browser;
  try {
    const userId = req.user?.id;
    if (!userId) {
      downloadReceiptLogger.error("User ID missing in request");
      return errorResponse(res, "User ID is required", 400);
    }

    let { bookingId } = req.params;
    downloadReceiptLogger.info(
      ` Invoice request received. bookingId=${bookingId}`
    );

    if (!bookingId) {
      downloadReceiptLogger.error(" Booking ID missing in request");
      return errorResponse(res, "Booking ID is required", 400);
    }

    if (!mongoose.Types.ObjectId.isValid(bookingId)) {
      downloadReceiptLogger.error("Invalid booking ID format");
      return errorResponse(res, "Invalid booking ID", 400);
    }

    const safeBookingId = String(bookingId).replace(/[^a-zA-Z0-9_-]/g, "");

    const booking_details = await property_booking_details
      .findById(bookingId)
      .select(
        "bookedBy cancelledBy cancellationReason cancellationDate cancelledById bookedFromDate bookedUptoDate bookingPurpose taxPercentage bookingAmount baseAmount taxAmount bookingStatus before_roundoff_amount propertyUniqueBookingId"
      )
      .lean();

    if (!booking_details) {
      downloadReceiptLogger.error(` Booking not found. bookingId=${bookingId}`);
      return errorResponse(res, "Booking not found", 404);
    }

    const customer_details_model = await customer_details
      .findById(booking_details.bookedBy)
      .select("name phoneNumber email")
      .lean();

    let cancelledByDetails = {};
    if (
      booking_details.cancelledBy === "customer" &&
      booking_details.cancelledById
    ) {
      cancelledByDetails = await customer_details
        .findById(booking_details.cancelledById)
        .select("name phoneNumber email")
        .lean();
    } else if (booking_details.cancelledBy === "admin") {
      cancelledByDetails = { name: "Admin", phoneNumber: "N/A", email: "N/A" };
    }

    const booking_pay_details = await property_booking_payment_details
      .find({ propertyBookingDetailsId: bookingId })
      .select(
        "orderId paymentGatewayTxnId paymentAmount paymentStatus paymentDateTime transactionReference paymentMode amountToBeRefunded cancellationAmountCharge "
      )
      .lean();

    const formattedBooking = {
      ...booking_details,
      bookedFromDate: formatBookDate(booking_details.bookedFromDate),
      bookedUptoDate: formatBookDate(booking_details.bookedUptoDate),
      cancellationDate: formatDate(booking_details.cancellationDate) || "N/A",
      baseAmount: formatAmount(booking_details.baseAmount),
      taxAmount: formatAmount(booking_details.taxAmount),
      bookingAmount: formatAmount(Number(booking_details.bookingAmount)),
      beforeRoundoffAmount: formatAmount(
        Number(booking_details.before_roundoff_amount)
      ),
    };

    const formattedPayments = (booking_pay_details || []).map((p) => ({
      ...p,
      amountToBeRefunded: p.amountToBeRefunded
        ? formatAmount(p.amountToBeRefunded)
        : "₹ 0.00",
      cancellationAmountCharge: p.cancellationAmountCharge
        ? formatAmount(p.cancellationAmountCharge)
        : "₹ 0.00",
      paymentDateTime: formatDate(p.paymentDateTime),
    }));

    const latestPayment =
      formattedPayments.find((p) => p.paymentStatus === "paid") ||
      formattedPayments[0];

    const amountWords = convertToINRWords(booking_details.bookingAmount);
    const refAmountWords = latestPayment
      ? convertToINRWords(
          Number(
            (latestPayment.amountToBeRefunded || "₹ 0.00").replace(
              /[₹, ]/g,
              ""
            ) || 0
          )
        )
      : "Rupees Zero Only";

    const taxPercentage = booking_details.taxPercentage
      ? `${booking_details.taxPercentage}%`
      : "0%";

    const templateFolder = process.env.INVOICE_TEMPLATE_FOLDER;
    if (!templateFolder) {
      downloadReceiptLogger.error("INVOICE_TEMPLATE_FOLDER env not set");
      return errorResponse(res, "Server configuration error", 500);
    }

    const templatePath = path.resolve(templateFolder, "invoiceTemplate.ejs");
    if (!templatePath.startsWith(path.resolve(templateFolder))) {
      downloadReceiptLogger.error("Template path traversal attempt detected");
      return errorResponse(res, "Invalid template path", 500);
    }
    if (!fs.existsSync(templatePath)) {
      downloadReceiptLogger.error(
        ` Invoice template not found at ${templatePath}`
      );
      return errorResponse(res, "Invoice template not found", 500);
    }

    const template = fs.readFileSync(templatePath, "utf-8");

    const safeBooking = sanitizeObjectForInvoice(formattedBooking);
    const safePayments = Array.isArray(formattedPayments)
      ? formattedPayments.map(sanitizeObjectForInvoice)
      : [];
    const safeCustomer = sanitizeObjectForInvoice(customer_details_model || {});
    const safeCancelledByDetails = sanitizeObjectForInvoice(
      cancelledByDetails || {}
    );

    const html = ejs.render(template, {
      booking: {
        ...safeBooking,
        taxPercentage,
        status: booking_details.bookingStatus,
      },
      payments: safePayments,
      customer: safeCustomer,
      cancelledByDetails: safeCancelledByDetails,
      amountWords,
      refAmountWords,
    });

    const allowedDomains = ["sdajk.erent.co.in", "data:", "file:", "localhost"];

    browser = await puppeteer.launch({
      headless: "new",
      executablePath: process.env.PUPPETEER_EXECUTABLE_PATH,
      args: [
        "--no-sandbox",
        "--disable-setuid-sandbox",
        "--disable-web-security",
        "--allow-running-insecure-content",
      ],
    });

    const page = await browser.newPage();

    await page.setRequestInterception(true);
    page.on("request", (reqIntercept) => {
      const url = reqIntercept.url();
      const hostname = (() => {
        try {
          return new URL(url).hostname;
        } catch {
          return null;
        }
      })();

      if (
        !hostname ||
        allowedDomains.some((domain) =>
          hostname.endsWith(domain.replace(/^\./, ""))
        ) ||
        url.startsWith("data:") ||
        url.startsWith("file:")
      ) {
        reqIntercept.continue();
      } else {
        reqIntercept.abort();
      }
    });

    await page.setViewport({ width: 1200, height: 800 });
    await page.setContent(html, { waitUntil: "networkidle0" });

    const pdfBuffer = await page.pdf({ format: "A4" });
    await browser.close();
    browser = null;

    const invoiceDir = process.env.INVOICE_FOLDER;
    const invoiceDirResolved = path.resolve(invoiceDir);
    if (!fs.existsSync(invoiceDirResolved)) {
      fs.mkdirSync(invoiceDirResolved, { recursive: true });
    }

    const timestamp = getTimestamp();
    const fileName = `Invoice_SDA-${safeBookingId}-${timestamp}.pdf`;
    const filePath = path.resolve(invoiceDirResolved, fileName);

    if (!filePath.startsWith(invoiceDirResolved)) {
      downloadReceiptLogger.error("❌ File path traversal attempt detected");
      return errorResponse(res, "Invalid file path", 400);
    }

    fs.writeFileSync(filePath, pdfBuffer);

    downloadReceiptLogger.info(
      `Invoice generated & saved. bookingId=${bookingId}, file=${filePath}`
    );

    res.writeHead(200, {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename=${fileName}`,
      "Content-Length": pdfBuffer.length,
    });
    res.end(pdfBuffer);
  } catch (error) {
    downloadReceiptLogger.error(
      ` Error generating invoice: ${error.stack || error}`
    );
    try {
      if (browser) await browser.close();
    } catch (e) {}
    return errorResponse(res, "Failed to generate invoice", 500);
  }
};
