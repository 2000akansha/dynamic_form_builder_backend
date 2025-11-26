import { saveBookingDetailsPriorPayment } from "../controllers/Razorpay_Payment/razorpayController.js";

const bookingQueue = [];
let processing = false;

// Function to print current queue
function logQueueState() {}

// Function to process the queue sequentially
async function processQueue() {
  if (processing || bookingQueue.length === 0) {
    if (bookingQueue.length === 0) return;
  }

  processing = true;

  // Dequeue the first request
  const { req, res } = bookingQueue.shift();

  try {
    await saveBookingDetailsPriorPayment(req, res);
  } catch (err) {
    if (!res.headersSent) {
      res.status(500).json({ success: false, message: err.message });
    }
  } finally {
    processing = false;
    processQueue();
  }
}

export const bookingQueueMiddleware = (req, res, next) => {
  bookingQueue.push({ req, res });

  logQueueState();

  processQueue();
};
