const EDUTECHEX_LOGO_URL = "https://img.mailinblue.com/11399089/images/rnb/original/6ae1af262bd3da336905052f.png";

const generateOtpEmailHtml = (otp, type = "signing in to your Edutechex account", includeLogo = false) => {
  const cleanOtp = String(otp ?? "").replace(/\s+/g, "").trim();
  const otpBlocks = cleanOtp
    .split("")
    .map(
      (digit) =>
        `<td width="16.66%" align="center" valign="middle" style="padding: 0 2px;">
          <div style="width: 100%; max-width: 32px; height: 36px; line-height: 36px; margin: 0 auto; background-color: #f4f5f7; border: 1px solid #e5e7eb; border-radius: 6px; font-size: 17px; font-weight: 700; color: #1a202c; box-shadow: 0 1px 2px rgba(0,0,0,0.05); text-align: center; box-sizing: border-box;">${digit}</div>
        </td>`
    )
    .join("");

  return `
    <div style="text-align: center; padding: 8px 4px;">
      ${includeLogo ? `
        <div style="text-align: center; margin-bottom: 18px;">
          <img src="${EDUTECHEX_LOGO_URL}" alt="Edutechex Logo" width="160" style="width: 160px; max-width: 100%; height: auto; display: inline-block; border: 0; outline: none; text-decoration: none;" />
        </div>
      ` : ''}
      <h2 style="color: #1a202c; font-size: 21px; font-weight: 700; margin: 0 0 8px; text-align: center;">Verify it's you</h2>
      <p style="color: #4b5563; font-size: 14px; margin: 0 0 20px; line-height: 1.5; text-align: center;">Enter this one-time code to continue ${type}.</p>

      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" align="center" style="width: 100%; max-width: 234px; margin: 0 auto 20px; table-layout: fixed; border-collapse: collapse;">
        <tr>
          ${otpBlocks}
        </tr>
      </table>

      <p style="color: #f43f5e; font-size: 11px; font-weight: 700; letter-spacing: 1px; margin: 0 0 20px; text-align: center; text-transform: uppercase;">EXPIRES IN 5 MINUTES</p>

      <div style="text-align: center;">
        <a href="${process.env.FRONTEND_BASE_URL || 'https://edutechex.com'}" style="display: inline-block; padding: 12px 30px; max-width: 100%; box-sizing: border-box; background-color: #d946ef; background: linear-gradient(90deg, #d946ef, #f97316); color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 600; border-radius: 8px; box-shadow: 0 4px 12px rgba(249, 115, 22, 0.25);">
          Open Edutechex
        </a>
      </div>
    </div>
  `;
};

module.exports = { generateOtpEmailHtml, EDUTECHEX_LOGO_URL };
