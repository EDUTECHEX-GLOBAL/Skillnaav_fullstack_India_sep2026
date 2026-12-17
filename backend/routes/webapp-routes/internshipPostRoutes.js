//File: internshipPostRoutes.js

const express = require("express");
const InternshipPosting = require("../../models/webapp-models/internshipPostModel.js");
const notifyUser = require("../../utils/notifyUser.js");
const router = express.Router();
const mongoose = require("mongoose");
const Application = require("../../models/webapp-models/applicationModel.js");
const SavedJob = require("../../models/webapp-models/SavedJobModel.js");
const OfferLetter = require("../../models/webapp-models/offerLetterModel.js");
const Partner = require("../../models/webapp-models/partnerModel.js");
const InternshipSchedule = require("../../models/webapp-models/InternshipScheduleModel.js");
const SuperAdminSettings = require("../../models/webapp-models/SuperAdminSettingsModel.js");
const { authenticate, authorizeAdmin, authorizeAdminRoles } = require("../../middlewares/authMiddleware.js");
const requireOpsAdmin = [authenticate, authorizeAdmin, authorizeAdminRoles("Operations Admin")];

const isAdminApprovalRequired = async () => {
  const settings = await SuperAdminSettings.findOne()
    .select("platformFeatures.requireAdminApproval")
    .lean();
  return settings?.platformFeatures?.requireAdminApproval !== false;
};

const escapeRegex = (value = "") =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Preserve the details needed by a student's offer letter before an internship
// is removed. This also backfills offers that were sent before snapshots existed.
const snapshotOfferDetails = (internship) =>
  OfferLetter.updateMany(
    { internshipId: internship._id },
    {
      $set: {
        location: internship.location,
        duration: internship.duration || internship.endDateOrDuration,
        endDateOrDuration: internship.endDateOrDuration,
        internshipType: internship.internshipType,
        internshipMode: internship.internshipMode,
        classification: internship.classification,
        compensationDetails: internship.compensationDetails,
        jobDescription: internship.jobDescription,
        qualifications: internship.qualifications || [],
        contactInfo: internship.contactInfo || {},
        imgUrl: internship.imgUrl,
        partnerId: internship.partnerId,
      },
    }
  );

// ─── GET all internship postings (excluding deleted) ──────────────────────────
router.get("/", async (req, res) => {
  try {
    const internships = await InternshipPosting.find({ deleted: false });
    res.json(internships);
  } catch (error) {
    res.status(500).json({ message: "Server Error: Unable to fetch internships" });
  }
});

// ─── GET all approved internships (paginated, searchable, sorted, priority-ordered) ───────
router.get("/approved", async (req, res) => {
  const isPremiumUser = req.query.isPremium === "true";
  const {
    sector,
    search,
    paidOnly,
    internshipType,
    internshipMode,
    classification,
  } = req.query;
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 6;
  const skip = (page - 1) * limit;

  try {
    const andFilters = [
      { deleted: false },
      { adminApproved: true },
    ];

    // ✅ Optional PAID filter
    if (paidOnly === "true") {
      andFilters.push({
        $or: [
          { internshipType: "PAID" },
          { "compensationDetails.type": "PAID" },
        ],
      });
    }

    // ✅ Sector filter
    if (sector && sector.trim()) {
      andFilters.push({ sector: sector.trim() });
    }

    // ✅ Internship type filter (FREE / STIPEND / PAID)
    if (internshipType && internshipType.trim()) {
      const normalizedType = internshipType.trim().toUpperCase();
      const typeRx = new RegExp(`^${escapeRegex(normalizedType)}$`, "i");
      if (normalizedType === "FREE") {
        andFilters.push({
          $or: [
            { internshipType: typeRx },
            { internshipType: { $exists: false } },
            { internshipType: null },
            { internshipType: "" },
          ],
        });
      } else {
        andFilters.push({ internshipType: typeRx });
      }
    }

    // ✅ Internship mode filter (ONLINE / OFFLINE / HYBRID)
    if (internshipMode && internshipMode.trim()) {
      const modeRx = new RegExp(`^${escapeRegex(internshipMode.trim())}$`, "i");
      andFilters.push({ internshipMode: modeRx });
    }

    // ✅ Classification / level filter (Basic / Intermediate / Advanced)
    if (classification && classification.trim()) {
      const classRx = new RegExp(`^${escapeRegex(classification.trim())}$`, "i");
      andFilters.push({ classification: classRx });
    }

    // ✅ Search filter
    if (search && search.trim()) {
      const trimmedSearch = search.trim();
      const rx = { $regex: trimmedSearch, $options: "i" };
      const searchConditions = [
        { jobTitle: rx },
        { companyName: rx },
        { location: rx },
        { skills: rx },
        { sector: rx },
      ];
      if (mongoose.Types.ObjectId.isValid(trimmedSearch)) {
        searchConditions.push({ _id: trimmedSearch });
      }
      andFilters.push({ $or: searchConditions });
    }

    const filter = andFilters.length > 0 ? { $and: andFilters } : {};

    const totalCount = await InternshipPosting.countDocuments(filter);
    const totalPages = Math.ceil(totalCount / limit) || 1;

    let internships = await InternshipPosting.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean();

    internships.forEach((i) => {
      i.internshipType = (i.internshipType || "FREE").toUpperCase();
    });

    const premiumPriority = { PAID: 3, STIPEND: 2, FREE: 1 };
    const nonPremiumPriority = { FREE: 3, STIPEND: 2, PAID: 1 };
    const priority = isPremiumUser ? premiumPriority : nonPremiumPriority;

    internships.sort(
      (a, b) => (priority[b.internshipType] || 0) - (priority[a.internshipType] || 0)
    );

    for (let i = internships.length - 1; i > 0; i--) {
      if (Math.random() < 0.2) {
        const j = Math.floor(Math.random() * (i + 1));
        [internships[i], internships[j]] = [internships[j], internships[i]];
      }
    }

    res.json({
      data: internships,
      page,
      totalCount,
      totalPages,
      hasMore: skip + internships.length < totalCount,
    });
  } catch (error) {
    console.error("Error fetching approved internships:", error);
    res.status(500).json({
      message: "Error fetching approved internships",
      error: error.message,
    });
  }
});
// ─── GET all deleted internships (bin) ───────────────────────────────────────
router.get("/bin", ...requireOpsAdmin, async (req, res) => {
  try {
    const { partnerId } = req.query;
    const filter = {
      deleted: true,
      deletedBy: "admin",
      ...(partnerId && { partnerId }),
    };

    const deletedInternships = await InternshipPosting.find(filter);
    if (deletedInternships.length === 0) {
      return res.status(404).json({ message: "No deleted internships found" });
    }
    res.json(deletedInternships);
  } catch (error) {
    console.error("Error fetching deleted internships:", error);
    res.status(500).json({ message: "Server Error: Unable to fetch deleted internships", error: error.message });
  }
});

// ─── GET internships by partner ID (paginated, searchable) ───────────────────
router.get("/partner/:partnerId", async (req, res) => {
  try {
    const { partnerId } = req.params;
    const page = parseInt(req.query.page) || 1;
    const limit = parseInt(req.query.limit) || 12;
    const search = (req.query.search || "").trim();
    const escapedSearch = escapeRegex(search);
    const sortField = req.query.sort || "jobTitle";
    const sortOrder = req.query.order === "desc" ? -1 : 1;
    const internshipType = req.query.internshipType;
    const internshipMode = req.query.internshipMode;
    const classification = req.query.classification;

    const baseQuery = {
      partnerId,
      deleted: false,
      ...(internshipType && { internshipType }),
      ...(internshipMode && { internshipMode }),
      ...(classification && { classification }),
    };

    let searchFilter = {};
    if (escapedSearch) {
      const searchConditions = [
          { jobTitle: { $regex: escapedSearch, $options: "i" } },
          { companyName: { $regex: escapedSearch, $options: "i" } },
          { location: { $regex: escapedSearch, $options: "i" } },
          { country: { $regex: escapedSearch, $options: "i" } },
          { state: { $regex: escapedSearch, $options: "i" } },
          { city: { $regex: escapedSearch, $options: "i" } },
          { jobDescription: { $regex: escapedSearch, $options: "i" } },
          { endDateOrDuration: { $regex: escapedSearch, $options: "i" } },
          { duration: { $regex: escapedSearch, $options: "i" } },
          { sector: { $regex: escapedSearch, $options: "i" } },
          { internshipType: { $regex: escapedSearch, $options: "i" } },
          { internshipMode: { $regex: escapedSearch, $options: "i" } },
          { classification: { $regex: escapedSearch, $options: "i" } },
          { qualifications: { $regex: escapedSearch, $options: "i" } },
          { "contactInfo.name": { $regex: escapedSearch, $options: "i" } },
          { "contactInfo.email": { $regex: escapedSearch, $options: "i" } },
          { "contactInfo.phone": { $regex: escapedSearch, $options: "i" } },
          { "compensationDetails.type": { $regex: escapedSearch, $options: "i" } },
          { "compensationDetails.currency": { $regex: escapedSearch, $options: "i" } },
          { "compensationDetails.frequency": { $regex: escapedSearch, $options: "i" } },
          { "compensationDetails.benefits": { $regex: escapedSearch, $options: "i" } },
          { "compensationDetails.additionalCosts.description": { $regex: escapedSearch, $options: "i" } },
          {
            $expr: {
              $regexMatch: {
                input: { $dateToString: { format: "%Y-%m-%d", date: "$startDate" } },
                regex: escapedSearch,
                options: "i",
              },
            },
          },
          {
            $expr: {
              $regexMatch: {
                input: { $ifNull: [{ $toString: "$compensationDetails.amount" }, ""] },
                regex: escapedSearch,
                options: "i",
              },
            },
          },
      ];
      if (mongoose.Types.ObjectId.isValid(search)) {
        searchConditions.push({ _id: search });
      }
      searchFilter = { $or: searchConditions };
    }

    const finalQuery = escapedSearch
      ? { $and: [baseQuery, searchFilter] }
      : baseQuery;

    const total = await InternshipPosting.countDocuments(finalQuery);
    const internships = await InternshipPosting.find(finalQuery)
      .sort({ [sortField]: sortOrder })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean();

    const internshipIds = internships.map((i) => i._id);
    const schedules = await InternshipSchedule.find(
      { internshipId: { $in: internshipIds } },
      "internshipId isClosed"
    );
    const scheduleMap = {};
    schedules.forEach((s) => {
      scheduleMap[s.internshipId.toString()] = s.isClosed;
    });

    internships.forEach((i) => {
      i.isScheduleClosed = scheduleMap[i._id.toString()] || false;
    });

    res.status(200).json({
      data: internships,
      page,
      total,
      totalPages: Math.ceil(total / limit),
    });
  } catch (error) {
    console.error("Error fetching internships:", error);
    res.status(500).json({ message: "Server Error" });
  }
});

// ─── GET single internship by ID ──────────────────────────────────────────────
router.get("/:id", async (req, res) => {
  try {
    const internship = await InternshipPosting.findById(req.params.id);
    if (!internship) return res.status(404).json({ message: "Internship not found" });
    res.json(internship);
  } catch (error) {
    res.status(500).json({ message: "Server Error" });
  }
});

// ─── Input Validators for Job Title and Company Name ────────────────────────
const validateJobTitleBackend = (title) => {
  if (!title || typeof title !== "string" || !title.trim()) {
    return "Job title is required.";
  }
  const trimmed = title.trim();
  if (trimmed.length < 3) return "Job title must be at least 3 characters.";
  if (trimmed.length > 100) return "Job title cannot exceed 100 characters.";
  if (!/^[A-Za-z]/.test(trimmed)) return "Job title must start with a letter.";
  if (!/^[A-Za-z][A-Za-z0-9\s.,'&/()\-+]*$/.test(trimmed)) {
    return "Job title can only contain letters, numbers, spaces, and basic punctuation (&, ., ,, ', -, /, +, ()).";
  }
  return "";
};

const validateCompanyNameBackend = (name) => {
  if (!name || typeof name !== "string" || !name.trim()) {
    return "Company name is required.";
  }
  const trimmed = name.trim();
  if (trimmed.length < 2) return "Company name must be at least 2 characters.";
  if (trimmed.length > 100) return "Company name cannot exceed 100 characters.";
  if (!/^[A-Za-z]/.test(trimmed)) return "Company name must start with a letter.";
  if (!/^[A-Za-z][A-Za-z0-9\s.,'&/()\-]*$/.test(trimmed)) {
    return "Company name can only contain letters, numbers, spaces, and basic punctuation (&, ., ,, ', -, /).";
  }
  return "";
};

const validateContactInfoBackend = (ci, country = "India") => {
  if (!ci || typeof ci !== "object") {
    return "Contact information is required.";
  }
  const name = typeof ci.name === "string" ? ci.name.trim() : "";
  const email = typeof ci.email === "string" ? ci.email.trim() : "";
  const phone = typeof ci.phone === "string" ? ci.phone.trim() : "";

  if (!name) return "Contact name is required.";
  if (/[0-9]/.test(name)) return "Contact name cannot contain numbers.";
  if (!/^[A-Za-z]/.test(name)) return "Contact name must start with a letter.";
  if (!/^[A-Za-z][A-Za-z\s'.-]*$/.test(name)) {
    return "Contact name can only contain letters, spaces, hyphens, periods, or apostrophes.";
  }
  if (name.length < 2) return "Contact name must be at least 2 characters.";
  if (name.length > 60) return "Contact name cannot exceed 60 characters.";

  if (!email) return "Contact email is required.";
  if (email.length > 254) return "Email address is too long (maximum 254 characters).";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Please enter a valid email address.";

  if (!phone) return "Contact phone is required.";
  if (/[a-zA-Z]/.test(phone)) return "Phone number cannot contain letters.";
  const digits = phone.replace(/\D/g, "");
  if (country === "India") {
    let core = digits;
    if (core.startsWith("91") && core.length === 12) core = core.slice(2);
    else if (core.startsWith("0") && core.length === 11) core = core.slice(1);
    if (core.length !== 10) return `Indian mobile number must be 10 digits (currently ${core.length}).`;
  } else if (digits.length < 7 || digits.length > 15) {
    return "Phone number must be between 7 and 15 digits.";
  }

  return "";
};

// ─── POST create a new internship posting ────────────────────────────────────
router.post("/", async (req, res) => {
  try {
    const {
      jobTitle, companyName, location, jobDescription,
      startDate, endDateOrDuration, duration, sector,
      internshipType, internshipMode, qualifications,
      contactInfo, imgUrl, partnerId, compensationDetails,
      classification, applicationOpen = true,
      country, state, city,
    } = req.body;

    const partner = await Partner.findById(partnerId);
    if (!partner) return res.status(404).json({ message: "Partner not found" });

    const jobTitleErr = validateJobTitleBackend(jobTitle);
    if (jobTitleErr) {
      return res.status(400).json({ message: jobTitleErr });
    }

    const companyNameErr = validateCompanyNameBackend(companyName);
    if (companyNameErr) {
      return res.status(400).json({ message: companyNameErr });
    }

    const contactErr = validateContactInfoBackend(contactInfo, country || "India");
    if (contactErr) {
      return res.status(400).json({ message: contactErr });
    }

    if (startDate) {
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const s = new Date(startDate.includes("T") ? startDate : `${startDate}T00:00:00`);
      if (!isNaN(s.getTime()) && s < today) {
        return res.status(400).json({ message: "Start Date cannot be a past date." });
      }
    }

    if (startDate && endDateOrDuration) {
      const s = new Date(startDate);
      const e = new Date(endDateOrDuration);
      if (!isNaN(s.getTime()) && !isNaN(e.getTime())) {
        const curDay = s.getDate();
        const minEnd = new Date(s);
        minEnd.setMonth(minEnd.getMonth() + 1);
        if (minEnd.getDate() !== curDay) minEnd.setDate(0);
        if (e < minEnd) {
          return res.status(400).json({ message: "Internship duration must be at least 1 month." });
        }
      }
    }

    if (partner.planType === "Freemium") {
      if (internshipType === "PAID") {
        return res.status(403).json({ message: "Freemium partners cannot post paid internships." });
      }
      const activeCount = await InternshipPosting.countDocuments({ partnerId, deleted: false });
      if (activeCount >= 2) {
        return res.status(403).json({ message: "Freemium partners can post up to 2 internships only." });
      }
    }

    const normalizedType = (internshipType || "").toUpperCase();
    const finalMode = (internshipMode || "ONLINE").toUpperCase();
    const finalComp = { type: normalizedType };
    if (["PAID", "STIPEND"].includes(normalizedType)) {
      const amt = Number(compensationDetails?.amount);
      if (
        !compensationDetails ||
        compensationDetails.amount === undefined ||
        compensationDetails.amount === null ||
        compensationDetails.amount === "" ||
        isNaN(amt) ||
        amt <= 0
      ) {
        return res.status(400).json({
          message: `${normalizedType === "PAID" ? "Paid" : "Stipend"} internships require a compensation amount greater than 0.`,
        });
      }
      finalComp.amount = amt;
      finalComp.currency = "INR";
      finalComp.frequency = compensationDetails?.frequency ?? "MONTHLY";
    } else {
      finalComp.amount = 0; finalComp.currency = null; finalComp.frequency = null;
    }

    const composedLocation = (location && location.trim())
      ? location
      : [city, state, country].filter(Boolean).join(", ");

    const sanitizeContactInfo = (ci) => {
      if (!ci) return { name: "", email: "", phone: "" };
      if (typeof ci === "string") return { name: ci.slice(0, 80), email: "", phone: "" };
      return {
        name: typeof ci.name === "string" ? ci.name.trim().slice(0, 80) : "",
        email: typeof ci.email === "string" ? ci.email.trim().slice(0, 100) : "",
        phone: typeof ci.phone === "string" ? ci.phone.trim().slice(0, 30) : "",
      };
    };

    const requireApproval = await isAdminApprovalRequired();

    const newInternship = new InternshipPosting({
      jobTitle: typeof jobTitle === "string" ? jobTitle.slice(0, 120) : jobTitle,
      companyName: typeof companyName === "string" ? companyName.slice(0, 120) : companyName,
      location: composedLocation,
      country, state, city,
      jobDescription: typeof jobDescription === "string" ? jobDescription.slice(0, 5000) : jobDescription,
      startDate, endDateOrDuration, duration,
      sector, internshipType,
      internshipMode: finalMode,
      classification,
      compensationDetails: finalComp,
      qualifications: Array.isArray(qualifications) ? qualifications.map((q) => String(q).slice(0, 60)) : qualifications,
      contactInfo: sanitizeContactInfo(contactInfo),
      imgUrl, applicationOpen,
      studentApplied: false,
      adminStatus: requireApproval ? "pending" : "approved",
      adminApproved: !requireApproval,
      adminReviewed: !requireApproval,
      partnerId,
      deleted: false,
    });

    const created = await newInternship.save();
    res.status(201).json(created);
  } catch (error) {
    console.error("Error creating internship post:", error);
    res.status(400).json({ message: "Error: Unable to create internship post", error: error.message });
  }
});

// ─── PUT update internship by ID (partner edit) ──────────────────────────────
// When a partner edits a post, it is reset to "pending" so admin re-approves it.
router.put("/:id", async (req, res) => {
  const {
    jobTitle, companyName, location, jobDescription,
    startDate, endDateOrDuration, duration,
    qualifications, contactInfo, imgUrl,
    country, state, city,
    sector, classification, applicationOpen,
    compensationDetails, internshipMode, internshipType,
  } = req.body;

  try {
    // Build the $set object explicitly — never use truthy guards on string fields
    // because that silently drops empty or zero values sent by the partner.

    // Check if ONLY applicationOpen is being updated. If so, don't reset approval status.
    const bodyKeys = Object.keys(req.body);
    const isOnlyApplicationOpen = bodyKeys.length === 1 && bodyKeys[0] === 'applicationOpen';

    const $set = {};

    if (!isOnlyApplicationOpen) {
      // Follow platform Require Admin Approval policy on partner edits
      const requireApproval = await isAdminApprovalRequired();
      $set.adminStatus = requireApproval ? "pending" : "approved";
      $set.adminApproved = !requireApproval;
      $set.adminReviewed = !requireApproval;
    }

    if (jobTitle !== undefined) {
      const jobTitleErr = validateJobTitleBackend(jobTitle);
      if (jobTitleErr) {
        return res.status(400).json({ message: jobTitleErr });
      }
      $set.jobTitle = typeof jobTitle === "string" ? jobTitle.trim().slice(0, 100) : jobTitle;
    }
    if (companyName !== undefined) {
      const companyNameErr = validateCompanyNameBackend(companyName);
      if (companyNameErr) {
        return res.status(400).json({ message: companyNameErr });
      }
      $set.companyName = typeof companyName === "string" ? companyName.trim().slice(0, 100) : companyName;
    }
    if (jobDescription !== undefined) $set.jobDescription = typeof jobDescription === "string" ? jobDescription.slice(0, 5000) : jobDescription;
    if (startDate !== undefined && endDateOrDuration !== undefined) {
      const s = new Date(startDate);
      const e = new Date(endDateOrDuration);
      if (!isNaN(s.getTime()) && !isNaN(e.getTime())) {
        const curDay = s.getDate();
        const minEnd = new Date(s);
        minEnd.setMonth(minEnd.getMonth() + 1);
        if (minEnd.getDate() !== curDay) minEnd.setDate(0);
        if (e < minEnd) {
          return res.status(400).json({ message: "Internship duration must be at least 1 month." });
        }
      }
    }
    if (startDate !== undefined) $set.startDate = startDate;
    if (endDateOrDuration !== undefined) $set.endDateOrDuration = endDateOrDuration;
    if (duration !== undefined) $set.duration = duration;
    if (qualifications !== undefined) {
      $set.qualifications = Array.isArray(qualifications) ? qualifications.map((q) => String(q).slice(0, 60)) : qualifications;
    }
    if (contactInfo !== undefined) {
      let effectiveCountry = country;
      if (!effectiveCountry) {
        const existingDoc = await InternshipPosting.findById(req.params.id).select("country");
        effectiveCountry = existingDoc?.country || "India";
      }
      const contactErr = validateContactInfoBackend(contactInfo, effectiveCountry);
      if (contactErr) {
        return res.status(400).json({ message: contactErr });
      }
      $set.contactInfo = {
        name: typeof contactInfo.name === "string" ? contactInfo.name.trim().slice(0, 80) : "",
        email: typeof contactInfo.email === "string" ? contactInfo.email.trim().slice(0, 100) : "",
        phone: typeof contactInfo.phone === "string" ? contactInfo.phone.trim().slice(0, 30) : "",
      };
    }
    if (imgUrl !== undefined) $set.imgUrl = imgUrl;
    if (sector !== undefined) $set.sector = sector;
    if (classification !== undefined) $set.classification = classification;
    if (applicationOpen !== undefined) $set.applicationOpen = applicationOpen;
    if (internshipMode !== undefined) $set.internshipMode = internshipMode;

    let targetType = internshipType;
    if (!targetType && compensationDetails?.type) {
      targetType = compensationDetails.type;
    }
    if (!targetType) {
      const existingDoc = await InternshipPosting.findById(req.params.id).select("internshipType compensationDetails");
      if (existingDoc) {
        targetType = existingDoc.internshipType || existingDoc.compensationDetails?.type;
      }
    }

    const normalizedTargetType = (targetType || "").toUpperCase();
    if (normalizedTargetType === "PAID") {
      const existingDoc = await InternshipPosting.findById(req.params.id).select("partnerId");
      if (existingDoc?.partnerId) {
        const partner = await Partner.findById(existingDoc.partnerId).select("planType");
        if (partner?.planType === "Freemium") {
          return res.status(403).json({
            message: "Freemium partners cannot post or update to paid internships. Please upgrade your plan.",
          });
        }
      }
    }
    if (["PAID", "STIPEND"].includes(normalizedTargetType)) {
      if (compensationDetails !== undefined) {
        const amt = Number(compensationDetails?.amount);
        if (
          !compensationDetails ||
          compensationDetails.amount === undefined ||
          compensationDetails.amount === null ||
          compensationDetails.amount === "" ||
          isNaN(amt) ||
          amt <= 0
        ) {
          return res.status(400).json({
            message: `${normalizedTargetType === "PAID" ? "Paid" : "Stipend"} internships require a compensation amount greater than 0.`,
          });
        }
        compensationDetails.amount = amt;
        compensationDetails.currency = "INR";
        compensationDetails.type = normalizedTargetType;
        $set.compensationDetails = compensationDetails;
      } else if (internshipType !== undefined) {
        // If type changed to PAID or STIPEND, check existing document's amount
        const existingDoc = await InternshipPosting.findById(req.params.id).select("compensationDetails");
        const existingAmt = Number(existingDoc?.compensationDetails?.amount);
        if (isNaN(existingAmt) || existingAmt <= 0) {
          return res.status(400).json({
            message: `${normalizedTargetType === "PAID" ? "Paid" : "Stipend"} internships require a compensation amount greater than 0.`,
          });
        }
      }
    } else if (normalizedTargetType === "FREE") {
      if (compensationDetails !== undefined) {
        $set.compensationDetails = {
          type: "FREE",
          amount: 0,
          currency: null,
          frequency: null,
        };
      }
    } else if (compensationDetails !== undefined) {
      $set.compensationDetails = compensationDetails;
    }

    if (internshipType !== undefined) $set.internshipType = internshipType;

    // Recompose the location string from parts if provided
    if (country !== undefined) $set.country = country;
    if (state !== undefined) $set.state = state;
    if (city !== undefined) $set.city = city;
    if (location !== undefined) {
      $set.location = location || [city, state, country].filter(Boolean).join(", ");
    } else if (city || state || country) {
      $set.location = [city, state, country].filter(Boolean).join(", ");
    }

    const updatedInternship = await InternshipPosting.findByIdAndUpdate(
      req.params.id,
      { $set },
      { new: true, runValidators: false }
    );

    if (!updatedInternship) return res.status(404).json({ message: "Internship not found" });
    res.json(updatedInternship);
  } catch (error) {
    console.error("Error updating internship:", error.message);
    res.status(500).json({ message: "Error: Unable to update internship post", error: error.message });
  }
});

const formatEmailDate = (dateVal) => {
  if (!dateVal) return "—";
  try {
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return String(dateVal);
    return d.toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    });
  } catch {
    return String(dateVal);
  }
};

// ─── PATCH approve internship ─────────────────────────────────────────────────
router.patch("/:id/approve", ...requireOpsAdmin, async (req, res) => {
  try {
    const internship = await InternshipPosting.findByIdAndUpdate(
      req.params.id,
      { $set: { adminStatus: "approved", adminApproved: true, adminReviewed: true } },
      { new: true, runValidators: false }
    );

    if (!internship) return res.status(404).json({ message: "Internship not found" });

    let recipientEmail = internship.contactInfo?.email;
    if (!recipientEmail && internship.partnerId) {
      try {
        const partner = await Partner.findById(internship.partnerId).select("email");
        if (partner?.email) recipientEmail = partner.email;
      } catch (_) {}
    }

    if (recipientEmail) {
      const frontendUrl = (process.env.FRONTEND_BASE_URL || process.env.CLIENT_URL || "http://localhost:3000").replace(/\/+$/, "");

      const compensationText =
        internship.internshipType === "FREE"
          ? "Unpaid / Free"
          : internship.compensationDetails?.amount
          ? `${internship.compensationDetails.amount} ${internship.compensationDetails.currency || "INR"}${
              internship.compensationDetails.frequency
                ? ` / ${internship.compensationDetails.frequency.toLowerCase()}`
                : ""
            }`
          : internship.internshipType || "Unpaid / Free";

      const emailContent = `
        <div style="text-align: center; margin-bottom: 24px;">
          <div style="display: inline-block; background-color: #ecfdf5; border: 1px solid #a7f3d0; border-radius: 9999px; padding: 6px 18px; margin-bottom: 12px;">
            <span style="color: #059669; font-weight: 600; font-size: 13px;">✓ Posting Approved</span>
          </div>
          <h2 style="margin: 0 0 10px; color: #111827; font-size: 22px; font-weight: 700; line-height: 1.3;">
            Internship Approved!
          </h2>
          <p style="margin: 0; color: #4b5563; font-size: 15px; line-height: 1.5;">
            Congratulations! Your internship posting <strong style="color: #4f46e5;">"${internship.jobTitle}"</strong> has been approved by admin and is now live on Edutechex.
          </p>
        </div>

        <!-- Key Details Card -->
        <div style="background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 12px; padding: 18px 20px; margin-bottom: 20px; text-align: left;">
          <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
            <tr>
              <td style="padding: 8px 0; color: #6b7280; font-weight: 500; width: 35%; vertical-align: top;">Company</td>
              <td style="padding: 8px 0; color: #111827; font-weight: 600; vertical-align: top;">${internship.companyName || "—"}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #6b7280; font-weight: 500; border-top: 1px solid #f3f4f6; vertical-align: top;">Location</td>
              <td style="padding: 8px 0; color: #111827; font-weight: 500; border-top: 1px solid #f3f4f6; vertical-align: top;">${internship.location || "Remote"}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #6b7280; font-weight: 500; border-top: 1px solid #f3f4f6; vertical-align: top;">Format & Type</td>
              <td style="padding: 8px 0; color: #111827; font-weight: 500; border-top: 1px solid #f3f4f6; vertical-align: top;">
                ${internship.internshipMode || "Online"} &bull; ${internship.internshipType || "Free"}${internship.classification ? ` &bull; ${internship.classification}` : ""}
              </td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #6b7280; font-weight: 500; border-top: 1px solid #f3f4f6; vertical-align: top;">Compensation</td>
              <td style="padding: 8px 0; color: #111827; font-weight: 500; border-top: 1px solid #f3f4f6; vertical-align: top;">
                ${compensationText}
              </td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #6b7280; font-weight: 500; border-top: 1px solid #f3f4f6; vertical-align: top;">Start Date</td>
              <td style="padding: 8px 0; color: #111827; font-weight: 500; border-top: 1px solid #f3f4f6; vertical-align: top;">
                ${formatEmailDate(internship.startDate)}
              </td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #6b7280; font-weight: 500; border-top: 1px solid #f3f4f6; vertical-align: top;">End Date / Duration</td>
              <td style="padding: 8px 0; color: #111827; font-weight: 500; border-top: 1px solid #f3f4f6; vertical-align: top;">
                ${formatEmailDate(internship.endDateOrDuration) || internship.duration || "—"}
              </td>
            </tr>
          </table>
        </div>

        ${
          internship.jobDescription
            ? `
        <!-- Description Section -->
        <div style="text-align: left; margin-bottom: 24px;">
          <h3 style="margin: 0 0 8px; font-size: 13px; color: #374151; font-weight: 600; text-transform: uppercase; letter-spacing: 0.5px;">
            Internship Description
          </h3>
          <div style="background-color: #ffffff; border: 1px solid #e5e7eb; border-radius: 10px; padding: 16px; font-size: 14px; color: #4b5563; line-height: 1.6; white-space: pre-wrap;">
            ${internship.jobDescription}
          </div>
        </div>
        `
            : ""
        }

        <!-- Action CTA -->
        <div style="text-align: center; margin-top: 24px; margin-bottom: 10px;">
          <a href="${frontendUrl}/partner-main-page/internship-posts" 
             style="display: inline-block; background-color: #4f46e5; color: #ffffff; padding: 12px 28px; font-size: 14px; font-weight: 600; text-decoration: none; border-radius: 8px; box-shadow: 0 2px 4px rgba(79, 70, 229, 0.2);">
            View Internship Posts &rarr;
          </a>
        </div>
      `;

      try {
        await notifyUser(recipientEmail, "Internship Approved", emailContent);
      } catch (emailError) {
        console.error("Failed to send approval email:", emailError);
      }
    }

    res.json({ message: "Internship approved successfully", internship });
  } catch (error) {
    console.error("Approve route error:", error);
    res.status(500).json({ message: "Server Error: Unable to approve internship", error: error.message });
  }
});

// ─── PATCH reject internship ──────────────────────────────────────────────────
router.patch("/:id/reject", ...requireOpsAdmin, async (req, res) => {
  try {
    const internship = await InternshipPosting.findByIdAndUpdate(
      req.params.id,
      {
        $set: {
          adminStatus: "rejected",
          adminApproved: false,
          adminReviewed: true,
          rejectionReason: req.body.reason || "",
        },
      },
      { new: true, runValidators: false }
    );

    if (!internship) return res.status(404).json({ message: "Internship not found" });

    let recipientEmail = internship.contactInfo?.email;
    if (!recipientEmail && internship.partnerId) {
      try {
        const partner = await Partner.findById(internship.partnerId).select("email");
        if (partner?.email) recipientEmail = partner.email;
      } catch (_) {}
    }

    if (recipientEmail) {
      const frontendUrl = (process.env.FRONTEND_BASE_URL || process.env.CLIENT_URL || "http://localhost:3000").replace(/\/+$/, "");

      const emailContent = `
        <div style="text-align: center; margin-bottom: 24px;">
          <div style="display: inline-block; background-color: #fef2f2; border: 1px solid #fecaca; border-radius: 9999px; padding: 6px 18px; margin-bottom: 12px;">
            <span style="color: #dc2626; font-weight: 600; font-size: 13px;">✕ Posting Rejected</span>
          </div>
          <h2 style="margin: 0 0 10px; color: #111827; font-size: 22px; font-weight: 700; line-height: 1.3;">
            Internship Status Update
          </h2>
          <p style="margin: 0; color: #4b5563; font-size: 15px; line-height: 1.5;">
            We regret to inform you that your internship posting <strong>"${internship.jobTitle}"</strong> was not approved by admin.
          </p>
        </div>

        <!-- Reason Card -->
        <div style="background-color: #fff1f2; border: 1px solid #fecdd3; border-radius: 10px; padding: 16px; margin-bottom: 20px; text-align: left;">
          <strong style="color: #9f1239; font-size: 12px; text-transform: uppercase; letter-spacing: 0.5px; display: block; margin-bottom: 6px;">
            Reason for Rejection
          </strong>
          <p style="margin: 0; color: #881337; font-size: 14px; line-height: 1.5;">
            ${req.body.reason || "No specific reason provided."}
          </p>
        </div>

        <!-- Key Details Card -->
        <div style="background-color: #f9fafb; border: 1px solid #e5e7eb; border-radius: 12px; padding: 18px 20px; margin-bottom: 20px; text-align: left;">
          <table style="width: 100%; border-collapse: collapse; font-size: 14px;">
            <tr>
              <td style="padding: 8px 0; color: #6b7280; font-weight: 500; width: 35%; vertical-align: top;">Company</td>
              <td style="padding: 8px 0; color: #111827; font-weight: 600; vertical-align: top;">${internship.companyName || "—"}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; color: #6b7280; font-weight: 500; border-top: 1px solid #f3f4f6; vertical-align: top;">Location</td>
              <td style="padding: 8px 0; color: #111827; font-weight: 500; border-top: 1px solid #f3f4f6; vertical-align: top;">${internship.location || "Remote"}</td>
            </tr>
          </table>
        </div>

        <!-- Action CTA -->
        <div style="text-align: center; margin-top: 24px; margin-bottom: 10px;">
          <a href="${frontendUrl}/partner-main-page/internship-posts" 
             style="display: inline-block; background-color: #4b5563; color: #ffffff; padding: 12px 28px; font-size: 14px; font-weight: 600; text-decoration: none; border-radius: 8px;">
            Manage Internship Posts &rarr;
          </a>
        </div>
      `;

      try {
        await notifyUser(recipientEmail, "Internship Rejected", emailContent);
      } catch (emailError) {
        console.error("Failed to send rejection email:", emailError);
      }
    }

    res.json({ message: "Internship rejected successfully", internship });
  } catch (error) {
    console.error("Reject route error:", error);
    res.status(500).json({ message: "Server Error: Unable to reject internship", error: error.message });
  }
});

// ─── POST mark internship as reviewed ────────────────────────────────────────
router.post("/:id/review", async (req, res) => {
  try {
    const target = await InternshipPosting.findById(req.params.id);
    if (!target) return res.status(404).json({ message: "Internship not found." });

    // Only move to in_review if still pending — don't downgrade approved/rejected
    const nextStatus = target.adminStatus === "pending" ? "in_review" : target.adminStatus;

    const updated = await InternshipPosting.findByIdAndUpdate(
      req.params.id,
      { $set: { adminStatus: nextStatus, adminReviewed: true } },
      { new: true }
    );

    res.status(200).json({
      message: "Internship marked as reviewed.",
      adminStatus: updated.adminStatus,
      adminReviewed: updated.adminReviewed,
    });
  } catch (error) {
    console.error("Error in review route:", error);
    res.status(500).json({ message: "Server error: Unable to update internship.", error: error.message });
  }
});

// ─── PATCH restore soft-deleted internship ────────────────────────────────────
router.patch("/:id/restore", async (req, res) => {
  try {
    const internship = await InternshipPosting.findByIdAndUpdate(
      req.params.id,
      { $set: { deleted: false, deletedBy: null } },
      { new: true, runValidators: false }
    );

    if (!internship) return res.status(404).json({ message: "Internship not found" });

    res.status(200).json({ message: "Internship restored successfully", internship });
  } catch (error) {
    console.error("Error restoring internship:", error);
    res.status(500).json({ message: "Server Error: Unable to restore internship", error: error.message });
  }
});

// ─── DELETE soft-delete internship ───────────────────────────────────────────
router.delete("/:id", async (req, res) => {
  try {
    const { id } = req.params;
    const deletedBy = req.query.deletedBy === "partner" ? "partner" : "admin";

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: "Invalid internship ID",
      });
    }

    const internship = await InternshipPosting.findById(id);

    if (!internship) {
      return res.status(404).json({
        message: "Internship not found",
      });
    }

    await snapshotOfferDetails(internship);

    // Soft delete internship
    await InternshipPosting.findByIdAndUpdate(
      id,
      { $set: { deleted: true, deletedBy } },
      { new: true, runValidators: false }
    );

    // Soft delete applications
    await Application.updateMany(
      { internshipId: id },
      { $set: { deleted: true } }
    );

    // Remove saved jobs
    await SavedJob.deleteMany({ jobId: id });

    res.json({
      message: "Internship and applications soft deleted",
    });

  } catch (error) {
    console.error("Error during deletion:", error);

    res.status(500).json({
      message: "Server Error: Unable to delete the internship",
      error: error.message,
    });
  }
});

// ─── DELETE permanently delete internship ────────────────────────────────────
router.delete("/:id/permanent", async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({ message: "Invalid internship ID" });
    }

    const internship = await InternshipPosting.findById(id);
    if (!internship) return res.status(404).json({ message: "Internship not found" });

    await snapshotOfferDetails(internship);

    await Application.deleteMany({ internshipId: id });
    await InternshipPosting.deleteOne({ _id: id });
    await SavedJob.deleteMany({ jobId: id });

    res.json({ message: "Internship permanently deleted" });
  } catch (error) {
    console.error("Error during permanent deletion:", error);
    res.status(500).json({ message: "Server Error: Unable to permanently delete the internship", error: error.message });
  }
});

module.exports = router;
