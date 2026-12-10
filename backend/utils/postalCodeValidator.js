// backend/utils/postalCodeValidator.js

/**
 * Validates a PIN / Postal Code on the backend.
 * Enforces 6-digit Indian PIN code rules (1-9 followed by 5 digits) when country is India.
 *
 * @param {string} postalCode
 * @param {string} country
 * @returns {string|null} Error message string if invalid, or null if valid.
 */
function validatePostalCodeBackend(postalCode, country = "India") {
  if (!postalCode || typeof postalCode !== "string" || !postalCode.trim()) {
    return "PIN code is required.";
  }

  const cleaned = postalCode.trim();
  const effectiveCountry = (country && String(country).trim()) || "India";

  if (effectiveCountry.toLowerCase() === "india") {
    if (!/^\d+$/.test(cleaned)) {
      return "PIN code must contain digits only.";
    }
    if (cleaned.startsWith("0")) {
      return "PIN code cannot start with 0 (must start with 1-9).";
    }
    if (cleaned.length < 6) {
      return `PIN code must be 6 digits (currently ${cleaned.length}/6).`;
    }
    if (cleaned.length > 6) {
      return `PIN code cannot exceed 6 digits (currently ${cleaned.length}).`;
    }
    if (!/^[1-9][0-9]{5}$/.test(cleaned)) {
      return "Please enter a valid 6-digit Indian PIN code.";
    }
    return null;
  }

  if (!/^[A-Za-z0-9][A-Za-z0-9\s-]{2,9}$/.test(cleaned)) {
    return "Please enter a valid postal code (3-10 characters).";
  }

  return null;
}

module.exports = {
  validatePostalCodeBackend,
};
