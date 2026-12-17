// backend/routes/feedback.js
const express = require("express");
const router = express.Router();
const Feedback = require("../../models/webapp-models/Feedback");
const User = require("../../models/webapp-models/userModel");
const Partner = require("../../models/webapp-models/partnerModel");
const SchoolAdmin = require("../../models/webapp-models/schoolAdmin/SchoolAdminModel");
const { authenticate, authorizeAdmin, authorizeAdminRoles } = require("../../middlewares/authMiddleware");
const requireSupportAdmin = [authenticate, authorizeAdmin, authorizeAdminRoles("Support Admin")];

const PDFDocument = require("pdfkit");

// Custom date formatting function
function formatDate(date, formatStr = 'PPP') {
  const d = new Date(date);
  if (isNaN(d.getTime())) return "Invalid date";
  
  if (formatStr === 'PPP') {
    // Example: Jan 2, 2025
    return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
  } else if (formatStr === 'PPpp') {
    // Example: Jan 2, 2025, 2:33 PM
    return d.toLocaleDateString('en-US', { 
      year: 'numeric', 
      month: 'short', 
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  } else if (formatStr === 'PPPpp') {
    // Example: Jan 2, 2025, 2:33:33 PM
    return d.toLocaleDateString('en-US', { 
      year: 'numeric', 
      month: 'short', 
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit'
    });
  }
  
  // Default fallback
  return d.toLocaleDateString();
}

// Helper function to split text to fit within width
function splitTextToSize(text, width, options = {}) {
  const defaultOptions = {
    fontSize: 11,
    font: 'Helvetica',
    ...options
  };
  
  // Simple character-based splitting (PDFKit doesn't have splitTextToSize built-in)
  const words = text.split(' ');
  const lines = [];
  let currentLine = '';
  
  for (const word of words) {
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    // Estimate width based on character count (rough estimate)
    const estimatedWidth = testLine.length * (defaultOptions.fontSize * 0.6);
    
    if (estimatedWidth > width && currentLine !== '') {
      lines.push(currentLine);
      currentLine = word;
    } else {
      currentLine = testLine;
    }
  }
  
  if (currentLine) {
    lines.push(currentLine);
  }
  
  return lines;
}

// Updated canonical question sets with proper labels
const canonicalQuestionSets = {
  user: [
    { id: "overall", label: "1) Overall, how would you rate your experience today?", type: "rating" },
    { id: "findEase", label: "2) How easy was it to find relevant internships/jobs? (1-5)", type: "rating" },
    { id: "issueEncountered", label: "3) Did you face any issues while applying or saving a job?", type: "boolean" },
    { id: "issueDesc", label: "If yes, briefly describe", type: "text" },
    { id: "descriptionClarity", label: "4) How clear was the job description (1-5)?", type: "rating" },
    { id: "performance", label: "5) How responsive/fast did the site feel (1-5)?", type: "rating" },
    { id: "featureUsed", label: "6) Feature used most today", type: "text" },
    { id: "confusing", label: "7) Anything confusing or broken? (short)", type: "text" },
    { id: "nps", label: "8) How likely are you to recommend Edutechex? (0-10)", type: "nps" },
    { id: "suggestions", label: "9) Suggestions to improve internship discovery", type: "text" },
    { id: "followUp", label: "10) Would you like follow-up from Edutechex?", type: "boolean" },
    { id: "contactEmail", label: "If yes, email:", type: "email" }
  ],
  partner: [
    { id: "overall_partner", label: "1) Overall, how would you rate your partner dashboard experience?", type: "rating" },
    { id: "postEase", label: "2) How easy was it to post an internship/job?", type: "rating" },
    { id: "approvalClarity", label: "3) How clear was the approval/status process?", type: "rating" },
    { id: "toolsUsed", label: "4) Which tool did you use most?", type: "text" },
    { id: "issues_partner", label: "5) Did you face any issues while posting?", type: "boolean" },
    { id: "issueDesc_partner", label: "If yes, describe", type: "text" },
    { id: "timeToPost", label: "6) Approx time taken to post (minutes)", type: "text" },
    { id: "improvements_partner", label: "7) What would improve partner experience?", type: "text" },
    { id: "followUp_partner", label: "8) Want a partner manager follow-up?", type: "boolean" },
    { id: "contactEmail_partner", label: "If yes, email", type: "email" }
  ],
  schoolAdmin: [
    { id: "overall_school", label: "1) Overall, how was the school admin experience?", type: "rating" },
    { id: "reviewFlow", label: "2) How easy is it to review partner postings (1-5)?", type: "rating" },
    { id: "tools_school", label: "3) Which action did you perform?", type: "text" },
    { id: "issue_school", label: "4) Did you face issues with the moderation tools?", type: "boolean" },
    { id: "issueDesc_school", label: "If yes, describe", type: "text" },
    { id: "suggestions_school", label: "5) Suggestions to improve the admin tools", type: "text" },
    { id: "followUp_school", label: "6) Would you like support contact?", type: "boolean" },
    { id: "contactEmail_school", label: "If yes, email", type: "email" }
  ]
};

// Helper to build ordered question list (preserves frontend questionMeta or uses canonical)
function buildQuestionList(feedbackDoc) {
  // 1) If questionMeta exists and is an array, use it (preferred)
  if (Array.isArray(feedbackDoc.questionMeta) && feedbackDoc.questionMeta.length > 0) {
    return feedbackDoc.questionMeta.map(q => ({
      id: q.id,
      label: q.label || q.id,
      type: q.type || "text"
    }));
  }

  // 2) Fallback: use canonical set for the flow if available
  const flow = feedbackDoc.flow || "user";
  const canonical = canonicalQuestionSets[flow] || canonicalQuestionSets.user;

  const answers = feedbackDoc.answers || {};
  const included = new Set();

  // add canonical questions first (preserve canonical order)
  const result = canonical.map(q => {
    included.add(q.id);
    return { id: q.id, label: q.label, type: q.type || "text" };
  });

  // add any other keys from answers that weren't in canonical / questionMeta
  Object.keys(answers || {}).forEach(k => {
    if (!included.has(k)) {
      included.add(k);
      result.push({ id: k, label: k, type: "text" });
    }
  });

  return result;
}

function formatAnswer(v, type = "text") {
  if (v === null || v === undefined || v === "") return "—";
  
  switch(type) {
    case "boolean":
      if (typeof v === "boolean") return v ? "Yes" : "No";
      if (String(v).toLowerCase() === "yes") return "Yes";
      if (String(v).toLowerCase() === "no") return "No";
      return String(v);
    case "rating":
      const num = Number(v);
      if (isNaN(num)) return String(v);
      return `${v}/5`;
    case "nps":
      const npsNum = Number(v);
      if (isNaN(npsNum)) return String(v);
      return `${v}/10`;
    case "email":
      return String(v).toLowerCase();
    default:
      if (typeof v === "boolean") return v ? "Yes" : "No";
      if (Array.isArray(v)) return v.join(", ");
      return String(v);
  }
}

function getNpsCategory(score) {
  const num = Number(score);
  if (isNaN(num)) return "Unknown";
  if (num >= 9) return "Promoter";
  if (num >= 7) return "Passive";
  return "Detractor";
}

function getNpsColor(score) {
  const num = Number(score);
  if (isNaN(num)) return "#6b7280";
  if (num >= 9) return "#10b981"; // Green
  if (num >= 7) return "#f59e0b"; // Yellow
  return "#ef4444"; // Red
}

function getStatusColor(status) {
  const colors = {
    'new': '#3b82f6',      // Blue
    'in_review': '#f59e0b', // Yellow
    'actioned': '#8b5cf6',  // Purple
    'resolved': '#10b981'   // Green
  };
  return colors[status] || '#6b7280'; // Gray for unknown
}

function drawStarShape(doc, cx, cy, outerR, color) {
  const innerR = outerR * 0.42;
  const points = [];
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (-Math.PI / 2) + (i * Math.PI) / 5;
    points.push([cx + r * Math.cos(angle), cy + r * Math.sin(angle)]);
  }
  doc.save();
  doc.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    doc.lineTo(points[i][0], points[i][1]);
  }
  doc.closePath().fillColor(color).fill();
  doc.restore();
}

function drawRatingStars(doc, rating, x, y, size = 10) {
  const starCount = 5;
  const starSpacing = 3;
  const outerR = size / 2;
  const cy = y + outerR;

  for (let i = 0; i < starCount; i++) {
    const cx = x + outerR + i * (size + starSpacing);
    const color = i < rating ? "#f59e0b" : "#cbd5e1";
    drawStarShape(doc, cx, cy, outerR, color);
  }
}

// Create feedback (always snapshot userName and userEmail)
router.post("/", async (req, res) => {
  try {
    const payload = req.body || {};

    // Accept either userId directly OR a user snapshot object (user)
    // Also accept explicit userName/userEmail snapshots
    const {
      userId: userIdFromPayload,
      user: userSnapshot = null,
      userName: userNameSnapshot,
      userEmail: userEmailSnapshot,
      flow = "user",
      answers = {},
    } = payload;

    // Resolve a canonical userId if possible (payload.userId OR payload.user._id / id)
    const resolvedUserId =
      userIdFromPayload ||
      (userSnapshot && (userSnapshot._id || userSnapshot.id || userSnapshot.userId)) ||
      null;

    // Duplicate protection (optional) — use resolvedUserId if present
    if (resolvedUserId) {
      const exists = await Feedback.findOne({ userId: resolvedUserId, flow }).lean();
      if (exists) {
        return res.status(409).json({
          ok: false,
          message: "already_submitted",
          id: exists._id,
        });
      }
    }

    // Build base fbData
    const fbData = {
      flow,
      userId: resolvedUserId || null,
      sessionId: payload.sessionId || null,
      triggeredBy: payload.triggeredBy || "manual",
      page: payload.page || (payload.meta && payload.meta.path) || "",
      answers,
      // store questionMeta snapshot from frontend if present (helps PDF/rendering)
      questionMeta: Array.isArray(payload.questionMeta) ? payload.questionMeta : undefined,
      meta: {
        userAgent: (payload.meta && payload.meta.userAgent) || req.headers["user-agent"] || "",
        path: (payload.meta && payload.meta.path) || payload.page || "",
        device: (payload.meta && payload.meta.device) || "",
        platform: (payload.meta && payload.meta.platform) || "",
        ip: (payload.meta && payload.meta.ip) || req.ip,
      },
    };

    // 1) Frontend-provided explicit snapshots always win
    if (userNameSnapshot) fbData.userName = userNameSnapshot;
    if (userEmailSnapshot) fbData.userEmail = userEmailSnapshot;

    // 2) If frontend sent a user snapshot object, extract likely fields
    if (userSnapshot) {
      fbData.userName =
        fbData.userName ||
        userSnapshot.name ||
        userSnapshot.schoolName ||
        userSnapshot.displayName ||
        userSnapshot.fullName ||
        null;

      fbData.userEmail =
        fbData.userEmail ||
        userSnapshot.email ||
        userSnapshot.schoolEmail ||
        userSnapshot.contactEmail ||
        null;

      // also ensure we save userId if not already set
      if (!fbData.userId) {
        fbData.userId = userSnapshot._id || userSnapshot.id || null;
      }
    }

    // 3) If we still lack userName / userEmail but we do have a resolved userId,
    //    try to resolve account from DB in priority order: User -> Partner -> SchoolAdmin
    if (fbData.userId && (!fbData.userName || !fbData.userEmail)) {
      try {
        let account = null;

        // Try User collection
        try {
          account = await User.findById(fbData.userId).select("name email").lean();
        } catch (e) {
          account = null;
        }

        // Try Partner if not found
        if (!account) {
          try {
            account = await Partner.findById(fbData.userId).select("name email").lean();
          } catch (e) {
            account = null;
          }
        }

        // Try SchoolAdmin if not found
        if (!account) {
          try {
            account = await SchoolAdmin.findById(fbData.userId).select("schoolName name email").lean();
          } catch (e) {
            account = null;
          }
        }

        if (account) {
          fbData.userName = fbData.userName || account.name || account.schoolName || null;
          fbData.userEmail = fbData.userEmail || account.email || null;
        }
      } catch (err) {
        console.warn("Account lookup failed for feedback:", err && err.message ? err.message : err);
      }
    }

    // 4) If still no userId (anonymous) — but user provided contact info in answers, use it
    if (!fbData.userId) {
      const wantsFollowUp =
        (answers.followUp && String(answers.followUp).toLowerCase() === "yes") ||
        (answers.followUp_school && String(answers.followUp_school).toLowerCase() === "yes") ||
        (answers.followUp_partner && String(answers.followUp_partner).toLowerCase() === "yes");

      if (wantsFollowUp) {
        fbData.userEmail =
          fbData.userEmail ||
          answers.contactEmail ||
          answers.contactEmail_school ||
          answers.contactEmail_partner ||
          payload.userEmail ||
          null;
      }

      fbData.userName = fbData.userName || answers.contactName || payload.userName || null;
    }

    // Save feedback
    const fb = new Feedback(fbData);
    await fb.save();
    return res.status(201).json({ ok: true, id: fb._id });
  } catch (err) {
    console.error("POST /api/feedback error:", err);
    return res.status(500).json({ ok: false, message: "Server error" });
  }
});



router.get("/", ...requireSupportAdmin, async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page || "1", 10));
    const limit = Math.min(200, parseInt(req.query.limit || "20", 10));
    const skip = (page - 1) * limit;

    const { flow, status, from, to, q } = req.query;
    const filter = {};

    if (flow && flow !== "all") filter.flow = flow;
    if (status && status !== "all") filter.status = status;

    if (from || to) {
      filter.createdAt = {};
      if (from) filter.createdAt.$gte = new Date(from);
      if (to) {
        // include whole day if user passed YYYY-MM-DD
        const toDate = new Date(to);
        toDate.setHours(23, 59, 59, 999);
        filter.createdAt.$lte = toDate;
      }
    }

    // Text search (safe regex with escaping)
    if (q && String(q).trim().length > 0) {
      const escaped = String(q).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const re = new RegExp(escaped, "i");
      filter.$or = [
        { userName: re },
        { userEmail: re },
        { "answers.issueDesc": re },
        { "answers.suggestions": re },
        { "answers.confusing": re },
        { "answers.contactEmail": re },
      ];
    }

    // Count total matching
    const total = await Feedback.countDocuments(filter);

    // Fetch page
    const items = await Feedback.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    return res.json({ ok: true, items, total, page, limit });
  } catch (err) {
    console.error("GET /api/feedback error:", err);
    return res.status(500).json({ ok: false, message: "Server error" });
  }
});

// Enhanced Feedback PDF Report
router.get("/:id/pdf", ...requireSupportAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const feedback = await Feedback.findById(id).lean();
    if (!feedback) return res.status(404).send("Feedback not found");

    const doc = new PDFDocument({
      margin: 40,
      size: "A4",
      bufferPages: true,
      info: {
        Title: `Feedback Report - ${feedback._id}`,
        Author: "Edutechex Feedback System",
        Subject: `Feedback from ${feedback.flow || "user"} flow`,
        Creator: "Edutechex"
      }
    });

    // Headers & pipe
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `inline; filename="feedback_${feedback._id}.pdf"`);
    doc.pipe(res);

    // Stream safety
    doc.on("error", (err) => {
      console.error("PDF stream error:", err);
      try { res.destroy(err); } catch (e) {}
    });
    res.on("close", () => {
      console.warn("Client disconnected during PDF generation.");
      try { doc.end(); } catch (e) {}
    });

    const M = doc.page.margins.left; // 40
    const PAGE_W = doc.page.width;
    const PAGE_H = doc.page.height;
    const SAFE_BOTTOM = 56;
    const CONTENT_W = PAGE_W - 2 * M;

    const LEFT_W = Math.round(CONTENT_W * 0.58);
    const GAP = 14;
    const RIGHT_W = CONTENT_W - LEFT_W - GAP;
    const LEFT_X = M;
    const RIGHT_X = LEFT_X + LEFT_W + GAP;

    function measureHeight(text, width, font = "Helvetica", fontSize = 10, lineGap = 2.5) {
      doc.save();
      doc.font(font).fontSize(fontSize);
      const h = doc.heightOfString(String(text || ""), { width, lineGap });
      doc.restore();
      return h;
    }

    let curY = M;

    function ensureSpace(heightNeeded) {
      if (curY + heightNeeded > PAGE_H - SAFE_BOTTOM) {
        doc.addPage();
        curY = M;
      }
    }

    // ── Top Brand Header Banner ───────────────────────────────────────────
    doc.save();
    doc.rect(0, 0, PAGE_W, 74).fill("#1d4ed8");
    doc.rect(0, 74, PAGE_W, 3).fill("#0d9488");
    doc.restore();

    doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#bfdbfe");
    doc.text("EDUTECHEX  |  FEEDBACK REPORT", LEFT_X, 18, { lineBreak: false });

    doc.font("Helvetica-Bold").fontSize(19).fillColor("#ffffff");
    doc.text("Feedback Submission", LEFT_X, 33, { lineBreak: false });

    const flowLabels = {
      user: "Student",
      partner: "Partner",
      schoolAdmin: "School Admin",
    };
    const flowDisplay = flowLabels[feedback.flow] || (feedback.flow || "user");
    doc.font("Helvetica").fontSize(9.5).fillColor("#dbeafe");
    doc.text(`${flowDisplay} Feedback Overview`, LEFT_X, 56, { lineBreak: false });

    // Status Pill inside Banner (aligned cleanly on right)
    const status = feedback.status || "new";
    const statusMap = {
      new: { label: "New", bg: "#dbeafe", fg: "#1d4ed8", dot: "#2563eb" },
      in_review: { label: "In Review", bg: "#fef3c7", fg: "#b45309", dot: "#d97706" },
      actioned: { label: "Actioned", bg: "#ede9fe", fg: "#6d28d9", dot: "#7c3aed" },
      resolved: { label: "Resolved", bg: "#dcfce7", fg: "#15803d", dot: "#16a34a" },
    };
    const st = statusMap[status] || {
      label: String(status).replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()),
      bg: "#f3f4f6",
      fg: "#374151",
      dot: "#6b7280",
    };

    doc.font("Helvetica-Bold").fontSize(9.5);
    const pillTextW = doc.widthOfString(st.label);
    const pillW = Math.max(76, pillTextW + 30);
    const pillH = 22;
    const pillX = PAGE_W - M - pillW;
    const pillY = 26;

    doc.save();
    doc.roundedRect(pillX, pillY, pillW, pillH, 11).fill(st.bg);
    doc.circle(pillX + 12, pillY + pillH / 2, 3.2).fill(st.dot);
    doc.restore();

    doc.font("Helvetica-Bold").fontSize(9.5).fillColor(st.fg);
    doc.text(st.label, pillX + 20, pillY + 7.2, { width: pillW - 26, align: "left", lineBreak: false });

    // ── Metadata & User Information Cards ─────────────────────────────────
    curY = 92;
    const cardGap = 12;
    const halfW = (CONTENT_W - cardGap) / 2;
    const rightCardX = LEFT_X + halfW + cardGap;

    const submittedText = formatDate(feedback.createdAt || feedback.timestamp, "PPPpp");
    const pageText = feedback.page || "—";
    const userName = feedback.userName || (feedback.answers && (feedback.answers.contactName || feedback.answers.contactPerson)) || "—";
    const userEmail = feedback.userEmail || (feedback.answers && (feedback.answers.contactEmail || feedback.answers.contactEmail_partner || feedback.answers.contactEmail_school)) || "—";

    const metaCardH = 78;
    doc.save();
    doc.roundedRect(LEFT_X, curY, halfW, metaCardH, 6).fillAndStroke("#f8fafc", "#e2e8f0");
    doc.roundedRect(rightCardX, curY, halfW, metaCardH, 6).fillAndStroke("#f8fafc", "#e2e8f0");
    doc.restore();

    // Left Card: Submission Info
    doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#1e40af");
    doc.text("SUBMISSION DETAILS", LEFT_X + 12, curY + 10, { lineBreak: false });

    const metaRows = [
      ["ID:", String(feedback._id)],
      ["Flow:", flowDisplay],
      ["Page:", pageText],
      ["Submitted:", submittedText],
    ];
    let metaRowY = curY + 25;
    metaRows.forEach(([k, v]) => {
      doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#64748b");
      doc.text(k, LEFT_X + 12, metaRowY, { width: 52, lineBreak: false });
      doc.font("Helvetica").fontSize(8.5).fillColor("#1e293b");
      doc.text(v, LEFT_X + 64, metaRowY, { width: halfW - 76, ellipsis: true, lineBreak: false });
      metaRowY += 12.5;
    });

    // Right Card: User Information
    doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#1e40af");
    doc.text("USER INFORMATION", rightCardX + 12, curY + 10, { lineBreak: false });

    const userRows = [
      ["Name:", userName],
      ["Email:", userEmail],
      ["Status:", st.label],
    ];
    let userRowY = curY + 25;
    userRows.forEach(([k, v]) => {
      doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#64748b");
      doc.text(k, rightCardX + 12, userRowY, { width: 46, lineBreak: false });
      doc.font("Helvetica").fontSize(9).fillColor("#1e293b");
      doc.text(v, rightCardX + 58, userRowY, { width: halfW - 70, ellipsis: true, lineBreak: false });
      userRowY += 15;
    });

    curY += metaCardH + 18;

    // ── Answers Section ───────────────────────────────────────────────────
    doc.font("Helvetica-Bold").fontSize(13).fillColor("#0f172a");
    doc.text("Answers", LEFT_X, curY, { lineBreak: false });
    curY += 18;

    // Column headers bar
    doc.save();
    doc.roundedRect(LEFT_X, curY, CONTENT_W, 22, 4).fill("#eff6ff");
    doc.restore();
    doc.font("Helvetica-Bold").fontSize(8.5).fillColor("#1e40af");
    doc.text("QUESTION", LEFT_X + 10, curY + 7, { lineBreak: false });
    doc.text("RESPONSE", RIGHT_X + 8, curY + 7, { lineBreak: false });
    curY += 28;

    const orderedQuestions = buildQuestionList(feedback);
    const answers = feedback.answers || {};
    let rowIdx = 0;

    for (const q of orderedQuestions) {
      const raw = answers[q.id];
      const qTypeLower = String(q.type || "text").toLowerCase();
      const isNps = qTypeLower === "nps" || String(q.id).toLowerCase() === "nps";
      const isBoolean = qTypeLower === "boolean" || qTypeLower === "yesno";
      const isStarRating =
        !isNps &&
        (qTypeLower === "rating" || qTypeLower === "star" || qTypeLower === "stars" || qTypeLower === "scale");

      const formatted = formatAnswer(raw, isBoolean ? "boolean" : isNps ? "nps" : qTypeLower);
      if (!formatted || formatted === "—") continue;

      const qText = String(q.label || q.id);
      const qH = measureHeight(qText, LEFT_W - 18, "Helvetica-Bold", 10, 2.5);

      let aDisplay = formatted;
      let aFont = "Helvetica";
      let aSize = 10;
      if (isStarRating && raw !== undefined && raw !== null && raw !== "") {
        const rating = parseInt(raw, 10);
        if (!isNaN(rating)) aDisplay = `${rating}/5`;
        aFont = "Helvetica-Bold";
      } else if (isNps && raw !== undefined && raw !== null && raw !== "") {
        const nps = parseInt(raw, 10);
        if (!isNaN(nps)) aDisplay = `${nps}/10 (${getNpsCategory(nps)})`;
        aFont = "Helvetica-Bold";
      } else if (isBoolean) {
        aFont = "Helvetica-Bold";
      }

      const aH = measureHeight(aDisplay, RIGHT_W - 18, aFont, aSize, 2.5);
      const padY = 8;
      const rowHeight = Math.max(qH, aH, isStarRating ? 14 : 12) + padY * 2;

      ensureSpace(rowHeight + 5);

      const rowTopY = curY;
      const rowBg = rowIdx % 2 === 0 ? "#ffffff" : "#f8fafc";

      doc.save();
      doc.roundedRect(LEFT_X, rowTopY, CONTENT_W, rowHeight, 4).fillAndStroke(rowBg, "#e5e7eb");
      doc
        .moveTo(RIGHT_X - Math.round(GAP / 2), rowTopY + 5)
        .lineTo(RIGHT_X - Math.round(GAP / 2), rowTopY + rowHeight - 5)
        .strokeColor("#e2e8f0")
        .lineWidth(0.6)
        .stroke();
      doc.restore();

      // Render Question on Left at exact rowTopY + padY
      doc.font("Helvetica-Bold").fontSize(10).fillColor("#1e293b");
      doc.text(qText, LEFT_X + 10, rowTopY + padY, { width: LEFT_W - 18, lineGap: 2.5 });

      // Render Answer on Right at exact rowTopY + padY
      if (isStarRating && raw !== undefined && raw !== null && raw !== "") {
        const rating = parseInt(raw, 10);
        if (!isNaN(rating)) {
          doc.font("Helvetica-Bold").fontSize(10).fillColor("#0f172a");
          doc.text(`${rating}/5`, RIGHT_X + 8, rowTopY + padY, { lineBreak: false });
          drawRatingStars(doc, rating, RIGHT_X + 36, rowTopY + padY - 0.5, 10);
        } else {
          doc.font("Helvetica").fontSize(10).fillColor("#374151");
          doc.text(aDisplay, RIGHT_X + 8, rowTopY + padY, { width: RIGHT_W - 18, lineGap: 2.5 });
        }
      } else if (isNps && raw !== undefined && raw !== null && raw !== "") {
        const nps = parseInt(raw, 10);
        const npsColor = !isNaN(nps) ? getNpsColor(nps) : "#374151";
        doc.font("Helvetica-Bold").fontSize(10).fillColor(npsColor);
        doc.text(aDisplay, RIGHT_X + 8, rowTopY + padY, { width: RIGHT_W - 18, lineGap: 2.5 });
      } else if (isBoolean) {
        const isYes = String(raw).toLowerCase() === "yes" || raw === true;
        doc.font("Helvetica-Bold").fontSize(10).fillColor(isYes ? "#15803d" : "#dc2626");
        doc.text(aDisplay, RIGHT_X + 8, rowTopY + padY, { width: RIGHT_W - 18, lineGap: 2.5 });
      } else {
        doc.font("Helvetica").fontSize(10).fillColor("#334155");
        doc.text(aDisplay, RIGHT_X + 8, rowTopY + padY, { width: RIGHT_W - 18, lineGap: 2.5 });
      }

      curY = rowTopY + rowHeight + 4;
      rowIdx++;
    }

    // ── Internal Notes Section ────────────────────────────────────────────
    if (feedback.note && String(feedback.note).trim()) {
      const noteText = String(feedback.note).trim();
      const noteH = measureHeight(noteText, CONTENT_W - 24, "Helvetica", 10, 3);
      const boxH = noteH + 34;
      ensureSpace(boxH + 10);

      curY += 6;
      doc.save();
      doc.roundedRect(LEFT_X, curY, CONTENT_W, boxH, 6).fillAndStroke("#fffbeb", "#fde68a");
      doc.restore();

      doc.font("Helvetica-Bold").fontSize(9.5).fillColor("#92400e");
      doc.text("INTERNAL NOTES", LEFT_X + 12, curY + 10, { lineBreak: false });

      doc.font("Helvetica").fontSize(10).fillColor("#78350f");
      doc.text(noteText, LEFT_X + 12, curY + 25, { width: CONTENT_W - 24, lineGap: 3 });

      curY += boxH + 10;
    }

    // ── Footer on All Pages (disable bottom margin temporarily so PDFKit never spawns an extra blank page) ──
    const range = doc.bufferedPageRange();
    const totalPages = range.count;
    const generatedStr = `Generated: ${formatDate(new Date(), "PPpp")}`;
    for (let i = range.start; i < range.start + totalPages; i++) {
      doc.switchToPage(i);
      const prevBottomMargin = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      const footerY = PAGE_H - 32;
      const pageLabel = `Confidential  |  Page ${i + 1} of ${totalPages}`;

      doc.save();
      doc.moveTo(M, footerY - 8).lineTo(PAGE_W - M, footerY - 8).strokeColor("#e5e7eb").lineWidth(0.5).stroke();
      doc.font("Helvetica").fontSize(8.5).fillColor("#94a3b8");
      doc.text(generatedStr, M, footerY, { lineBreak: false });
      const labelW = doc.widthOfString(pageLabel);
      doc.text(pageLabel, PAGE_W - M - labelW, footerY, { lineBreak: false });
      doc.restore();

      doc.page.margins.bottom = prevBottomMargin;
    }

    doc.end();
  } catch (err) {
    console.error("PDF generation error:", err);
    if (!res.headersSent) res.status(500).send("Failed to generate PDF. Please try again.");
  }
});


// --- Add: check if a user already submitted ---
router.get("/check", async (req, res) => {
  try {
    const { userId, flow = "user" } = req.query;
    if (!userId) return res.json({ alreadySubmitted: false });

    const existing = await Feedback.findOne({ userId, flow }).lean();
    if (existing) return res.json({ alreadySubmitted: true, id: existing._id });

    return res.json({ alreadySubmitted: false });
  } catch (err) {
    console.error("GET /api/feedback/check error:", err);
    return res.status(500).json({ alreadySubmitted: false });
  }
});

// --- Add: patch feedback ---
router.patch("/:id", ...requireSupportAdmin, async (req, res) => {
  try {
    const { id } = req.params;
    const updates = {};
    if (req.body.status) updates.status = req.body.status;
    if (req.body.note !== undefined) updates.note = req.body.note;
    if (req.body.docPath !== undefined) updates.docPath = req.body.docPath;

    updates.updatedAt = new Date();

    const updated = await Feedback.findByIdAndUpdate(id, { $set: updates }, { new: true }).lean();
    if (!updated) return res.status(404).json({ ok: false, message: "not_found" });

    return res.json({ ok: true, item: updated });
  } catch (err) {
    console.error("PATCH /api/feedback/:id error:", err);
    return res.status(500).json({ ok: false, message: "server_error" });
  }
});

// --- Export CSV ---
const { Parser } = require("json2csv");
router.get("/export", ...requireSupportAdmin, async (req, res) => {
  try {
    const { flow, from, to } = req.query;
    const filter = {};
    if (flow && flow !== "all") filter.flow = flow;
    if (from || to) {
      filter.createdAt = {};
      if (from) filter.createdAt.$gte = new Date(from);
      if (to) {
        const toDate = new Date(to);
        toDate.setHours(23,59,59,999);
        filter.createdAt.$lte = toDate;
      }
    }

    const items = await Feedback.find(filter).sort({ createdAt: -1 }).lean();

    const rows = items.map(it => ({
      id: String(it._id),
      flow: it.flow,
      userName: it.userName || "",
      userEmail: it.userEmail || (it.answers && it.answers.contactEmail) || "",
      page: it.page || "",
      createdAt: it.createdAt ? new Date(it.createdAt).toISOString() : "",
      status: it.status || "new",
      notes: it.note || "",
      answers: it.answers ? JSON.stringify(it.answers) : ""
    }));

    const json2csv = new Parser({ fields: Object.keys(rows[0] || {}) });
    const csv = json2csv.parse(rows);

    res.setHeader("Content-Type", "text/csv");
    res.setHeader("Content-Disposition", `attachment; filename=feedback_export_${flow || "all"}_${Date.now()}.csv`);
    return res.send(csv);
  } catch (err) {
    console.error("GET /api/feedback/export error:", err);
    return res.status(500).json({ ok: false, message: "export_failed" });
  }
});

// Add this route to your feedback.js file
router.get("/summary", ...requireSupportAdmin, async (req, res) => {
  try {
    const { flow, timeRange = "30d" } = req.query;
    
    // Calculate date range
    const now = new Date();
    let startDate = new Date();
    
    switch (timeRange) {
      case "7d":
        startDate.setDate(now.getDate() - 7);
        break;
      case "30d":
        startDate.setDate(now.getDate() - 30);
        break;
      case "90d":
        startDate.setDate(now.getDate() - 90);
        break;
      case "1y":
        startDate.setFullYear(now.getFullYear() - 1);
        break;
      default:
        startDate.setDate(now.getDate() - 30);
    }
    
    // Build filter
    const filter = { createdAt: { $gte: startDate } };
    if (flow && flow !== "all") filter.flow = flow;
    
    // Get feedback data
    const feedbackItems = await Feedback.find(filter).lean();
    
    // Calculate basic metrics
    const total = feedbackItems.length;
    
    // Calculate average overall rating
    const validRatings = feedbackItems
      .map(f => {
        const overall = f.answers?.overall || 
                       f.answers?.overall_partner || 
                       f.answers?.overall_school;
        return typeof overall === 'number' ? overall : null;
      })
      .filter(r => r !== null);
    
    const avgOverall = validRatings.length > 0 
      ? validRatings.reduce((a, b) => a + b, 0) / validRatings.length 
      : 0;
    
    // Calculate NPS
    const npsScores = feedbackItems
      .map(f => f.answers?.nps)
      .filter(nps => typeof nps === 'number');
    
    const avgNps = npsScores.length > 0 
      ? npsScores.reduce((a, b) => a + b, 0) / npsScores.length 
      : 0;
    
    // Calculate rating distribution (1-5 stars)
    const ratingCounts = [0, 0, 0, 0, 0];
    feedbackItems.forEach(f => {
      const overall = f.answers?.overall || 
                     f.answers?.overall_partner || 
                     f.answers?.overall_school;
      if (typeof overall === 'number' && overall >= 1 && overall <= 5) {
        ratingCounts[Math.floor(overall) - 1]++;
      }
    });
    
    // Group by flow
    const byFlow = {};
    feedbackItems.forEach(f => {
      const flowType = f.flow || 'user';
      if (!byFlow[flowType]) {
        byFlow[flowType] = {
          count: 0,
          ratings: [],
          npsScores: []
        };
      }
      
      byFlow[flowType].count++;
      
      const rating = f.answers?.overall || 
                    f.answers?.overall_partner || 
                    f.answers?.overall_school;
      if (typeof rating === 'number') {
        byFlow[flowType].ratings.push(rating);
      }
      
      const nps = f.answers?.nps;
      if (typeof nps === 'number') {
        byFlow[flowType].npsScores.push(nps);
      }
    });
    
    // Format byFlow for frontend
    const byFlowFormatted = Object.entries(byFlow).map(([flowType, data]) => ({
      _id: flowType,
      count: data.count,
      avgOverall: data.ratings.length > 0 
        ? data.ratings.reduce((a, b) => a + b, 0) / data.ratings.length 
        : 0,
      avgNps: data.npsScores.length > 0 
        ? data.npsScores.reduce((a, b) => a + b, 0) / data.npsScores.length 
        : 0
    }));
    
    // Extract issues from text fields
    const issuesByFlow = {};
    
    feedbackItems.forEach(f => {
      const flowType = f.flow || 'user';
      if (!issuesByFlow[flowType]) {
        issuesByFlow[flowType] = [];
      }
      
      // Map each answer field to its semantic category so reported problems are never
      // misclassified as suggestions/improvements when the overall star rating is high.
      const issueFieldConfigs = [
        { field: 'issueDesc', text: f.answers?.issueDesc, category: 'problem', sentiment: 'negative' },
        { field: 'issueDesc_partner', text: f.answers?.issueDesc_partner, category: 'problem', sentiment: 'negative' },
        { field: 'issueDesc_school', text: f.answers?.issueDesc_school, category: 'problem', sentiment: 'negative' },
        { field: 'confusing', text: f.answers?.confusing, category: 'problem', sentiment: 'negative' },
        { field: 'suggestions', text: f.answers?.suggestions, category: 'suggestion', sentiment: 'neutral' },
        { field: 'suggestions_school', text: f.answers?.suggestions_school, category: 'suggestion', sentiment: 'neutral' },
        { field: 'improvements_partner', text: f.answers?.improvements_partner, category: 'improvement', sentiment: 'positive' },
      ];

      issueFieldConfigs.forEach(({ field, text, category, sentiment }) => {
        if (text && typeof text === 'string' && text.trim().length > 0) {
          const normalized = text.trim();
          const existingIssue = issuesByFlow[flowType].find(
            issue => issue.text.toLowerCase() === normalized.toLowerCase() && issue.sentiment === sentiment
          );

          if (existingIssue) {
            existingIssue.count++;
          } else {
            issuesByFlow[flowType].push({
              text: normalized,
              field,
              category,
              count: 1,
              sentiment,
              lastReported: f.createdAt || new Date()
            });
          }
        }
      });
    });
    
    // Sort issues by frequency (and prioritize reported problems over suggestions/improvements on ties)
    const sentimentRank = { negative: 0, neutral: 1, positive: 2 };
    Object.keys(issuesByFlow).forEach(flowType => {
      issuesByFlow[flowType].sort(
        (a, b) => (b.count - a.count) || ((sentimentRank[a.sentiment] ?? 3) - (sentimentRank[b.sentiment] ?? 3))
      );
      issuesByFlow[flowType] = issuesByFlow[flowType].slice(0, 10);
    });
    
    // Calculate sentiment by flow
    const sentimentByFlow = byFlowFormatted.map(flow => {
      const issues = issuesByFlow[flow._id] || [];
      const positiveIssues = issues.filter(i => i.sentiment === 'positive').length;
      const totalIssues = issues.length;
      
      return {
        _id: flow._id,
        sentimentScore: totalIssues > 0 ? Math.round((positiveIssues / totalIssues) * 100) : 50
      };
    });
    
    // Get top feature requests (from suggestions with positive sentiment)
    const topFeatures = [];
    Object.entries(issuesByFlow).forEach(([flowType, issues]) => {
      issues.forEach(issue => {
        if (issue.sentiment === 'positive' && issue.text.toLowerCase().includes('feature')) {
          topFeatures.push({
            feature: issue.text,
            count: issue.count,
            byFlow: { [flowType]: issue.count }
          });
        }
      });
    });
    
    topFeatures.sort((a, b) => b.count - a.count);
    
    res.json({
      ok: true,
      total,
      avgOverall: parseFloat(avgOverall.toFixed(1)),
      avgNps: parseFloat(avgNps.toFixed(1)),
      ratingCounts,
      byFlow: byFlowFormatted,
      issuesByFlow,
      sentimentByFlow,
      topFeatures: topFeatures.slice(0, 5)
    });
    
  } catch (err) {
    console.error("GET /api/feedback/summary error:", err);
    res.status(500).json({ ok: false, message: "Server error" });
  }
});

module.exports = router;