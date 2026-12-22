/**
 * Shared client-side helpers for Mock Interview auth tokens and safe, accurate
 * error-message mapping across User and Partner mock interview flows.
 */

export const getUserAuthToken = () => {
  for (const key of ["token", "userToken"]) {
    const raw = localStorage.getItem(key);
    if (!raw || raw === "null" || raw === "undefined") continue;
    try {
      const parsed = JSON.parse(raw);
      if (typeof parsed === "string" && parsed.trim()) return parsed.trim();
    } catch {
      if (raw.trim()) return raw.trim();
    }
  }
  return null;
};

const SENSITIVE_PATTERN =
  /(mongodb|mongoose|econnrefused|enotfound|etimedout|stack|anthropic|api[_-]?key|x-api-key|secret|bearer|token\s+invalid|syntaxerror|typeerror|referenceerror)/i;

const pickSafeBackendMessage = (data) => {
  const raw = data?.error || data?.message;
  if (typeof raw !== "string") return "";
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 220 || SENSITIVE_PATTERN.test(trimmed)) {
    return "";
  }
  return trimmed;
};

const CONTEXT_FALLBACKS = {
  init: "Unable to initialize the mock interview. Please refresh and try again.",
  load: "Unable to load mock interviews right now. Please try again.",
  evaluate: "Could not evaluate your answer right now. Please retry.",
  submit: "Could not submit your mock interview right now. Please retry submission.",
  update: "Failed to update the mock interview schedule. Please try again.",
  delete: "Failed to delete the scheduled mock interview. Please try again.",
  default: "Something went wrong with the mock interview request. Please try again.",
};

const SERVER_FALLBACKS = {
  init: "A server error prevented starting this mock interview. Please try again later.",
  load: "A server error occurred while loading mock interviews. Please try again.",
  evaluate: "A server error occurred while evaluating your answer. Please retry.",
  submit: "A server error occurred while submitting your mock interview. Please retry.",
  update: "A server error occurred while updating the schedule. Please try again.",
  delete: "A server error occurred while deleting the scheduled interview. Please try again.",
  default: "A server error occurred. Please try again later.",
};

export const getMockInterviewErrorMessage = (err, context = "default") => {
  if (err?.isSafeUiError && typeof err.message === "string" && err.message.trim()) {
    return err.message.trim();
  }

  const fallback = CONTEXT_FALLBACKS[context] || CONTEXT_FALLBACKS.default;
  const serverFallback = SERVER_FALLBACKS[context] || SERVER_FALLBACKS.default;

  if (!err) return fallback;

  if (err.code === "ECONNABORTED" || /timeout/i.test(err.message || "")) {
    return "The request timed out. Please check your connection and try again.";
  }

  if (!err.response) {
    return "Unable to connect to the server. Please check your internet connection and try again.";
  }

  const { status, data } = err.response;

  if (status === 401) {
    return "Your session has expired. Please log in again.";
  }

  if (status === 503) {
    return (
      pickSafeBackendMessage(data) ||
      "The Mock Interview module is temporarily unavailable. Please try again later."
    );
  }

  if (status === 403) {
    return (
      pickSafeBackendMessage(data) ||
      "You do not have permission to perform this mock interview action."
    );
  }

  if (status === 400 || status === 404 || status === 409 || status === 422) {
    return pickSafeBackendMessage(data) || fallback;
  }

  if (status >= 500) {
    return serverFallback;
  }

  return pickSafeBackendMessage(data) || fallback;
};

export const isExpectedFeatureNotice = (err) =>
  err?.response?.status === 503 &&
  ["FEATURE_DISABLED", "MAINTENANCE_MODE"].includes(err?.response?.data?.code);

export const createUiError = (message) => {
  const err = new Error(message);
  err.isSafeUiError = true;
  return err;
};
