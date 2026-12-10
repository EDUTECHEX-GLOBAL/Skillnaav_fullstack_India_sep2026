// backend/utils/phoneValidator.js

/**
 * Validates a Contact Phone number on the backend.
 * Matches frontend validateContactPhone rules.
 *
 * @param {string} phone
 * @param {string} country
 * @returns {string|null} Error message string if invalid, or null if valid.
 */
function validateContactPhoneBackend(phone, country = "India") {
  if (!phone || typeof phone !== "string" || !phone.trim()) {
    return "Contact phone is required.";
  }

  const raw = phone.trim();
  if (/[a-zA-Z]/.test(raw)) {
    return "Phone number cannot contain letters.";
  }

  if (!/^[\d+\s\-()]+$/.test(raw)) {
    return "Phone number can only contain digits, spaces, hyphens, and '+' prefix.";
  }

  const effectiveCountry = (country && String(country).trim()) || "India";
  const cleaned = raw.replace(/[\s\-()]/g, "");

  if (cleaned.indexOf("+", 1) !== -1) {
    return "Invalid '+' placement in phone number.";
  }

  const digits = raw.replace(/\D/g, "");
  if (effectiveCountry.toLowerCase() === "india") {
    if (cleaned.startsWith("+") && !cleaned.startsWith("+91")) {
      return "Only Indian mobile numbers (+91) are allowed.";
    }
    let coreDigits = digits;
    if (cleaned.startsWith("+91")) {
      coreDigits = digits.slice(2);
    } else if (coreDigits.startsWith("91") && coreDigits.length === 12) {
      coreDigits = coreDigits.slice(2);
    } else if (coreDigits.startsWith("0") && coreDigits.length === 11) {
      coreDigits = coreDigits.slice(1);
    }
    if (coreDigits.length !== 10) {
      return `Indian mobile number must be 10 digits (currently ${coreDigits.length}).`;
    }
    if (!/^[6-9]/.test(coreDigits)) {
      return "Indian mobile numbers must start with 6, 7, 8, or 9.";
    }
  } else {
    if (digits.length < 7 || digits.length > 15) {
      return "Please enter a valid phone number (7-15 digits).";
    }
  }

  return null;
}

module.exports = {
  validateContactPhoneBackend,
};
