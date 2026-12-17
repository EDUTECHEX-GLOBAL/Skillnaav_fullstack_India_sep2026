const EDUTECHEX_LOGO_URL = "https://img.mailinblue.com/11399089/images/rnb/original/6ae1af262bd3da336905052f.png";

const generateOtpEmailHtml = (otp, type = "signing in to your Edutechex account", includeLogo = false) => {
  const otpBlocks = String(otp).split('').map(digit =>
    `<td align="center" valign="middle" style="padding: 0 4px;">
      <div style="width: 40px; height: 46px; line-height: 46px; background-color: #f4f5f7; border: 1px solid #e5e7eb; border-radius: 8px; font-size: 20px; font-weight: 700; color: #1a202c; box-shadow: 0 1px 2px rgba(0,0,0,0.05); text-align: center;">${digit}</div>
    </td>`
  ).join('');

  return `
    <div style="text-align: center; padding: 8px 12px;">
      ${includeLogo ? `
        <div style="text-align: center; margin-bottom: 20px;">
          <img src="${EDUTECHEX_LOGO_URL}" alt="Edutechex Logo" width="170" style="width: 170px; max-width: 100%; height: auto; display: inline-block; border: 0; outline: none; text-decoration: none;" />
        </div>
      ` : ''}
      <h2 style="color: #1a202c; font-size: 22px; font-weight: 700; margin: 0 0 8px; text-align: center;">Verify it's you</h2>
      <p style="color: #6b7280; font-size: 14px; margin: 0 0 22px; line-height: 1.5; text-align: center;">Enter this one-time code to continue ${type}.</p>

      <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin: 0 auto 20px;">
        <tr>
          ${otpBlocks}
        </tr>
      </table>

      <p style="color: #f43f5e; font-size: 11px; font-weight: 700; letter-spacing: 1px; margin: 0 0 22px; text-align: center; text-transform: uppercase;">EXPIRES IN 5 MINUTES</p>

      <div style="text-align: center;">
        <a href="${process.env.FRONTEND_BASE_URL || 'https://edutechex.com'}" style="display: inline-block; padding: 12px 34px; background-color: #d946ef; background: linear-gradient(90deg, #d946ef, #f97316); color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 600; border-radius: 8px; box-shadow: 0 4px 12px rgba(249, 115, 22, 0.25);">
          Open Edutechex
        </a>
      </div>
    </div>
  `;
};

module.exports = { generateOtpEmailHtml, EDUTECHEX_LOGO_URL };
