import Queue from "../../models/queue/mailQueue.js";
import { getTemplateHtml } from "../../template/mailTemplate.js";
import dotenv from "dotenv";
import nodemailer from "nodemailer";

dotenv.config();

// Initialize SMTP Transport for ZeptoMail
const transport = nodemailer.createTransport({
  host: "smtp.zeptomail.in",
  port: 587, // TLS port, which is commonly used for ZeptoMail
  auth: {
    user: process.env.ZEPTO_SMTP_USER, // Use the ZeptoMail API Key as the user
    pass: process.env.ZEPTO_API_KEY, // Same API Key as password (if ZeptoMail requires this)
  },
});

const processEmailQueue = async () => {
  try {
    const emails = await Queue.find({
      status: "0", // Pending emails
      scheduledAt: { $lte: new Date() },
      isLocked: false,
    }).sort({ priority: 1, scheduledAt: 1 });

    if (emails.length === 0) {
      return;
    }

    for (const email of emails) {
      try {
        await Queue.updateOne(
          { _id: email._id },
          {
            $set: {
              isLocked: true,
              status: "1", // Mark as processing
              lastRunAt: new Date(),
            },
          }
        );

        const html = getTemplateHtml(email.emailType, email.payload);
        if (!html)
          throw new Error(`Missing template for type: ${email.emailType}`);

        // SMTP send
        const mailOptions = {
          from: `"Srinagar Development Authority" <${process.env.SENDER_MAIL_ID}>`, // Use the sender email from env
          to: email.receiverMailId,
          subject: email.subject || "Notification from YourApp",
          html,
        };

        const info = await transport.sendMail(mailOptions);

        // Store the emailReference (messageId) for future updates via webhook
        await Queue.updateOne(
          { _id: email._id },
          {
            $set: {
              emailReference: info.messageId, // Store messageId as emailReference
              sentAt: new Date(),
              isLocked: false,
            },
          }
        );

        console
          .log
          // `✅ Email sent to ${process.env.receiverMailId}, emailReference: ${info.messageId}`
          ();
      } catch (err) {
        console.error(
          // `Email failed for ${process.env.receiverMailId}:`,
          err.message
        );
        const newAttempts = (email.attempts || 0) + 1;
        const shouldFail = newAttempts >= (email.maxAttempts || 5);

        await Queue.updateOne(
          { _id: email._id },
          {
            $set: {
              isLocked: false,
              status: shouldFail ? "3" : "0", // Retry or fail based on max attempts
            },
            $inc: { attempts: 1 },
            $push: {
              failure: {
                failureTime: new Date(),
                retryCount: newAttempts,
                errorMessage: err.message,
              },
            },
          }
        );
      }
    }
  } catch (err) {
    // console.error(" Error in queue processing:", err.message);
  }
};

// Start interval
export const startEmailProcessor = () => {
  setInterval(processEmailQueue, 30000);
};
