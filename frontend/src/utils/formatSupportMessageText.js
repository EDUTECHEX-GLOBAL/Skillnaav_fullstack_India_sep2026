/**
 * Preserve line breaks in support messages and normalize legacy single-line
 * "I need help regarding the internship:" ticket text into structured lines.
 */
export function formatSupportMessageText(rawText) {
  if (!rawText) return "";
  let text = String(rawText);

  if (text.includes("I need help regarding the internship:") && !text.includes("\n")) {
    text = text
      .replace(/I need help regarding the internship:\s*/i, "I need help regarding the internship:\n\n")
      .replace(/\s+(Title:)/g, "\n$1")
      .replace(/\s+(Company:)/g, "\n$1")
      .replace(/\s+(Location:)/g, "\n$1")
      .replace(/\s+(Type:)/g, "\n$1")
      .replace(/\s+(Compensation:)/g, "\n$1")
      .replace(/\s+(Applied:)/g, "\n$1")
      .replace(/\s+(Partner Contact:)/g, "\n\n$1")
      .replace(/Partner Contact:\s+(Name:)/g, "Partner Contact:\n  $1")
      .replace(/\s+(Email:)/g, "\n  $1")
      .replace(/\s+(Phone:)/g, "\n  $1")
      .replace(/\s+(Please describe your issue below:)\s*/gi, "\n\n$1\n");
  }

  return text
    .replace(/Compensation:\s*undefined(?:\s+undefined)?(?:\s*\/\s*undefined)?/gi, "Compensation: N/A")
    .replace(/Compensation:\s*Student Pays:\s*₹\s*(?=\n|$)/gi, "Compensation: Student Pays");
}

/**
 * Resolve a message's replyTo reference (populated object or ObjectId string)
 * against the ticket's loaded messages list.
 */
export function resolveReplyTarget(replyTo, allMessages = []) {
  if (!replyTo) return null;
  if (typeof replyTo === "object") {
    if (replyTo.text || replyTo.senderName || (replyTo.attachments && replyTo.attachments.length > 0)) {
      return replyTo;
    }
    if (replyTo._id && Array.isArray(allMessages)) {
      return allMessages.find((m) => String(m._id) === String(replyTo._id)) || null;
    }
    return null;
  }
  if (Array.isArray(allMessages)) {
    return allMessages.find((m) => String(m._id) === String(replyTo)) || null;
  }
  return null;
}
