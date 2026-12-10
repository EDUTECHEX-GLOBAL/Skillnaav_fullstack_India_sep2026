/**
 * Format an internship's compensation consistently from `compensationDetails`
 * and `internshipType`, matching the Student JobCard display.
 */
export const formatInternshipCompensation = (item) => {
  if (!item) return "Unpaid / Free";

  const type = String(
    item.internshipType || item.compensationDetails?.type || "FREE"
  )
    .trim()
    .toUpperCase();

  if (type === "FREE") {
    return "Unpaid / Free";
  }

  const rawAmount = item.compensationDetails?.amount ?? "";
  const amount = String(rawAmount).replace(/^[₹$€£\s]+/, "").trim();
  const currency = String(item.compensationDetails?.currency || "INR").toUpperCase();
  const currencySuffix = currency && currency !== "INR" ? ` ${currency}` : "";

  if (type === "STIPEND") {
    if (!amount) return item.pay || "Stipend Provided";
    const freqRaw = item.compensationDetails?.frequency;
    const freqLabel = freqRaw
      ? freqRaw.toLowerCase().replace(/_/g, " ")
      : "month";
    return `${amount}${currencySuffix} / ${freqLabel}`;
  }

  if (type === "PAID") {
    if (!amount) return item.pay || "Paid Internship";
    return `Student Pays: ${amount}${currencySuffix}`;
  }

  return item.pay || "Unpaid / Free";
};
