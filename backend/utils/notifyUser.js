//File: notifyUser.js

const { transporter } = require("./mailer");

const notifyUser = async (email, subject, bodyHtml, attachments = []) => {
  try {
    // Hosted logo URL for edutechex_logo-250w.png on Brevo's dedicated email asset CDN
    const logoUrl = "https://img.mailinblue.com/11399089/images/rnb/original/6ae1af262bd3da336905052f.png";

    // Convert plain text with newlines to paragraphs if no HTML tags are present
    const isHtml = /<[a-z][\s\S]*>/i.test(bodyHtml || "");
    const processedBody = isHtml
      ? bodyHtml
      : String(bodyHtml || "")
          .split(/\r?\n\r?\n/)
          .map((para) => `<p style="margin: 0 0 12px; line-height: 1.6;">${para.trim().replace(/\r?\n/g, "<br/>")}</p>`)
          .join("");

    // Always use the responsive Edutechex template wrapper (mobile-friendly & dark-mode legible)
    const htmlContent = `
      <!DOCTYPE html>
      <html lang="en">
      <head>
        <meta charset="UTF-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0" />
        <meta name="color-scheme" content="light" />
      </head>
      <body style="margin: 0; padding: 0; background-color: #f3f4f6; -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%;">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color: #f3f4f6; width: 100%; border-collapse: collapse;">
          <tr>
            <td align="center" style="padding: 12px 6px;">
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width: 100%; max-width: 600px; margin: 0 auto; background-color: #ffffff; border-radius: 16px; border-collapse: collapse; font-family: 'Inter', Arial, sans-serif;">
                <tr>
                  <td align="center" style="padding: 20px 14px 14px; background-color: #ffffff; border-top-left-radius: 16px; border-top-right-radius: 16px;">
                    <img src="${logoUrl}" alt="Edutechex Logo" width="150" style="width: 150px; max-width: 100%; height: auto; display: block; margin: 0 auto; border: 0; outline: none; text-decoration: none;" />
                  </td>
                </tr>
                <!-- Gradient Line -->
                <tr>
                  <td style="height: 4px; line-height: 4px; font-size: 0; background-color: #f97316; background: linear-gradient(90deg, #f97316, #d946ef);">&nbsp;</td>
                </tr>
                <!-- Body -->
                <tr>
                  <td style="padding: 18px 10px; color: #333333; word-break: break-word;">
                    ${processedBody}
                  </td>
                </tr>
                <!-- Footer -->
                <tr>
                  <td align="center" style="padding: 18px 12px; background-color: #ffffff; color: #6b7280; font-size: 12px; border-top: 1px solid #f3f4f6; border-bottom-left-radius: 16px; border-bottom-right-radius: 16px;">
                    <p style="margin: 0 0 10px; font-size: 13px; color: #6b7280;">Need help? Reach us at <a href="mailto:edutechex@gmail.com" style="color: #d946ef; text-decoration: none; font-weight: 600;">edutechex@gmail.com</a></p>
                    <p style="margin: 0 0 10px; font-weight: 500; letter-spacing: 1.5px; color: #6b7280;">EXPLORE &nbsp;&middot;&nbsp; LEARN &nbsp;&middot;&nbsp; GROW</p>
                    <p style="margin: 0; color: #9ca3af;">&copy; ${new Date().getFullYear()} Edutechex. All rights reserved.</p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        </table>
      </body>
      </html>
    `;

    // Only forward caller-specified attachments (do not attach logo as file attachment)
    const finalAttachments = [...attachments];

    const senderEmail = process.env.EMAIL_FROM || process.env.EMAIL_USER || "skillnaav@gmail.com";
    const replyToEmail = process.env.EMAIL_REPLY_TO || process.env.EMAIL_USER || "skillnaav@gmail.com";

    const mailOptions = {
      from: `"Edutechex Support" <${senderEmail}>`,
      replyTo: `"Edutechex Admin" <${replyToEmail}>`,
      to: email,
      subject,
      text: bodyHtml.replace(/<[^>]+>/g, ""), // plain-text fallback
      html: htmlContent,
      attachments: finalAttachments,
    };

    console.log("📧 Sending email to:", email);
    const result = await transporter.sendMail(mailOptions);
    console.log("✅ Email sent successfully:", result?.response || "OK");
    return result;
  } catch (error) {
    console.error("❌ Failed to send email:", error.response?.data || error.message);
    return null;
  }
};
module.exports = notifyUser;