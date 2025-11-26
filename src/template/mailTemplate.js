export function getTemplateHtml(type, data = {}) {
  switch (type) {
    case "delete_customer":
      return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #ddd; border-radius: 10px;">
      <h2 style="color: #e74c3c; text-align: center; margin-bottom: 20px;">Deletion Utility Password</h2>

      <p>Dear Admin,</p>
      <p>A request was made to delete a customer document using the mobile number deletion utility.</p>

      <div style="background-color: #f8f9fa; padding: 15px; border-radius: 8px; margin: 20px 0;">
        <p><strong>Password:</strong> ${data.password}</p>
        <p>Use this password as a query parameter in the URL to proceed with the deletion.</p>
        <p>Example: <code>/delete/${data.mobileNumber}?password=${data.password}</code></p>
      </div>

      <div style="background-color: #fff; border-left: 4px solid #3498db; padding: 15px; margin-top: 20px;">
        <h4 style="color: #2c3e50; margin-bottom: 10px;">Request Details</h4>
        <p><strong>Requested At:</strong> ${data.requestTime || new Date().toLocaleString()}</p>
        <p><strong>Device:</strong> ${data.device}</p>
        <p><strong>IP / Location:</strong> ${data.location}</p>
      </div>

      <div style="text-align: center; margin-top: 30px; padding-top: 20px; border-top: 1px solid #eee;">
        <p style="color: #888; font-size: 12px; margin: 0;">
          This is an automated notification. Do not reply to this email.
        </p>
      </div>
    </div>
  `;

    case "sign_up":
      return `<p>Thank you for registering with us.</p>`;

    case "change_password":
      return `<p>Your password has been changed successfully. If this wasn't you, contact support immediately.</p>`;

    case "forgot_password":
      return `<p>Click the link below to reset your password:<br><a href="${data.resetLink || "#"}">Reset Password</a></p>`;

    case "booking_confirmed":
      // Check if this is for admin or customer based on data properties
      if (data.isAdmin || data.adminName) {
        // ADMIN VERSION - Internal notification for new booking
        return `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #ddd; border-radius: 10px;">
            <h2 style="color: #2c3e50; text-align: center; margin-bottom: 30px;"> New Booking Alert</h2>

            <div style="background-color: #f8f9fa; padding: 20px; border-radius: 8px; margin-bottom: 20px;">
              <h3 style="color: #27ae60; margin-top: 0;">Payment Successfully Received!</h3>
              <p>Dear <strong>${data.adminName}</strong>,</p>
              <p>A new property booking has been confirmed with successful payment. Here are the details:</p>
            </div>

            <div style="background-color: #fff; border-left: 4px solid #3498db; padding: 15px; margin: 20px 0;">
              <h4 style="color: #2c3e50; margin-bottom: 15px;"> Booking Details</h4>
              <table style="width: 100%; border-collapse: collapse;">
                <tr style="border-bottom: 1px solid #eee;">
                  <td style="padding: 8px 0; font-weight: bold; color: #555;">Customer Name:</td>
                  <td style="padding: 8px 0;">${data.customerName}</td>
                </tr>

                <tr style="border-bottom: 1px solid #eee;">
                  <td style="padding: 8px 0; font-weight: bold; color: #555;">Property:</td>
                  <td style="padding: 8px 0;">${data.propertyName || "Selected Property"}</td>
                </tr>
                <tr style="border-bottom: 1px solid #eee;">
                  <td style="padding: 8px 0; font-weight: bold; color: #555;">Booking Date:</td>
                  <td style="padding: 8px 0;">${data.bookingDate || data.date}</td>
                </tr>
              </table>
            </div>

            <div style="background-color: #fff; border-left: 4px solid #27ae60; padding: 15px; margin: 20px 0;">
              <h4 style="color: #2c3e50; margin-bottom: 15px;"> Payment Details</h4>
              <table style="width: 100%; border-collapse: collapse;">
                <tr style="border-bottom: 1px solid #eee;">
                  <td style="padding: 8px 0; font-weight: bold; color: #555;">Amount Paid:</td>
                  <td style="padding: 8px 0; color: #27ae60; font-weight: bold;">${data.amount}</td>
                </tr>
                <tr style="border-bottom: 1px solid #eee;">
                  <td style="padding: 8px 0; font-weight: bold; color: #555;">Order ID:</td>
                  <td style="padding: 8px 0;">${data.orderId}</td>
                </tr>
                <tr style="border-bottom: 1px solid #eee;">
                  <td style="padding: 8px 0; font-weight: bold; color: #555;">Payment ID:</td>
                  <td style="padding: 8px 0;">${data.paymentId}</td>
                </tr>

              </table>
            </div>

            <div style="background-color: #e8f4f8; padding: 15px; border-radius: 8px; text-align: center; margin-top: 30px;">
              <p style="margin: 0; color: #555;">
                <strong> Please verify the booking details and update the customer if needed.
              </p>
            </div>

            <div style="text-align: center; margin-top: 20px; padding-top: 20px; border-top: 1px solid #eee;">
              <p style="color: #888; font-size: 12px; margin: 0;">
                This is an automated notification from the Property Booking System
              </p>
            </div>
          </div>
        `;
      } else {
        // CUSTOMER VERSION - Booking confirmation for customer
        return `
          <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #ddd; border-radius: 10px;">
            <h2 style="color: #27ae60; text-align: center; margin-bottom: 30px;"> Booking Confirmed!</h2>

            <div style="background-color: #f8f9fa; padding: 20px; border-radius: 8px; margin-bottom: 20px;">
              <p>Dear <strong>${data.customerName}</strong>,</p>
              <p style="font-size: 16px; color: #2c3e50;">
                Congratulations! Your booking for the property <strong>"${data.propertyName || "Selected Property"}"</strong>
                has been successfully confirmed on <strong>${data.bookingDate || data.date}</strong>.
              </p>
            </div>

            <div style="background-color: #fff; border-left: 4px solid #27ae60; padding: 15px; margin: 20px 0;">
              <h4 style="color: #2c3e50; margin-bottom: 15px;"> Your Booking Details</h4>
              <table style="width: 100%; border-collapse: collapse;">
                <tr style="border-bottom: 1px solid #eee;">
                  <td style="padding: 8px 0; font-weight: bold; color: #555;">Property:</td>
                  <td style="padding: 8px 0;">${data.propertyName || "Selected Property"}</td>
                </tr>
                <tr style="border-bottom: 1px solid #eee;">
                  <td style="padding: 8px 0; font-weight: bold; color: #555;">Booking Date:</td>
                  <td style="padding: 8px 0;">${data.bookingDate || data.date}</td>
                </tr>
                <tr style="border-bottom: 1px solid #eee;">
                  <td style="padding: 8px 0; font-weight: bold; color: #555;">Amount Paid:</td>
                  <td style="padding: 8px 0; color: #27ae60; font-weight: bold;">${data.amount}</td>
                </tr>
                <tr style="border-bottom: 1px solid #eee;">
                  <td style="padding: 8px 0; font-weight: bold; color: #555;">Order ID:</td>
                  <td style="padding: 8px 0;">${data.orderId || "N/A"}</td>
                </tr>
                <tr>
                  <td style="padding: 8px 0; font-weight: bold; color: #555;">Payment ID:</td>
                  <td style="padding: 8px 0;">${data.paymentId || "N/A"}</td>
                </tr>
              </table>
            </div>

            <div style="background-color: #e8f5e8; padding: 15px; border-radius: 8px; margin: 20px 0;">
              <h4 style="color: #2c3e50; margin-bottom: 10px;">📱 Next Steps</h4>
              <ul style="color: #555; padding-left: 20px;">
                <li>View detailed booking information in your account portal</li>
                <li>Check the "My Bookings" section for updates</li>
                <li>Save this confirmation email for your records</li>
                <li>Contact support if you have any questions</li>
              </ul>
            </div>

            <div style="text-align: center; margin: 30px 0;">
              <a href="${"https://sdajk.erent.co.in/index"}"
                 style="background-color: #3498db; color: white; padding: 12px 25px; text-decoration: none; border-radius: 5px; display: inline-block; font-weight: bold;">
                View My Bookings
              </a>
            </div>

            <div style="background-color: #fff3cd; border: 1px solid #ffeaa7; padding: 15px; border-radius: 8px; margin: 20px 0;">
              <p style="margin: 0; color: #856404; text-align: center;">
                <strong>Thank you for choosing us!</strong> We look forward to serving you again.
              </p>
            </div>

            <div style="text-align: center; margin-top: 20px; padding-top: 20px; border-top: 1px solid #eee;">
              <p style="color: #888; font-size: 12px; margin: 0;">
                If you have any questions, please contact our support team.<br>
                This is an automated confirmation email.
              </p>
            </div>
          </div>
        `;
      }

    case "booking_cancelled":
      // Admin-only cancellation alert
      return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #ddd; border-radius: 10px;">
      <h2 style="color: #e74c3c; text-align: center; margin-bottom: 30px;">Booking Cancelled</h2>

      <div style="background-color: #fdf2f2; padding: 20px; border-radius: 8px; margin-bottom: 20px;">
        <h3 style="color: #c0392b; margin-top: 0;">Cancellation Alert!</h3>
        <p>Dear <strong>${data.adminName}</strong>,</p>
        <p>A booking has been <strong>cancelled</strong>. Below are the details:</p>
      </div>

      <div style="background-color: #fff; border-left: 4px solid #e74c3c; padding: 15px; margin: 20px 0;">
        <h4 style="color: #2c3e50; margin-bottom: 15px;">Booking Details</h4>
        <table style="width: 100%; border-collapse: collapse;">
          <tr><td><b>Property:</b></td><td>${data.propertyName || "N/A"}</td></tr>
          <tr><td><b>Booking ID:</b></td><td>${data.bookingId || "N/A"}</td></tr>
          <tr><td><b>Cancelled By:</b></td><td>${data.cancelledBy || "Unknown"}</td></tr>
          <tr><td><b>Cancellation Date:</b></td><td>${data.cancellationDate || new Date().toLocaleString()}</td></tr>
          <tr><td><b>Reason:</b></td><td>${data.cancellationReason || "No reason provided"}</td></tr>
        </table>
      </div>

      <div style="background-color: #fff; border-left: 4px solid #3498db; padding: 15px; margin: 20px 0;">
        <h4 style="color: #2c3e50; margin-bottom: 15px;">Refund & Charges</h4>
        <table style="width: 100%; border-collapse: collapse;">
          <tr><td><b>Refund Amount:</b></td><td style="color:#27ae60;font-weight:bold;">${data.refundAmount}</td></tr>
          <tr><td><b>Cancellation Charge:</b></td><td style="color:#e67e22;font-weight:bold;">${data.cancellationCharge}</td></tr>
        </table>
      </div>

      <div style="text-align: center; margin-top: 20px; padding-top: 20px; border-top: 1px solid #eee;">
        <p style="color: #888; font-size: 12px; margin: 0;">
          This is an automated notification from the Property Booking System
        </p>
      </div>
    </div>
  `;

    case "refund_charges": // renamed to lowercase & consistent
      // Customer notification
      return `
    <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #ddd; border-radius: 10px;">
      <h2 style="color: #e74c3c; text-align: center; margin-bottom: 30px;">Booking Cancelled</h2>

      <p>Dear <strong>${data.customerName}</strong>,</p>
      <p>Your booking has been <strong>cancelled</strong>. Here are your refund details:</p>

      <div style="background-color: #fff; border-left: 4px solid #3498db; padding: 15px; margin: 20px 0;">
        <h4 style="color: #2c3e50; margin-bottom: 15px;">Refund & Charges</h4>
        <table style="width: 100%; border-collapse: collapse;">
          <tr><td><b>Property:</b></td><td>${data.propertyName || "N/A"}</td></tr>
          <tr><td><b>Booking ID:</b></td><td>${data.bookingId || "N/A"}</td></tr>
          <tr><td><b>Refund Amount:</b></td><td style="color:#27ae60;font-weight:bold;">${data.refundAmount}</td></tr>
          <tr><td><b>Cancellation Charge:</b></td><td style="color:#e67e22;font-weight:bold;">${data.cancellationCharge}</td></tr>
          <tr><td><b>Reason:</b></td><td>${data.cancellationReason || "No reason provided"}</td></tr>
        </table>
      </div>

      <p style="color: #888; font-size: 12px; margin: 0;">
        This is an automated notification from the Property Booking System
      </p>
    </div>
  `;

    // Add other template cases here
    case "payment_success_customer":
      return `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h2 style="color: #27ae60;">Payment Successful! 💳</h2>
          <p>Dear <strong>${data.customerName}</strong>,</p>
          <p>Your payment has been processed successfully.</p>
          <!-- Add more customer-specific payment success content -->
        </div>
      `;
    case "login":
      return `<h2>New Login Detected</h2>
                        <p>Hi ${data.name},</p>
                        <p>You logged in at ${data.loginTime} from device: ${data.device} and location: ${data.location}.</p>
                        <p>If this wasn't you, contact support immediately.</p>`;

    default:
      return `<h2>Notification</h2><p>This is a general notification from YourApp.</p>`;
  }
}
