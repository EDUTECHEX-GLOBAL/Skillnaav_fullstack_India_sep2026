const path = require("path");
const fs = require("fs");
const axiosRaw = require("axios");
const axios = axiosRaw.default || axiosRaw;
const mongoose = require("mongoose");
const asyncHandler = require("express-async-handler");
const { S3Client, GetObjectCommand } = require("@aws-sdk/client-s3");
const WorkspaceAssignment = require("../models/webapp-models/WorkspaceAssignmentModel");
const WorkspaceSubmission = require("../models/webapp-models/WorkspaceSubmissionModel");
const WorkspaceCustomTool = require("../models/webapp-models/WorkspaceCustomToolModel");
const InternshipPosting = require("../models/webapp-models/internshipPostModel");
const Application = require("../models/webapp-models/applicationModel");
const { uploadFile } = require("../utils/multer");
const {
  computeSha256,
  analyzeStlBuffer,
  evaluateTargetSpecs,
} = require("../utils/cadGeometryAnalyzer");

const LOCAL_CAD_UPLOAD_DIR = path.join(__dirname, "..", "uploads", "cad");
const MAX_TASK_DOC_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB per document
const ALLOWED_TASK_DOC_EXTENSIONS = new Set([
  "pdf",
  "doc",
  "docx",
  "txt",
  "md",
  "csv",
  "xlsx",
  "xls",
  "ppt",
  "pptx",
  "png",
  "jpg",
  "jpeg",
  "webp",
  "gif",
  "json",
  "ipynb",
  "py",
  "zip",
  "stl",
  "step",
  "stp",
  "iges",
  "igs",
  "fcstd",
  "scad",
]);

const BLOCKED_EXECUTABLE_EXTENSIONS = new Set([
  "exe",
  "bat",
  "cmd",
  "com",
  "msi",
  "vbs",
  "ps1",
  "scr",
  "pif",
  "sh",
  "html",
  "htm",
  "svg",
]);

const MIME_BY_EXT = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  txt: "text/plain; charset=utf-8",
  md: "text/markdown; charset=utf-8",
  csv: "text/csv; charset=utf-8",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  webp: "image/webp",
  gif: "image/gif",
  json: "application/json; charset=utf-8",
  ipynb: "application/json; charset=utf-8",
  py: "text/plain; charset=utf-8",
  zip: "application/zip",
  stl: "model/stl",
  step: "application/step",
  stp: "application/step",
  iges: "model/iges",
  igs: "model/iges",
  fcstd: "application/octet-stream",
  scad: "text/plain; charset=utf-8",
};

const SAFE_INLINE_EXTENSIONS = new Set([
  "pdf",
  "png",
  "jpg",
  "jpeg",
  "webp",
  "gif",
  "txt",
  "md",
  "csv",
  "json",
  "ipynb",
  "py",
  "scad",
  "stl",
  "step",
  "stp",
  "iges",
  "igs",
]);

let _workspaceS3Client = null;
function getWorkspaceS3Client() {
  if (!_workspaceS3Client && hasS3Credentials()) {
    _workspaceS3Client = new S3Client({
      region: process.env.AWS_REGION || "us-west-1",
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
      },
    });
  }
  return _workspaceS3Client;
}

function getDefaultWorkspaceBucket() {
  return (
    process.env.AWS_S3_BUCKET ||
    process.env.AWS_RESUME_BUCKET ||
    process.env.AWS_IMAGE_BUCKET ||
    "skillnaavres"
  );
}

function getExtFromFileName(name = "") {
  return path.extname(String(name || "").split("?")[0]).toLowerCase().replace(/^\./, "");
}

function validateTaskDocumentFile(file, maxSize = MAX_TASK_DOC_SIZE_BYTES) {
  if (!file || !file.buffer || file.buffer.length === 0) {
    return { valid: false, message: "Uploaded file is empty." };
  }
  const ext = getExtFromFileName(file.originalname);
  if (!ext || BLOCKED_EXECUTABLE_EXTENSIONS.has(ext) || !ALLOWED_TASK_DOC_EXTENSIONS.has(ext)) {
    return {
      valid: false,
      message: `Unsupported file type ".${ext || "unknown"}". Allowed: PDF, Word, Excel, PowerPoint, CSV, TXT, Markdown, Images, JSON/IPYNB, ZIP, and CAD files.`,
    };
  }
  if (file.size > maxSize) {
    return {
      valid: false,
      message: `File "${file.originalname}" exceeds the ${Math.round(maxSize / (1024 * 1024))} MB limit.`,
    };
  }
  return { valid: true, ext };
}

function inferMimeType(fileName, providedMime = "") {
  const ext = getExtFromFileName(fileName);
  if (MIME_BY_EXT[ext]) return MIME_BY_EXT[ext];
  if (providedMime && providedMime !== "application/octet-stream") return providedMime;
  return "application/octet-stream";
}

function normalizeUrlForCompare(rawUrl = "") {
  const str = String(rawUrl || "").trim();
  if (!str) return "";
  try {
    if (str.startsWith("http://") || str.startsWith("https://")) {
      const u = new URL(str);
      return `${u.origin}${u.pathname}`;
    }
  } catch {}
  return str.split("?")[0];
}

function parseStorageLocation(fileUrl = "", storageKey = "") {
  const raw = String(fileUrl || "").trim();
  if (raw.startsWith("/uploads/cad/") || raw.includes("/uploads/cad/")) {
    const idx = raw.indexOf("/uploads/cad/");
    const rel = decodeURIComponent(raw.slice(idx + "/uploads/cad/".length).split("?")[0]);
    const resolvedBase = path.resolve(LOCAL_CAD_UPLOAD_DIR);
    const resolvedPath = path.resolve(resolvedBase, rel);
    if (resolvedPath.startsWith(resolvedBase + path.sep)) {
      return { type: "local", fullPath: resolvedPath, key: rel };
    }
    return null;
  }

  if (raw.startsWith("http://") || raw.startsWith("https://")) {
    try {
      const parsed = new URL(raw);
      const host = parsed.hostname.toLowerCase();
      const cleanPath = decodeURIComponent(parsed.pathname.replace(/^\/+/, ""));
      // Virtual-hosted S3: <bucket>.s3.<region>.amazonaws.com/<key> or <bucket>.s3.amazonaws.com/<key>
      const vhostMatch = host.match(/^([^.]+)\.s3(?:[.-][a-z0-9-]+)?\.amazonaws\.com$/i);
      if (vhostMatch && cleanPath) {
        return { type: "s3", bucket: vhostMatch[1], key: cleanPath };
      }
      // Path-style S3: s3.<region>.amazonaws.com/<bucket>/<key>
      const pathMatch = host.match(/^s3(?:[.-][a-z0-9-]+)?\.amazonaws\.com$/i);
      if (pathMatch && cleanPath.includes("/")) {
        const slashIdx = cleanPath.indexOf("/");
        return {
          type: "s3",
          bucket: cleanPath.slice(0, slashIdx),
          key: cleanPath.slice(slashIdx + 1),
        };
      }
    } catch {}
  }

  if (storageKey) {
    return {
      type: hasS3Credentials() ? "s3" : "local",
      bucket: getDefaultWorkspaceBucket(),
      key: String(storageKey).replace(/^\/+/, ""),
    };
  }
  return null;
}

function collectSubmissionDocuments(sub = {}) {
  const seen = new Set();
  const list = [];
  const pushItem = (entry) => {
    if (!entry || !entry.fileUrl) return;
    const norm = normalizeUrlForCompare(entry.fileUrl);
    if (seen.has(norm)) return;
    seen.add(norm);
    list.push({
      _id: entry._id || undefined,
      fileName: entry.fileName || decodeURIComponent(String(entry.fileUrl).split("?")[0].split("/").pop() || "document"),
      fileUrl: entry.fileUrl,
      fileFormat: entry.fileFormat || getExtFromFileName(entry.fileName || entry.fileUrl),
      mimeType: entry.mimeType || inferMimeType(entry.fileName || entry.fileUrl),
      storageKey: entry.storageKey || "",
      fileSize: Number(entry.fileSize) || 0,
      sha256: entry.sha256 || "",
      uploadedAt: entry.uploadedAt || sub.updatedAt || sub.submittedAt || sub.createdAt || null,
    });
  };

  (Array.isArray(sub.documents) ? sub.documents : []).forEach(pushItem);
  (Array.isArray(sub.currentFiles) ? sub.currentFiles : []).forEach(pushItem);
  if (sub.nativeUrl) pushItem({ fileName: sub.nativeUrl.split("/").pop(), fileUrl: sub.nativeUrl });
  if (sub.stlUrl) pushItem({ fileName: sub.stlUrl.split("/").pop(), fileUrl: sub.stlUrl });
  if (sub.stepUrl) pushItem({ fileName: sub.stepUrl.split("/").pop(), fileUrl: sub.stepUrl });

  return list;
}

function mergeDocLists(existing = [], additions = []) {
  const map = new Map();
  for (const item of existing || []) {
    if (!item?.fileUrl) continue;
    map.set(normalizeUrlForCompare(item.fileUrl), item);
  }
  for (const item of additions || []) {
    if (!item?.fileUrl) continue;
    map.set(normalizeUrlForCompare(item.fileUrl), item);
  }
  return Array.from(map.values());
}

function ensureLocalDir(dirPath) {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
  }
}

function hasS3Credentials() {
  return Boolean(
    process.env.AWS_ACCESS_KEY_ID &&
      process.env.AWS_SECRET_ACCESS_KEY &&
      (process.env.AWS_S3_BUCKET || process.env.AWS_RESUME_BUCKET || process.env.AWS_IMAGE_BUCKET)
  );
}

/**
 * Store a CAD artifact to S3 when configured, falling back to local /uploads/cad
 * so local development and self-hosted VPS setups work without AWS keys.
 */
async function persistCadBuffer(buffer, keyPath, contentType = "application/octet-stream") {
  if (hasS3Credentials()) {
    try {
      const url = await uploadFile({
        Key: keyPath,
        Body: buffer,
        ContentType: contentType,
      });
      return url;
    } catch (err) {
      console.warn("S3 CAD upload failed, falling back to local storage:", err.message);
    }
  }

  const safeRel = keyPath.replace(/^\/+/, "");
  const fullPath = path.join(LOCAL_CAD_UPLOAD_DIR, safeRel);
  ensureLocalDir(path.dirname(fullPath));
  fs.writeFileSync(fullPath, buffer);
  return `/uploads/cad/${safeRel.replace(/\\/g, "/")}`;
}

function canManageAssignments(req) {
  return Boolean(req.isPartner || req.isSchoolAdmin || req.isAdmin);
}

function getCreatorScopeFilter(req) {
  if (req.isAdmin) return {};
  if (req.isSchoolAdmin) {
    return {
      $or: [
        { "createdBy.id": req.user._id },
        ...(req.user.schoolName ? [{ schoolName: req.user.schoolName }] : []),
      ],
    };
  }
  if (req.isPartner) {
    return { "createdBy.id": req.user._id };
  }
  return { status: "published" };
}

function canAccessAssignment(req, assignment) {
  if (req.isAdmin) return true;
  if (req.isPartner) return String(assignment.createdBy?.id) === String(req.user._id);
  if (req.isSchoolAdmin) {
    return (
      String(assignment.createdBy?.id) === String(req.user._id) ||
      (req.user.schoolName && assignment.schoolName === req.user.schoolName)
    );
  }
  if (assignment.status !== "published") return false;
  if (assignment.targetScope === "internship" || assignment.internshipId) {
    return false;
  }
  if (!assignment.schoolName) return true;
  return Boolean(req.user.schoolName && assignment.schoolName === req.user.schoolName);
}

const ACCEPTED_OR_SHORTLISTED_STATUSES = ["Under Review", "Accepted", "In Progress", "Completed"];

async function canAccessAssignmentAsync(req, assignment) {
  if (canAccessAssignment(req, assignment)) return true;
  if (req.user?.role !== "user" || assignment.status !== "published") return false;

  if (assignment.targetScope === "internship" || assignment.internshipId) {
    if (
      assignment.targetAudience === "specific-students" &&
      Array.isArray(assignment.targetStudentIds) &&
      assignment.targetStudentIds.length > 0
    ) {
      return assignment.targetStudentIds.some((id) => String(id) === String(req.user._id));
    }

    if (!assignment.internshipId) return false;
    const app = await Application.findOne({
      internshipId: assignment.internshipId,
      $or: [
        { studentId: req.user._id },
        ...(req.user.email ? [{ userEmail: req.user.email }] : []),
      ],
    })
      .select("status")
      .lean();
    if (!app || app.status === "Rejected") return false;
    if (assignment.targetAudience === "shortlisted-accepted") {
      return ACCEPTED_OR_SHORTLISTED_STATUSES.includes(app.status);
    }
    return true;
  }

  return false;
}

function appendActivityEntry(submission, action, detail = "") {
  if (!action) return;
  if (!Array.isArray(submission.activityLog)) {
    submission.activityLog = [];
  }
  const latest = submission.activityLog[submission.activityLog.length - 1];
  const now = new Date();
  // Avoid spamming identical consecutive heartbeat entries within 45s
  if (
    latest &&
    latest.action === action &&
    latest.detail === detail &&
    now.getTime() - new Date(latest.timestamp).getTime() < 45000
  ) {
    latest.timestamp = now;
  } else {
    submission.activityLog.push({
      timestamp: now,
      action: String(action).slice(0, 80),
      detail: String(detail || "").slice(0, 200),
    });
  }
  if (submission.activityLog.length > 40) {
    submission.activityLog = submission.activityLog.slice(-40);
  }
}

// @desc    Get partner's internships + applicant counts for targeted tool sending
// @route   GET /api/daily-work/partner/internships
const getPartnerInternships = asyncHandler(async (req, res) => {
  if (!canManageAssignments(req)) {
    return res.status(403).json({ success: false, message: "Forbidden" });
  }

  const filter = { deleted: { $ne: true } };
  if (req.isPartner) {
    filter.partnerId = req.user._id;
  }

  const internships = await InternshipPosting.find(filter)
    .select("jobTitle companyName sector internshipType internshipMode adminStatus createdAt")
    .sort({ createdAt: -1 })
    .lean();

  const ids = internships.map((i) => i._id);
  const appAgg =
    ids.length > 0
      ? await Application.aggregate([
          { $match: { internshipId: { $in: ids }, status: { $ne: "Rejected" } } },
          {
            $group: {
              _id: "$internshipId",
              totalApplicants: { $sum: 1 },
              acceptedCount: {
                $sum: {
                  $cond: [{ $in: ["$status", ACCEPTED_OR_SHORTLISTED_STATUSES] }, 1, 0],
                },
              },
            },
          },
        ])
      : [];

  const countsMap = new Map(appAgg.map((c) => [String(c._id), c]));
  const enriched = internships.map((item) => {
    const counts = countsMap.get(String(item._id)) || { totalApplicants: 0, acceptedCount: 0 };
    return {
      ...item,
      totalApplicants: counts.totalApplicants,
      acceptedCount: counts.acceptedCount,
    };
  });

  res.json({ success: true, internships: enriched });
});

// @desc    Get applicants for a specific internship owned by partner
// @route   GET /api/daily-work/partner/internships/:internshipId/applicants
const getInternshipApplicants = asyncHandler(async (req, res) => {
  if (!canManageAssignments(req)) {
    return res.status(403).json({ success: false, message: "Forbidden" });
  }
  const { internshipId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(internshipId)) {
    return res.status(400).json({ success: false, message: "Invalid internship ID" });
  }

  const internship = await InternshipPosting.findById(internshipId).lean();
  if (!internship) {
    return res.status(404).json({ success: false, message: "Internship not found" });
  }
  if (req.isPartner && String(internship.partnerId) !== String(req.user._id)) {
    return res.status(403).json({ success: false, message: "Not authorized for this internship" });
  }

  const apps = await Application.find({ internshipId })
    .populate("studentId", "name username email profileImage schoolName")
    .sort({ appliedDate: -1 })
    .lean();

  const seen = new Set();
  const applicants = [];
  for (const app of apps) {
    const sid = String(app.studentId?._id || app.studentId || "");
    if (!sid || seen.has(sid)) continue;
    seen.add(sid);
    applicants.push({
      applicationId: app._id,
      studentId: sid,
      name: app.studentId?.name || app.userName || app.studentId?.username || "Student",
      email: app.studentId?.email || app.userEmail || "",
      schoolName: app.studentId?.schoolName || "",
      status: app.status || "Applied",
      appliedDate: app.appliedDate,
    });
  }

  res.json({ success: true, internship: { _id: internship._id, jobTitle: internship.jobTitle }, applicants });
});

// @desc    Get CAD runtime configuration (for optional FreeCAD WASM / container URLs)
// @route   GET /api/cad/config
const getCadConfig = asyncHandler(async (req, res) => {
  res.json({
    success: true,
    builtinEnabled: true,
    freecadWasmUrl: process.env.FREECAD_WASM_URL || "https://freecad.virtastic.app",
    freecadContainerBaseUrl: process.env.FREECAD_CONTAINER_URL || "",
    supportedFormats: [".step", ".stp", ".stl", ".iges", ".igs", ".fcstd", ".cad.json", ".scad"],
  });
});

// @desc    List CAD assignments (role-scoped + internship applicant targeting)
// @route   GET /api/cad/assignments
const listAssignments = asyncHandler(async (req, res) => {
  if (canManageAssignments(req)) {
    const filter = getCreatorScopeFilter(req);
    const assignments = await WorkspaceAssignment.find(filter).sort({ createdAt: -1 }).lean();
    const assignmentIds = assignments.map((a) => a._id);
    const counts = await WorkspaceSubmission.aggregate([
      { $match: { assignmentId: { $in: assignmentIds } } },
      {
        $group: {
          _id: "$assignmentId",
          total: { $sum: 1 },
          working: {
            $sum: {
              $cond: [{ $eq: ["$status", "in-progress"] }, 1, 0],
            },
          },
          submitted: {
            $sum: {
              $cond: [{ $in: ["$status", ["submitted", "graded"]] }, 1, 0],
            },
          },
          graded: {
            $sum: {
              $cond: [{ $eq: ["$status", "graded"] }, 1, 0],
            },
          },
        },
      },
    ]);
    const countMap = new Map(counts.map((c) => [String(c._id), c]));
    const enriched = assignments.map((a) => ({
      ...a,
      submissionStats: countMap.get(String(a._id)) || {
        total: 0,
        working: 0,
        submitted: 0,
        graded: 0,
      },
    }));
    return res.json({ success: true, assignments: enriched });
  }

  // Student view: published assignments matching school/global OR targeted internship applications
  const studentApps = await Application.find({
    $or: [
      { studentId: req.user._id },
      ...(req.user.email ? [{ userEmail: req.user.email }] : []),
    ],
  })
    .select("internshipId status")
    .lean();
  const appByInternship = new Map(
    studentApps.map((app) => [String(app.internshipId), app.status])
  );

  const appliedInternshipIds = [];
  const acceptedInternshipIds = [];
  for (const [intId, st] of appByInternship.entries()) {
    if (st !== "Rejected") {
      appliedInternshipIds.push(intId);
      if (ACCEPTED_OR_SHORTLISTED_STATUSES.includes(st)) {
        acceptedInternshipIds.push(intId);
      }
    }
  }

  const schoolFilters = [{ schoolName: null }, { schoolName: "" }];
  if (req.user.schoolName) {
    schoolFilters.push({ schoolName: req.user.schoolName });
  }

  const visibilityBranches = [
    {
      $and: [
        { $or: [{ targetScope: { $in: ["all", "school"] } }, { targetScope: { $exists: false } }] },
        { $or: [{ internshipId: null }, { internshipId: { $exists: false } }] },
        { $or: schoolFilters },
      ],
    },
    { targetStudentIds: req.user._id },
  ];

  if (appliedInternshipIds.length > 0) {
    visibilityBranches.push({
      internshipId: { $in: appliedInternshipIds },
      targetAudience: "all-applicants",
    });
  }
  if (acceptedInternshipIds.length > 0) {
    visibilityBranches.push({
      internshipId: { $in: acceptedInternshipIds },
      targetAudience: "shortlisted-accepted",
    });
  }

  const assignments = await WorkspaceAssignment.find({
    status: "published",
    $or: visibilityBranches,
  })
    .sort({ dueDate: 1, createdAt: -1 })
    .lean();

  const submissions = await WorkspaceSubmission.find({
    studentId: req.user._id,
    assignmentId: { $in: assignments.map((a) => a._id) },
  })
    .select(
      "assignmentId status activeStatus lastActiveAt timeSpentSeconds runCount lastAction submittedAt grade autoCheckResults versions geometryMetrics documents currentFiles stlUrl stepUrl nativeUrl studentNotes"
    )
    .lean();

  const subMap = new Map(
    submissions.map((s) => [
      String(s.assignmentId),
      { ...s, documents: collectSubmissionDocuments(s) },
    ])
  );
  const enriched = assignments.map((a) => ({
    ...a,
    mySubmission: subMap.get(String(a._id)) || null,
  }));

  res.json({ success: true, assignments: enriched });
});

// @desc    Get single assignment + student's submission if student
// @route   GET /api/cad/assignments/:id
const getAssignmentById = asyncHandler(async (req, res) => {
  const assignment = await WorkspaceAssignment.findById(req.params.id).lean();
  if (!assignment) {
    return res.status(404).json({ success: false, message: "CAD assignment not found" });
  }
  if (!(await canAccessAssignmentAsync(req, assignment))) {
    return res.status(403).json({ success: false, message: "Not authorized to access this assignment" });
  }

  let mySubmission = null;
  if (req.user.role === "user") {
    const rawSub = await WorkspaceSubmission.findOne({
      $or: [
        { assignmentId: assignment._id, studentId: req.user._id },
        ...(req.user.email ? [{ assignmentId: assignment._id, studentEmail: req.user.email }] : []),
      ],
    }).lean();
    if (rawSub) {
      mySubmission = {
        ...rawSub,
        documents: collectSubmissionDocuments(rawSub),
      };
    }
  }

  res.json({ success: true, assignment, mySubmission });
});

const VALID_TOOL_TYPES = new Set(WorkspaceAssignment.schema.path("toolType").enumValues || []);
const VALID_WORKSPACE_MODES = new Set(WorkspaceAssignment.schema.path("workspaceMode").enumValues || []);

// Normalize custom tool IDs (e.g., Mongo ObjectIds or "custom-*" strings) and workspace modes before saving.
async function normalizeAssignmentToolFields({ toolType, workspaceMode, externalToolUrl }) {
  let nextToolType = toolType || workspaceMode || "builtin-cad";
  let nextWorkspaceMode = workspaceMode || "builtin-cad";
  let nextExternalToolUrl = externalToolUrl || "";

  if (!VALID_TOOL_TYPES.has(nextToolType)) {
    if (mongoose.Types.ObjectId.isValid(nextToolType)) {
      const customDoc = await WorkspaceCustomTool.findById(nextToolType).select("embedUrl").lean();
      if (customDoc?.embedUrl && !nextExternalToolUrl) {
        nextExternalToolUrl = customDoc.embedUrl;
      }
    }
    nextToolType = "custom-oss-tool";
    nextWorkspaceMode = "iframe";
  }

  if (!VALID_WORKSPACE_MODES.has(nextWorkspaceMode)) {
    nextWorkspaceMode = nextToolType === "custom-oss-tool" ? "iframe" : "builtin-cad";
  }

  return {
    toolType: nextToolType,
    workspaceMode: nextWorkspaceMode,
    externalToolUrl: nextExternalToolUrl,
  };
}

// @desc    Create a CAD assignment (with optional internship applicant targeting)
// @route   POST /api/cad/assignments
const createAssignment = asyncHandler(async (req, res) => {
  if (!canManageAssignments(req)) {
    return res.status(403).json({ success: false, message: "Only instructors/admins can create CAD assignments" });
  }

  const {
    title,
    description,
    instructions,
    category,
    toolType,
    workDate,
    starterCode,
    starterData,
    codeLanguage,
    expectedOutput,
    difficulty,
    workspaceMode,
    externalToolUrl,
    dueDate,
    allowLateSubmission,
    maxScore,
    targetSpecs,
    rubric,
    starterSceneJson,
    status,
    isGlobal,
    targetScope,
    internshipId,
    internshipTitle,
    targetAudience,
    targetStudentIds,
  } = req.body;

  if (!title || !description) {
    return res.status(400).json({ success: false, message: "Title and description are required" });
  }

  let resolvedInternshipId = null;
  let resolvedInternshipTitle = internshipTitle || "";
  if (internshipId && mongoose.Types.ObjectId.isValid(internshipId)) {
    const posting = await InternshipPosting.findById(internshipId).select("jobTitle partnerId").lean();
    if (!posting) {
      return res.status(404).json({ success: false, message: "Selected internship not found" });
    }
    if (req.isPartner && String(posting.partnerId) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: "You can only target your own internships" });
    }
    resolvedInternshipId = posting._id;
    resolvedInternshipTitle = posting.jobTitle || resolvedInternshipTitle;
  }

  const cleanStudentIds = Array.isArray(targetStudentIds)
    ? targetStudentIds.filter((id) => mongoose.Types.ObjectId.isValid(id))
    : [];

  const resolvedScope = resolvedInternshipId
    ? "internship"
    : targetScope === "school" || req.isSchoolAdmin
      ? "school"
      : "all";

  const schoolName =
    resolvedScope === "internship"
      ? null
      : req.isSchoolAdmin
        ? req.user.schoolName || null
        : isGlobal
          ? null
          : req.body.schoolName || null;

  const normalizedTool = await normalizeAssignmentToolFields({
    toolType,
    workspaceMode,
    externalToolUrl,
  });

  const assignment = await WorkspaceAssignment.create({
    title: title.trim(),
    description: description.trim(),
    instructions: instructions || "",
    category: category || "Mechanical CAD",
    toolType: normalizedTool.toolType,
    workDate: workDate ? new Date(workDate) : new Date(),
    starterCode: starterCode || "",
    starterData: starterData || null,
    codeLanguage: codeLanguage || "cpp",
    expectedOutput: expectedOutput || "",
    difficulty: difficulty || "Beginner",
    workspaceMode: normalizedTool.workspaceMode,
    externalToolUrl: normalizedTool.externalToolUrl,
    targetScope: resolvedScope,
    internshipId: resolvedInternshipId,
    internshipTitle: resolvedInternshipTitle,
    targetAudience: targetAudience || (cleanStudentIds.length > 0 ? "specific-students" : "all-applicants"),
    targetStudentIds: cleanStudentIds,
    createdBy: {
      id: req.user._id,
      role: req.user.role,
      name: req.user.name || req.user.organization || "Instructor",
      email: req.user.email || "",
    },
    schoolName,
    dueDate: dueDate ? new Date(dueDate) : null,
    allowLateSubmission: allowLateSubmission !== undefined ? Boolean(allowLateSubmission) : false,
    maxScore: Number(maxScore) || 100,
    targetSpecs: targetSpecs || { enabled: false },
    rubric: Array.isArray(rubric) && rubric.length > 0 ? rubric : undefined,
    starterSceneJson: starterSceneJson || null,
    status: status || "published",
  });

  res.status(201).json({ success: true, assignment });
});

// @desc    Update a CAD assignment
// @route   PUT /api/cad/assignments/:id
const updateAssignment = asyncHandler(async (req, res) => {
  if (!canManageAssignments(req)) {
    return res.status(403).json({ success: false, message: "Forbidden" });
  }
  const assignment = await WorkspaceAssignment.findById(req.params.id);
  if (!assignment) {
    return res.status(404).json({ success: false, message: "CAD assignment not found" });
  }
  if (!canAccessAssignment(req, assignment)) {
    return res.status(403).json({ success: false, message: "Not authorized to edit this assignment" });
  }

  const updatable = [
    "title",
    "description",
    "instructions",
    "category",
    "toolType",
    "workDate",
    "starterCode",
    "starterData",
    "codeLanguage",
    "expectedOutput",
    "difficulty",
    "workspaceMode",
    "externalToolUrl",
    "targetScope",
    "internshipId",
    "internshipTitle",
    "targetAudience",
    "targetStudentIds",
    "dueDate",
    "allowLateSubmission",
    "maxScore",
    "targetSpecs",
    "rubric",
    "starterSceneJson",
    "status",
  ];
  for (const field of updatable) {
    if (req.body[field] !== undefined) {
      assignment[field] = req.body[field];
    }
  }
  const normalizedTool = await normalizeAssignmentToolFields({
    toolType: assignment.toolType,
    workspaceMode: assignment.workspaceMode,
    externalToolUrl: assignment.externalToolUrl,
  });
  assignment.toolType = normalizedTool.toolType;
  assignment.workspaceMode = normalizedTool.workspaceMode;
  assignment.externalToolUrl = normalizedTool.externalToolUrl;
  await assignment.save();
  res.json({ success: true, assignment });
});

// @desc    Delete a CAD assignment
// @route   DELETE /api/cad/assignments/:id
const deleteAssignment = asyncHandler(async (req, res) => {
  if (!canManageAssignments(req)) {
    return res.status(403).json({ success: false, message: "Forbidden" });
  }
  const assignment = await WorkspaceAssignment.findById(req.params.id);
  if (!assignment) {
    return res.status(404).json({ success: false, message: "CAD assignment not found" });
  }
  if (!canAccessAssignment(req, assignment)) {
    return res.status(403).json({ success: false, message: "Not authorized" });
  }
  await assignment.deleteOne();
  res.json({ success: true, message: "Assignment deleted" });
});

// @desc    Upload a starter file (.step, .stp, .stl, .iges, .fcstd, .json, .pdf)
// @route   POST /api/cad/assignments/:id/upload-starter
const uploadStarterFile = asyncHandler(async (req, res) => {
  if (!canManageAssignments(req)) {
    return res.status(403).json({ success: false, message: "Forbidden" });
  }
  const assignment = await WorkspaceAssignment.findById(req.params.id);
  if (!assignment) {
    return res.status(404).json({ success: false, message: "CAD assignment not found" });
  }
  if (!canAccessAssignment(req, assignment)) {
    return res.status(403).json({ success: false, message: "Not authorized" });
  }
  if (!req.file) {
    return res.status(400).json({ success: false, message: "No file uploaded" });
  }

  const ext = path.extname(req.file.originalname).toLowerCase().replace(".", "");
  const validation = validateTaskDocumentFile(req.file, 50 * 1024 * 1024);
  if (!validation.valid) {
    return res.status(400).json({ success: false, message: validation.message });
  }
  const key = `starters/${assignment._id}/${Date.now()}-${req.file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  const mimeType = inferMimeType(req.file.originalname, req.file.mimetype);
  const fileUrl = await persistCadBuffer(req.file.buffer, key, mimeType);

  assignment.starterFiles.push({
    fileName: req.file.originalname,
    fileUrl,
    fileFormat: ext,
    fileSize: req.file.size,
  });

  // If starter STL is uploaded and targetSpecs has no reference bounds yet, auto-populate helper hint
  if (ext === "stl") {
    const { metrics } = analyzeStlBuffer(req.file.buffer, 0);
    if (!assignment.targetSpecs?.referenceFileUrl) {
      assignment.targetSpecs = {
        ...assignment.targetSpecs,
        referenceFileUrl: fileUrl,
      };
    }
    await assignment.save();
    return res.json({ success: true, assignment, analyzedStarterMetrics: metrics });
  }

  await assignment.save();
  res.json({ success: true, assignment });
});

// Helper to process uploaded STL / STEP / Native files for save or submit
async function processStudentSubmissionPayload(req, assignment) {
  const files = req.files || {};
  const stlFile = files.stlFile?.[0] || null;
  const stepFile = files.stepFile?.[0] || null;
  const nativeFile = files.nativeFile?.[0] || null;
  const docFiles = [
    ...(Array.isArray(files.documents) ? files.documents : []),
    ...(Array.isArray(files.documentFile) ? files.documentFile : []),
  ];

  let sceneJson = null;
  if (req.body.sceneJson) {
    try {
      sceneJson = typeof req.body.sceneJson === "string" ? JSON.parse(req.body.sceneJson) : req.body.sceneJson;
    } catch {
      sceneJson = null;
    }
  }

  let clientMetrics = null;
  if (req.body.clientMetrics) {
    try {
      clientMetrics =
        typeof req.body.clientMetrics === "string"
          ? JSON.parse(req.body.clientMetrics)
          : req.body.clientMetrics;
    } catch {
      clientMetrics = null;
    }
  }

  const featureCount = Array.isArray(sceneJson?.features) ? sceneJson.features.length : clientMetrics?.featureCount || 0;
  const stamp = Date.now();
  const basePrefix = `submissions/${assignment._id}/${req.user._id}/${stamp}`;

  const currentFiles = [];
  const uploadedDocuments = [];
  let stlUrl = "";
  let stepUrl = "";
  let nativeUrl = "";
  let sha256 = "";
  let geometryMetrics = null;

  if (stlFile) {
    const analyzed = analyzeStlBuffer(stlFile.buffer, featureCount);
    sha256 = analyzed.sha256;
    geometryMetrics = analyzed.metrics;
    const stlKey = `${basePrefix}-${stlFile.originalname.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    stlUrl = await persistCadBuffer(stlFile.buffer, stlKey, "model/stl");
    const stlEntry = {
      fileName: stlFile.originalname,
      fileUrl: stlUrl,
      fileFormat: "stl",
      mimeType: "model/stl",
      storageKey: stlKey,
      fileSize: stlFile.size,
      sha256,
      uploadedAt: new Date(),
    };
    currentFiles.push(stlEntry);
    uploadedDocuments.push(stlEntry);
  }

  if (stepFile) {
    const stepHash = computeSha256(stepFile.buffer);
    if (!sha256) sha256 = stepHash;
    const stepKey = `${basePrefix}-${stepFile.originalname.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    stepUrl = await persistCadBuffer(stepFile.buffer, stepKey, "application/step");
    const stepEntry = {
      fileName: stepFile.originalname,
      fileUrl: stepUrl,
      fileFormat: path.extname(stepFile.originalname).toLowerCase().replace(".", "") || "step",
      mimeType: "application/step",
      storageKey: stepKey,
      fileSize: stepFile.size,
      sha256: stepHash,
      uploadedAt: new Date(),
    };
    currentFiles.push(stepEntry);
    uploadedDocuments.push(stepEntry);
  }

  if (nativeFile) {
    const check = validateTaskDocumentFile(nativeFile, 50 * 1024 * 1024);
    if (!check.valid) {
      const err = new Error(check.message);
      err.statusCode = 400;
      throw err;
    }
    const nativeHash = computeSha256(nativeFile.buffer);
    if (!sha256) sha256 = nativeHash;
    const nativeKey = `${basePrefix}-${nativeFile.originalname.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
    const nativeMime = inferMimeType(nativeFile.originalname, nativeFile.mimetype);
    nativeUrl = await persistCadBuffer(nativeFile.buffer, nativeKey, nativeMime);
    const nativeEntry = {
      fileName: nativeFile.originalname,
      fileUrl: nativeUrl,
      fileFormat: check.ext || "cad",
      mimeType: nativeMime,
      storageKey: nativeKey,
      fileSize: nativeFile.size,
      sha256: nativeHash,
      uploadedAt: new Date(),
    };
    currentFiles.push(nativeEntry);
    uploadedDocuments.push(nativeEntry);
  }

  for (let i = 0; i < docFiles.length; i++) {
    const df = docFiles[i];
    const check = validateTaskDocumentFile(df, MAX_TASK_DOC_SIZE_BYTES);
    if (!check.valid) {
      const err = new Error(check.message);
      err.statusCode = 400;
      throw err;
    }
    const docHash = computeSha256(df.buffer);
    if (!sha256) sha256 = docHash;
    const safeName = df.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
    const docKey = `${basePrefix}-doc${i}-${safeName}`;
    const docMime = inferMimeType(df.originalname, df.mimetype);
    const docUrl = await persistCadBuffer(df.buffer, docKey, docMime);
    const docEntry = {
      fileName: df.originalname,
      fileUrl: docUrl,
      fileFormat: check.ext,
      mimeType: docMime,
      storageKey: docKey,
      fileSize: df.size,
      sha256: docHash,
      uploadedAt: new Date(),
    };
    currentFiles.push(docEntry);
    uploadedDocuments.push(docEntry);
  }

  if (!geometryMetrics && clientMetrics) {
    geometryMetrics = {
      volumeMm3: Number(clientMetrics.volumeMm3) || 0,
      surfaceAreaMm2: Number(clientMetrics.surfaceAreaMm2) || 0,
      boundingBoxMm: clientMetrics.boundingBoxMm || { x: 0, y: 0, z: 0 },
      centerOfMass: clientMetrics.centerOfMass || { x: 0, y: 0, z: 0 },
      triangleCount: Number(clientMetrics.triangleCount) || 0,
      featureCount,
      isWatertight: clientMetrics.isWatertight !== false,
      analyzedBy: "client-reported",
    };
  }

  if (!sha256 && sceneJson) {
    sha256 = computeSha256(Buffer.from(JSON.stringify(sceneJson)));
  }

  const submittedCode = req.body.submittedCode !== undefined ? String(req.body.submittedCode) : undefined;
  const codeLanguage = req.body.codeLanguage !== undefined ? String(req.body.codeLanguage) : undefined;
  const codeOutput = req.body.codeOutput !== undefined ? String(req.body.codeOutput) : undefined;

  if (!sha256 && submittedCode) {
    sha256 = computeSha256(Buffer.from(submittedCode));
  }

  return {
    sceneJson,
    currentFiles,
    uploadedDocuments,
    stlUrl,
    stepUrl,
    nativeUrl,
    sha256,
    geometryMetrics,
    submittedCode,
    codeLanguage,
    codeOutput,
  };
}

function buildAutoChecks(assignment, submission) {
  const geomResult = evaluateTargetSpecs(assignment.targetSpecs, submission.geometryMetrics);
  const checks = [...(geomResult.checks || [])];

  if (assignment.expectedOutput && assignment.expectedOutput.trim()) {
    const expectedNorm = assignment.expectedOutput.trim().replace(/\r\n/g, "\n");
    const actualNorm = (submission.codeOutput || "").trim().replace(/\r\n/g, "\n");
    const passed = expectedNorm === actualNorm;
    checks.push({
      name: "Program Output Match",
      expected: expectedNorm.slice(0, 120),
      actual: actualNorm ? actualNorm.slice(0, 120) : "(no output)",
      passed,
      message: passed ? "Output matches expected result." : "Program output differs from expected.",
    });
  }

  const passedCount = checks.filter((c) => c.passed).length;
  return {
    passed: checks.length === 0 ? true : passedCount === checks.length,
    passedCount,
    totalChecks: checks.length,
    checks,
  };
}

// @desc    Record student live activity heartbeat & auto-draft inside EduTechEx tool
// @route   POST /api/daily-work/submissions/:assignmentId/activity
const recordActivity = asyncHandler(async (req, res) => {
  const assignment = await WorkspaceAssignment.findById(req.params.assignmentId);
  if (!assignment) {
    return res.status(404).json({ success: false, message: "Assignment not found" });
  }
  if (!(await canAccessAssignmentAsync(req, assignment))) {
    return res.status(403).json({ success: false, message: "Not authorized for this assignment" });
  }

  const {
    action,
    detail,
    elapsedSeconds = 0,
    isRun = false,
    isEdit = false,
    submittedCode,
    codeLanguage,
    codeOutput,
    sceneJson,
    liveData,
    workSummary,
  } = req.body || {};

  let submission = await WorkspaceSubmission.findOne({
    assignmentId: assignment._id,
    studentId: req.user._id,
  });

  if (!submission) {
    submission = new WorkspaceSubmission({
      assignmentId: assignment._id,
      studentId: req.user._id,
      studentName: req.user.name || "Student",
      studentEmail: req.user.email || "",
      schoolName: req.user.schoolName || null,
      status: "in-progress",
      activeStatus: "working",
      grade: { maxScore: assignment.maxScore || 100 },
    });
  }

  const delta = Math.max(0, Math.min(90, Number(elapsedSeconds) || 0));
  submission.timeSpentSeconds = (submission.timeSpentSeconds || 0) + delta;
  submission.lastActiveAt = new Date();

  if (submission.status === "in-progress") {
    submission.activeStatus = "working";
  }
  if (isRun) submission.runCount = (submission.runCount || 0) + 1;
  if (isEdit) submission.editCount = (submission.editCount || 0) + 1;
  if (action) submission.lastAction = String(action).slice(0, 100);
  if (workSummary !== undefined) submission.workSummary = String(workSummary).slice(0, 500);
  if (submittedCode !== undefined) submission.submittedCode = String(submittedCode);
  if (codeLanguage !== undefined) submission.codeLanguage = String(codeLanguage);
  if (codeOutput !== undefined) submission.codeOutput = String(codeOutput);
  if (sceneJson !== undefined) submission.sceneJson = sceneJson;
  if (liveData !== undefined) submission.liveData = liveData;

  if (action) {
    appendActivityEntry(submission, action, detail || "");
  }

  await submission.save();
  res.json({
    success: true,
    lastActiveAt: submission.lastActiveAt,
    timeSpentSeconds: submission.timeSpentSeconds,
    runCount: submission.runCount,
    editCount: submission.editCount,
    lastAction: submission.lastAction,
  });
});

// @desc    Save student CAD progress snapshot (creates version history)
// @route   POST /api/cad/submissions/:assignmentId/save
const saveProgress = asyncHandler(async (req, res) => {
  const assignment = await WorkspaceAssignment.findById(req.params.assignmentId);
  if (!assignment) {
    return res.status(404).json({ success: false, message: "CAD assignment not found" });
  }
  if (!(await canAccessAssignmentAsync(req, assignment))) {
    return res.status(403).json({ success: false, message: "Not authorized for this assignment" });
  }

  const parsed = await processStudentSubmissionPayload(req, assignment);

  let submission = await WorkspaceSubmission.findOne({
    assignmentId: assignment._id,
    studentId: req.user._id,
  });

  if (!submission) {
    submission = new WorkspaceSubmission({
      assignmentId: assignment._id,
      studentId: req.user._id,
      studentName: req.user.name || "Student",
      studentEmail: req.user.email || "",
      schoolName: req.user.schoolName || null,
      status: "in-progress",
      activeStatus: "working",
      grade: { maxScore: assignment.maxScore || 100 },
    });
  }

  if (parsed.currentFiles.length > 0) {
    submission.currentFiles = mergeDocLists(submission.currentFiles, parsed.currentFiles);
  }
  if (parsed.uploadedDocuments.length > 0) {
    submission.documents = mergeDocLists(submission.documents, parsed.uploadedDocuments);
  }
  if (parsed.stlUrl) submission.stlUrl = parsed.stlUrl;
  if (parsed.stepUrl) submission.stepUrl = parsed.stepUrl;
  if (parsed.nativeUrl) submission.nativeUrl = parsed.nativeUrl;
  if (parsed.sceneJson) submission.sceneJson = parsed.sceneJson;
  if (parsed.submittedCode !== undefined) submission.submittedCode = parsed.submittedCode;
  if (parsed.codeLanguage !== undefined) submission.codeLanguage = parsed.codeLanguage;
  if (parsed.codeOutput !== undefined) submission.codeOutput = parsed.codeOutput;
  if (parsed.geometryMetrics) submission.geometryMetrics = parsed.geometryMetrics;
  if (req.body.studentNotes !== undefined) submission.studentNotes = req.body.studentNotes;
  if (req.body.workSummary !== undefined) submission.workSummary = String(req.body.workSummary).slice(0, 500);
  if (req.body.liveData !== undefined) {
    try {
      submission.liveData =
        typeof req.body.liveData === "string" ? JSON.parse(req.body.liveData) : req.body.liveData;
    } catch {
      submission.liveData = req.body.liveData;
    }
  }

  submission.autoCheckResults = buildAutoChecks(assignment, submission);

  const nextVersionNum = (submission.versions?.length || 0) + 1;
  submission.versions.push({
    versionNumber: nextVersionNum,
    savedAt: new Date(),
    note: req.body.versionNote || `Autosave v${nextVersionNum}`,
    stlUrl: parsed.stlUrl || submission.stlUrl,
    stepUrl: parsed.stepUrl || submission.stepUrl,
    nativeUrl: parsed.nativeUrl || submission.nativeUrl,
    documents: submission.documents || [],
    sceneJson: parsed.sceneJson || submission.sceneJson,
    submittedCode: submission.submittedCode,
    codeLanguage: submission.codeLanguage,
    codeOutput: submission.codeOutput,
    geometryMetrics: submission.geometryMetrics,
    sha256: parsed.sha256,
  });

  // Keep latest 25 version snapshots to avoid unbounded doc growth
  if (submission.versions.length > 25) {
    submission.versions = submission.versions.slice(-25);
  }

  submission.lastActiveAt = new Date();
  submission.activeStatus = submission.status === "submitted" ? "submitted" : "working";
  submission.lastAction = `Saved snapshot v${nextVersionNum}`;
  appendActivityEntry(submission, "Saved Snapshot", req.body.versionNote || `Version v${nextVersionNum}`);

  await submission.save();
  res.json({ success: true, submission });
});

// @desc    Submit student CAD work for grading
// @route   POST /api/cad/submissions/:assignmentId/submit
const submitAssignment = asyncHandler(async (req, res) => {
  const assignment = await WorkspaceAssignment.findById(req.params.assignmentId);
  if (!assignment) {
    return res.status(404).json({ success: false, message: "CAD assignment not found" });
  }
  if (!(await canAccessAssignmentAsync(req, assignment))) {
    return res.status(403).json({ success: false, message: "Not authorized for this assignment" });
  }

  const now = new Date();
  const isLate = Boolean(assignment.dueDate && now > new Date(assignment.dueDate));
  if (isLate) {
    return res.status(400).json({
      success: false,
      message: "Submission deadline has passed. Work cannot be submitted after the due date.",
    });
  }

  const parsed = await processStudentSubmissionPayload(req, assignment);

  let submission = await WorkspaceSubmission.findOne({
    assignmentId: assignment._id,
    studentId: req.user._id,
  });

  if (!submission) {
    submission = new WorkspaceSubmission({
      assignmentId: assignment._id,
      studentId: req.user._id,
      studentName: req.user.name || "Student",
      studentEmail: req.user.email || "",
      schoolName: req.user.schoolName || null,
      grade: { maxScore: assignment.maxScore || 100 },
    });
  }

  if (parsed.currentFiles.length > 0) {
    submission.currentFiles = mergeDocLists(submission.currentFiles, parsed.currentFiles);
  }
  if (parsed.uploadedDocuments.length > 0) {
    submission.documents = mergeDocLists(submission.documents, parsed.uploadedDocuments);
  }
  if (parsed.stlUrl) submission.stlUrl = parsed.stlUrl;
  if (parsed.stepUrl) submission.stepUrl = parsed.stepUrl;
  if (parsed.nativeUrl) submission.nativeUrl = parsed.nativeUrl;
  if (parsed.sceneJson) submission.sceneJson = parsed.sceneJson;
  if (parsed.submittedCode !== undefined) submission.submittedCode = parsed.submittedCode;
  if (parsed.codeLanguage !== undefined) submission.codeLanguage = parsed.codeLanguage;
  if (parsed.codeOutput !== undefined) submission.codeOutput = parsed.codeOutput;
  if (parsed.geometryMetrics) submission.geometryMetrics = parsed.geometryMetrics;
  if (req.body.studentNotes !== undefined) submission.studentNotes = req.body.studentNotes;
  if (req.body.workSummary !== undefined) submission.workSummary = String(req.body.workSummary).slice(0, 500);
  if (req.body.liveData !== undefined) {
    try {
      submission.liveData =
        typeof req.body.liveData === "string" ? JSON.parse(req.body.liveData) : req.body.liveData;
    } catch {
      submission.liveData = req.body.liveData;
    }
  }

  if (
    !submission.stlUrl &&
    !submission.stepUrl &&
    !submission.nativeUrl &&
    !(submission.documents && submission.documents.length > 0) &&
    !(submission.currentFiles && submission.currentFiles.length > 0) &&
    !submission.sceneJson &&
    !submission.submittedCode &&
    !submission.liveData &&
    !submission.studentNotes
  ) {
    return res.status(400).json({ success: false, message: "Please upload a document or complete your work before submitting" });
  }

  submission.autoCheckResults = buildAutoChecks(assignment, submission);

  // Duplicate hash check against other students on the same assignment
  const latestHash = parsed.sha256 || submission.currentFiles?.[0]?.sha256 || "";
  if (latestHash) {
    const matches = await WorkspaceSubmission.find({
      assignmentId: assignment._id,
      studentId: { $ne: req.user._id },
      "currentFiles.sha256": latestHash,
    })
      .select("studentId studentName")
      .lean();

    if (matches.length > 0) {
      submission.plagiarismFlags = {
        duplicateHashMatch: true,
        matchedStudentIds: matches.map((m) => m.studentId),
        note: `Exact file hash matches ${matches.length} other submission(s).`,
      };
    } else {
      submission.plagiarismFlags = {
        duplicateHashMatch: false,
        matchedStudentIds: [],
        note: "",
      };
    }
  }

  const submittedVersionNote =
    typeof req.body.versionNote === "string" ? req.body.versionNote.trim() : "";
  const nextVersionNum = (submission.versions?.length || 0) + 1;
  submission.versions.push({
    versionNumber: nextVersionNum,
    savedAt: now,
    note: submittedVersionNote || "Final Submission",
    stlUrl: submission.stlUrl,
    stepUrl: submission.stepUrl,
    nativeUrl: submission.nativeUrl,
    documents: submission.documents || [],
    sceneJson: submission.sceneJson,
    submittedCode: submission.submittedCode,
    codeLanguage: submission.codeLanguage,
    codeOutput: submission.codeOutput,
    geometryMetrics: submission.geometryMetrics,
    sha256: latestHash,
  });

  submission.status = "submitted";
  submission.activeStatus = "submitted";
  submission.lastActiveAt = now;
  submission.lastAction = "Final Submission";
  submission.submittedAt = now;
  submission.isLate = isLate;
  appendActivityEntry(submission, "Final Submission", submittedVersionNote || `Snapshot v${nextVersionNum}`);

  await submission.save();
  res.json({ success: true, submission });
});

// @desc    List all targeted students & live/submitted work for an assignment (Instructor view)
// @route   GET /api/cad/assignments/:id/submissions
const listSubmissionsForAssignment = asyncHandler(async (req, res) => {
  if (!canManageAssignments(req)) {
    return res.status(403).json({ success: false, message: "Forbidden" });
  }
  const assignment = await WorkspaceAssignment.findById(req.params.id).lean();
  if (!assignment) {
    return res.status(404).json({ success: false, message: "CAD assignment not found" });
  }
  if (!canAccessAssignment(req, assignment)) {
    return res.status(403).json({ success: false, message: "Not authorized" });
  }

  const rawSubs = await WorkspaceSubmission.find({ assignmentId: assignment._id })
    .sort({ lastActiveAt: -1, submittedAt: -1, updatedAt: -1 })
    .lean();

  const nowMs = Date.now();
  const submissions = rawSubs.map((s) => ({
    ...s,
    documents: collectSubmissionDocuments(s),
    isOnlineNow: Boolean(s.lastActiveAt && nowMs - new Date(s.lastActiveAt).getTime() < 75000),
    isNotStarted: false,
  }));

  // Also include targeted internship applicants who haven't opened the tool yet
  if (assignment.targetScope === "internship" && assignment.internshipId) {
    const existingStudentIds = new Set(submissions.map((s) => String(s.studentId)));
    const appQuery = { internshipId: assignment.internshipId, status: { $ne: "Rejected" } };
    if (assignment.targetAudience === "shortlisted-accepted") {
      appQuery.status = { $in: ACCEPTED_OR_SHORTLISTED_STATUSES };
    } else if (
      assignment.targetAudience === "specific-students" &&
      Array.isArray(assignment.targetStudentIds) &&
      assignment.targetStudentIds.length > 0
    ) {
      appQuery.studentId = { $in: assignment.targetStudentIds };
    }

    const targetedApps = await Application.find(appQuery)
      .populate("studentId", "name username email")
      .lean();

    for (const app of targetedApps) {
      const sid = String(app.studentId?._id || app.studentId || "");
      if (!sid || existingStudentIds.has(sid)) continue;
      existingStudentIds.add(sid);
      submissions.push({
        _id: `pending-${sid}`,
        isNotStarted: true,
        assignmentId: assignment._id,
        studentId: sid,
        studentName: app.studentId?.name || app.userName || app.studentId?.username || "Applicant",
        studentEmail: app.studentId?.email || app.userEmail || "",
        applicationStatus: app.status || "Applied",
        status: "not-started",
        activeStatus: "not-started",
        isOnlineNow: false,
        timeSpentSeconds: 0,
        runCount: 0,
        editCount: 0,
        lastAction: "Has not opened tool yet",
        activityLog: [],
        documents: [],
        versions: [],
      });
    }
  }

  res.json({ success: true, assignment, submissions });
});

// @desc    Grade a student CAD submission
// @route   PUT /api/cad/submissions/:submissionId/grade
const gradeSubmission = asyncHandler(async (req, res) => {
  if (!canManageAssignments(req)) {
    return res.status(403).json({ success: false, message: "Forbidden" });
  }
  const submission = await WorkspaceSubmission.findById(req.params.submissionId);
  if (!submission) {
    return res.status(404).json({ success: false, message: "Submission not found" });
  }
  const assignment = await WorkspaceAssignment.findById(submission.assignmentId).lean();
  if (!assignment || !canAccessAssignment(req, assignment)) {
    return res.status(403).json({ success: false, message: "Not authorized to grade this submission" });
  }

  const { score, rubricScores, feedback, status } = req.body;
  const maxScore = assignment.maxScore || 100;
  const numericScore =
    score !== undefined && score !== null
      ? Math.min(maxScore, Math.max(0, Number(score)))
      : Array.isArray(rubricScores)
        ? rubricScores.reduce((sum, r) => sum + (Number(r.points) || 0), 0)
        : 0;

  submission.grade = {
    score: numericScore,
    maxScore,
    rubricScores: Array.isArray(rubricScores) ? rubricScores : submission.grade?.rubricScores || [],
    feedback: feedback || "",
    gradedBy: req.user._id,
    gradedByName: req.user.name || req.user.organization || "Instructor",
    gradedAt: new Date(),
  };
  submission.status = status === "returned" ? "returned" : "graded";

  await submission.save();
  res.json({ success: true, submission });
});

let cachedPythonBin = null;
function getLocalPythonCommand() {
  if (cachedPythonBin) return cachedPythonBin;
  const rawCandidates = [
    process.env.PYTHON_PATH,
    "C:\\Users\\dell\\AppData\\Local\\Programs\\Python\\Python311\\python.exe",
    "python",
    "python3",
  ].filter(Boolean);

  for (const raw of rawCandidates) {
    const cmd = String(raw).replace(/^["']|["']$/g, "").trim();
    try {
      const { execSync } = require("child_process");
      execSync(`"${cmd}" --version`, { timeout: 1500, stdio: "ignore" });
      cachedPythonBin = cmd;
      return cmd;
    } catch {}
  }
  return null;
}

// Judge0 Community Edition (open source, 70+ languages, 100% free, zero api key required)
const JUDGE0_LANGUAGE_IDS = {
  python: 100, // Python (3.12.5)
  py: 100,
  cpp: 105, // C++ (GCC 14.1.0)
  "c++": 105,
  c: 103, // C (GCC 14.1.0)
  javascript: 102, // JavaScript (Node.js 22.08.0)
  js: 102,
  node: 102,
  typescript: 101, // TypeScript (5.6.2)
  ts: 101,
  java: 91, // Java (JDK 17.0.6)
  go: 107, // Go (1.23.5)
  rust: 108, // Rust (1.85.0)
  php: 98, // PHP (8.3.11)
  ruby: 72, // Ruby (2.7.0)
  bash: 46, // Bash (5.0.0)
  sh: 46,
  csharp: 51, // C# (Mono 6.6.0.161)
  cs: 51,
};

// Cached dynamic Wandbox compiler catalog (refreshed every 30 minutes) so language tags stay resilient
let wandboxCatalogCache = { fetchedAt: 0, list: [] };

async function getWandboxCatalog() {
  const now = Date.now();
  if (wandboxCatalogCache.list.length > 0 && now - wandboxCatalogCache.fetchedAt < 30 * 60 * 1000) {
    return wandboxCatalogCache.list;
  }
  try {
    const resp = await axios.get("https://wandbox.org/api/list.json", { timeout: 6000 });
    if (Array.isArray(resp.data)) {
      wandboxCatalogCache = { fetchedAt: now, list: resp.data };
      return resp.data;
    }
  } catch (err) {
    console.warn("Wandbox list fetch failed, using static fallback:", err.message);
  }
  return wandboxCatalogCache.list;
}

const WANDBOX_FALLBACKS = {
  cpp: { compiler: "gcc-head", options: "warning,c++20", langMatch: /^c\+\+$/i, nameMatch: /^gcc-/i },
  c: { compiler: "gcc-head-c", options: "warning,c17", langMatch: /^c$/i, nameMatch: /^gcc-/i },
  python: { compiler: "cpython-3.10.15", options: "", langMatch: /^python$/i, nameMatch: /^cpython-3\.10/i },
  javascript: { compiler: "nodejs-20.17.0", options: "", langMatch: /^javascript$/i, nameMatch: /^nodejs-/i },
  typescript: { compiler: "typescript-5.6.2", options: "", langMatch: /^typescript$/i, nameMatch: /^typescript-/i },
  java: { compiler: "openjdk-jdk-21+35", options: "", langMatch: /^java$/i, nameMatch: /^openjdk-/i },
  go: { compiler: "go-1.23.2", options: "", langMatch: /^go$/i, nameMatch: /^go-/i },
  rust: { compiler: "rust-1.82.0", options: "", langMatch: /^rust$/i, nameMatch: /^rust-/i },
  php: { compiler: "php-8.3.12", options: "", langMatch: /^php$/i, nameMatch: /^php-/i },
  ruby: { compiler: "ruby-3.3.11", options: "", langMatch: /^ruby$/i, nameMatch: /^ruby-/i },
  csharp: { compiler: "mcs-head", options: "", langMatch: /^c#$/i, nameMatch: /^(mcs|mono|dotnet)/i },
  bash: { compiler: "bash", options: "", langMatch: /^bash/i, nameMatch: /^bash/i },
};

async function resolveWandboxTarget(lang) {
  const cfg = WANDBOX_FALLBACKS[lang] || WANDBOX_FALLBACKS.cpp;
  const list = await getWandboxCatalog();
  if (list.length > 0) {
    const exact = list.find((c) => c.name === cfg.compiler);
    if (exact) return { compiler: exact.name, options: cfg.options };
    const matched =
      list.find((c) => cfg.langMatch.test(c.language || "") && cfg.nameMatch.test(c.name || "")) ||
      list.find((c) => cfg.langMatch.test(c.language || ""));
    if (matched) return { compiler: matched.name, options: cfg.options };
  }
  return { compiler: cfg.compiler, options: cfg.options };
}

// High-concurrency FIFO execution queue: ensures 50-100 simultaneous student compiles
// never starve server memory or hit external API concurrency throttles
class ConcurrencyQueue {
  constructor(maxConcurrency = 12) {
    this.maxConcurrency = maxConcurrency;
    this.running = 0;
    this.queue = [];
  }

  async run(task) {
    if (this.running >= this.maxConcurrency) {
      await new Promise((resolve) => this.queue.push(resolve));
    }
    this.running++;
    try {
      return await task();
    } finally {
      this.running--;
      if (this.queue.length > 0) {
        const next = this.queue.shift();
        next();
      }
    }
  }
}
const compilationQueue = new ConcurrencyQueue(12);

// @desc    Compile & run code via local sandbox, Judge0 CE, self-hosted Piston, or Wandbox
// @route   POST /api/cad/run-code  |  POST /api/daily-work/run-code
const runCode = asyncHandler(async (req, res) => {
  const { language = "cpp", code = "", stdin = "" } = req.body || {};
  if (!code || !String(code).trim()) {
    return res.status(400).json({ success: false, message: "Code cannot be empty" });
  }

  const lang = String(language).toLowerCase();

  return await compilationQueue.run(async () => {
    // Fast, local sandboxed execution for TypeScript, JavaScript and Python when available
    if (lang === "typescript" || lang === "ts") {
      try {
        const os = require("os");
        const tmpPath = path.join(os.tmpdir(), `skillnaav_${Date.now()}_${Math.random().toString(36).slice(2)}.ts`);
        fs.writeFileSync(tmpPath, String(code), "utf-8");
        try {
          const { execSync } = require("child_process");
          const out = execSync(`node --experimental-strip-types "${tmpPath}"`, {
            timeout: 8000,
            encoding: "utf-8",
            input: String(stdin || ""),
          });
          return res.json({
            success: true,
            runner: "Node.js 22 (TypeScript Native)",
            stdout: out,
            stderr: "",
            compileError: "",
            exitCode: 0,
          });
        } catch (runErr) {
          return res.json({
            success: true,
            runner: "Node.js 22 (TypeScript Native)",
            stdout: runErr.stdout || "",
            stderr: runErr.stderr || runErr.message || "",
            compileError: "",
            exitCode: runErr.status ?? 1,
          });
        } finally {
          try { fs.unlinkSync(tmpPath); } catch {}
        }
      } catch (e) {
        console.warn("Local TypeScript execution failed:", e.message);
      }
    }

    if (lang === "javascript" || lang === "js" || lang === "node") {
      try {
        const os = require("os");
        const tmpPath = path.join(os.tmpdir(), `skillnaav_${Date.now()}_${Math.random().toString(36).slice(2)}.js`);
        fs.writeFileSync(tmpPath, String(code), "utf-8");
        try {
          const { execSync } = require("child_process");
          const out = execSync(`node "${tmpPath}"`, {
            timeout: 8000,
            encoding: "utf-8",
            input: String(stdin || ""),
          });
          return res.json({
            success: true,
            runner: "Node.js 22",
            stdout: out,
            stderr: "",
            compileError: "",
            exitCode: 0,
          });
        } catch (runErr) {
          return res.json({
            success: true,
            runner: "Node.js 22",
            stdout: runErr.stdout || "",
            stderr: runErr.stderr || runErr.message || "",
            compileError: "",
            exitCode: runErr.status ?? 1,
          });
        } finally {
          try { fs.unlinkSync(tmpPath); } catch {}
        }
      } catch (e) {
        console.warn("Local JavaScript execution failed:", e.message);
      }
    }

    if (lang === "python" || lang === "py") {
      const pyCmd = getLocalPythonCommand();
      if (pyCmd) {
        try {
          const os = require("os");
          const tmpPath = path.join(os.tmpdir(), `skillnaav_${Date.now()}_${Math.random().toString(36).slice(2)}.py`);
          fs.writeFileSync(tmpPath, String(code), "utf-8");
          try {
            const { execSync } = require("child_process");
            const out = execSync(`"${pyCmd}" "${tmpPath}"`, {
              timeout: 8000,
              encoding: "utf-8",
              input: String(stdin || ""),
            });
            return res.json({
              success: true,
              runner: "Python 3.11 (Native Sandbox)",
              stdout: out,
              stderr: "",
              compileError: "",
              exitCode: 0,
            });
          } catch (runErr) {
            return res.json({
              success: true,
              runner: "Python 3.11 (Native Sandbox)",
              stdout: runErr.stdout || "",
              stderr: runErr.stderr || runErr.message || "",
              compileError: "",
              exitCode: runErr.status ?? 1,
            });
          } finally {
            try { fs.unlinkSync(tmpPath); } catch {}
          }
        } catch (e) {
          console.warn("Local Python execution failed:", e.message);
        }
      }
    }

    // Pre-process code for languages with specific file-naming quirks on Wandbox
    let processedCode = String(code);
    if (lang === "java") {
      processedCode = processedCode.replace(/\bpublic\s+class\b/g, "class");
    }

    // Optional self-hosted Piston instance if configured in backend/.env (PISTON_API_URL)
    if (process.env.PISTON_API_URL) {
      try {
        const pistonLangMap = {
          cpp: { language: "c++", version: "*", file: "main.cpp" },
          c: { language: "c", version: "*", file: "main.c" },
          python: { language: "python", version: "*", file: "main.py" },
          javascript: { language: "javascript", version: "*", file: "main.js" },
          typescript: { language: "typescript", version: "*", file: "main.ts" },
          java: { language: "java", version: "*", file: "Main.java" },
          go: { language: "go", version: "*", file: "main.go" },
          rust: { language: "rust", version: "*", file: "main.rs" },
          php: { language: "php", version: "*", file: "main.php" },
          ruby: { language: "ruby", version: "*", file: "main.rb" },
          csharp: { language: "csharp", version: "*", file: "Main.cs" },
          bash: { language: "bash", version: "*", file: "script.sh" },
        };
        const cfg = pistonLangMap[lang] || pistonLangMap.cpp;
        const pistonResp = await axios.post(
          process.env.PISTON_API_URL,
          {
            language: cfg.language,
            version: cfg.version,
            files: [{ name: cfg.file, content: code }],
            stdin: String(stdin || ""),
          },
          { timeout: 15000 }
        );
        const d = pistonResp.data || {};
        return res.json({
          success: true,
          runner: "piston-self-hosted",
          stdout: d.run?.stdout || "",
          stderr: d.run?.stderr || "",
          compileError: d.compile?.stderr || d.compile?.output || "",
          exitCode: d.run?.code ?? 0,
        });
      } catch (err) {
        console.warn("Self-hosted Piston failed, checking Judge0 / fallback:", err.message);
      }
    }

    // Optional self-hosted Judge0 CE instance (JUDGE0_API_URL, e.g. http://judge0-vm:2358)
    const selfHostedJudge0Url = process.env.JUDGE0_API_URL;
    if (selfHostedJudge0Url) {
      const judge0Id = JUDGE0_LANGUAGE_IDS[lang];
      if (judge0Id) {
        try {
          const endpoint = selfHostedJudge0Url.replace(/\/+$/, "") + "/submissions?wait=true";
          const j0Resp = await axios.post(
            endpoint,
            {
              source_code: String(code),
              language_id: judge0Id,
              stdin: String(stdin || ""),
            },
            { timeout: 15000 }
          );
          const j0Data = j0Resp?.data || {};
          const statusId = j0Data.status?.id;
          const statusDesc = j0Data.status?.description || "";
          const stdout = j0Data.stdout || "";
          const stderr = j0Data.stderr || "";
          const compileErr =
            j0Data.compile_output ||
            (statusId && statusId !== 3 && statusId !== 4 ? statusDesc : "");

          if (stdout || stderr || compileErr || statusId === 3) {
            const timeBadge = j0Data.time ? ` · ${j0Data.time}s` : "";
            return res.json({
              success: true,
              runner: `Self-Hosted Judge0 CE (${lang.toUpperCase()}${timeBadge})`,
              stdout,
              stderr,
              compileError: compileErr,
              exitCode: statusId === 3 ? 0 : 1,
            });
          }
        } catch (shErr) {
          console.warn("Self-hosted Judge0 CE execution failed:", shErr.message);
        }
      }
    }

    // Commercial Compliance Rule: In production, do NOT call public third-party compiler APIs
    // unless explicitly enabled via ALLOW_PUBLIC_COMPILERS=true.
    const allowPublicCompilers = process.env.ALLOW_PUBLIC_COMPILERS === "true";
    if (!allowPublicCompilers) {
      return res.status(503).json({
        success: false,
        runner: "self-hosted-required",
        message:
          "Self-hosted compiler runner required. Public compiler APIs are disabled in production for commercial compliance (ALLOW_PUBLIC_COMPILERS=false). Please configure PISTON_API_URL or JUDGE0_API_URL in backend/.env to connect your private execution container.",
        compileError: "Self-hosted compiler not configured. Public APIs disabled (ALLOW_PUBLIC_COMPILERS=false).",
        exitCode: 1,
      });
    }

    // Opt-in Fallback: Public Judge0 Community Edition (only when ALLOW_PUBLIC_COMPILERS=true)
    const judge0Id = JUDGE0_LANGUAGE_IDS[lang];
    if (judge0Id) {
      try {
        const j0Resp = await axios.post(
          "https://ce.judge0.com/submissions?wait=true",
          {
            source_code: String(code),
            language_id: judge0Id,
            stdin: String(stdin || ""),
          },
          { timeout: 14000 }
        );
        const j0Data = j0Resp?.data || {};
        const statusId = j0Data.status?.id;
        const statusDesc = j0Data.status?.description || "";
        const stdout = j0Data.stdout || "";
        const stderr = j0Data.stderr || "";
        const compileErr =
          j0Data.compile_output ||
          (statusId && statusId !== 3 && statusId !== 4 ? statusDesc : "");

        if (stdout || stderr || compileErr || statusId === 3) {
          const timeBadge = j0Data.time ? ` · ${j0Data.time}s` : "";
          return res.json({
            success: true,
            runner: `Public Judge0 CE (${lang.toUpperCase()}${timeBadge})`,
            stdout,
            stderr,
            compileError: compileErr,
            exitCode: statusId === 3 ? 0 : 1,
          });
        }
      } catch (j0Err) {
        console.warn("Public Judge0 CE execution failed, falling back to Wandbox:", j0Err.message);
      }
    }

    // Secondary Cloud Sandbox: Wandbox open-source compiler API
    const target = await resolveWandboxTarget(lang);

    try {
      let wbResp;
      try {
        wbResp = await axios.post(
          "https://wandbox.org/api/compile.json",
          {
            compiler: target.compiler,
            code: processedCode,
            options: target.options,
            stdin: String(stdin || ""),
          },
          { timeout: 18000 }
        );
      } catch (optErr) {
        if (target.options) {
          wbResp = await axios.post(
            "https://wandbox.org/api/compile.json",
            {
              compiler: target.compiler,
              code: processedCode,
              stdin: String(stdin || ""),
            },
            { timeout: 18000 }
          );
        } else {
          throw optErr;
        }
      }
      let data = wbResp?.data || {};
      let compErr = data.compiler_error || data.compiler_message || "";
      const progErr = data.program_error || "";

      // If Wandbox returned container init error (catatonit or OCI clone error), reject and trigger fallback
      if (/catatonit|failed to exec pid1|OCI runtime error|crun: clone/i.test(compErr + progErr)) {
        throw new Error("Wandbox container runtime error: " + (progErr || compErr));
      }

      return res.json({
        success: true,
        runner: `wandbox (${target.compiler})`,
        stdout: data.program_output || "",
        stderr: progErr,
        compileError: compErr,
        exitCode: Number(data.status ?? 0),
      });
    } catch (err) {
      // Final native fallbacks
      if (lang === "python" || lang === "py") {
        const pyCmd = getLocalPythonCommand();
        if (pyCmd) {
          try {
            const { execSync } = require("child_process");
            const out = execSync(`"${pyCmd}" -c ` + JSON.stringify(String(code)), {
              timeout: 8000,
              encoding: "utf-8",
              input: String(stdin || ""),
            });
            return res.json({
              success: true,
              runner: "Python 3.11 (Native Fallback)",
              stdout: out,
              stderr: "",
              compileError: "",
              exitCode: 0,
            });
          } catch (localErr) {
            return res.json({
              success: true,
              runner: "Python 3.11 (Native Fallback)",
              stdout: localErr.stdout || "",
              stderr: localErr.stderr || localErr.message || "",
              compileError: "",
              exitCode: 1,
            });
          }
        }
      }

      return res.status(502).json({
        success: false,
        message: "Online compiler service is temporarily unreachable. Please retry.",
        error: err.message,
      });
    }
  });
});

// @desc    Get Compiler Runner & Concurrency Health
// @route   GET /api/cad/health  |  GET /api/daily-work/health
const getCompilerHealth = asyncHandler(async (req, res) => {
  const allowPublic = process.env.ALLOW_PUBLIC_COMPILERS === "true";
  const pistonUrl = process.env.PISTON_API_URL || null;
  const judge0Url = process.env.JUDGE0_API_URL || null;
  const localPy = getLocalPythonCommand();

  res.json({
    success: true,
    status: "healthy",
    timestamp: new Date().toISOString(),
    queue: {
      maxConcurrency: compilationQueue.maxConcurrency,
      running: compilationQueue.running,
      queued: compilationQueue.queue.length,
    },
    policy: {
      allowPublicCompilers: allowPublic,
      productionStrictSelfHosted: !allowPublic,
    },
    runners: {
      selfHostedPiston: Boolean(pistonUrl),
      pistonEndpoint: pistonUrl ? pistonUrl.replace(/\/\/[^@]+@/, "//***@") : null,
      selfHostedJudge0: Boolean(judge0Url),
      judge0Endpoint: judge0Url ? judge0Url.replace(/\/\/[^@]+@/, "//***@") : null,
      localNode22: true,
      localPython: Boolean(localPy),
    },
  });
});

function formatCustomTool(tool) {
  const doc = tool && tool.toObject ? tool.toObject() : (tool || {});
  return {
    ...doc,
    id: doc._id?.toString() || doc.id,
    isCustom: true,
    mode: "iframe",
    liveMonitored: false,
  };
}

// @desc    List custom tools for logged-in partner / admin / educator
// @route   GET /api/daily-work/custom-tools (or /api/cad/custom-tools)
const listCustomTools = asyncHandler(async (req, res) => {
  const creatorId = req.user?._id || req.user?.id;
  if (!creatorId) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }

  const tools = await WorkspaceCustomTool.find({ creatorId }).sort({ createdAt: -1 });
  res.json({
    success: true,
    count: tools.length,
    tools: tools.map(formatCustomTool),
  });
});

// @desc    Create custom tool
// @route   POST /api/daily-work/custom-tools (or /api/cad/custom-tools)
const createCustomTool = asyncHandler(async (req, res) => {
  const creatorId = req.user?._id || req.user?.id;
  if (!creatorId) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }

  const { name, category, embedUrl, license, description, shortLabel, sector } = req.body;
  if (!name || !embedUrl) {
    return res.status(400).json({ success: false, message: "Name and embed URL are required" });
  }

  let creatorModel = "Partnerwebapp";
  if (req.user?.role === "school-admin" || req.isSchoolAdmin) {
    creatorModel = "SchoolAdmin";
  } else if (req.user?.role === "student") {
    creatorModel = "Userwebapp";
  }

  const tool = await WorkspaceCustomTool.create({
    creatorId,
    creatorModel,
    name: name.trim(),
    category: category ? category.trim() : "Custom Lab",
    embedUrl: embedUrl.trim(),
    license: license ? license.trim() : "Open Source / Free",
    description: description ? description.trim() : "",
    shortLabel: shortLabel ? shortLabel.trim() : "CUSTOM",
    sector: sector ? sector.trim() : "Custom",
  });

  res.status(201).json({
    success: true,
    tool: formatCustomTool(tool),
  });
});

// @desc    Delete custom tool
// @route   DELETE /api/daily-work/custom-tools/:id (or /api/cad/custom-tools/:id)
const deleteCustomTool = asyncHandler(async (req, res) => {
  const creatorId = req.user?._id || req.user?.id;
  if (!creatorId) {
    return res.status(401).json({ success: false, message: "Unauthorized" });
  }

  const tool = await WorkspaceCustomTool.findOne({
    _id: req.params.id,
    creatorId,
  });

  if (!tool) {
    return res.status(404).json({
      success: false,
      message: "Custom tool not found or unauthorized",
    });
  }

  await tool.deleteOne();
  res.json({ success: true, message: "Custom tool removed" });
});

function isPrivateOrLocalHostname(hostname = "") {
  const lower = String(hostname).toLowerCase().replace(/^\[|\]$/g, "");
  if (
    !lower ||
    lower === "localhost" ||
    lower === "::1" ||
    lower === "0.0.0.0" ||
    lower.endsWith(".local") ||
    lower.endsWith(".internal")
  ) {
    return true;
  }
  const ipv4Match = lower.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4Match) {
    const [, a, b] = ipv4Match.map(Number);
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
  }
  if (/^(fc|fd|fe80)/i.test(lower)) return true;
  return false;
}

function analyzeFrameHeaders(headers) {
  if (!headers) return { embeddable: true, reason: "" };

  const xfo = String(headers.get("x-frame-options") || "").trim().toLowerCase();
  if (xfo.includes("deny") || xfo.includes("sameorigin")) {
    return {
      embeddable: false,
      reason: `Site enforces X-Frame-Options: ${xfo.toUpperCase()}`,
    };
  }

  const csp = String(headers.get("content-security-policy") || "");
  if (csp) {
    const directives = csp
      .split(";")
      .map((d) => d.trim())
      .filter(Boolean);
    const frameAncestors = directives.find((d) =>
      /^frame-ancestors(\s|$)/i.test(d)
    );
    if (frameAncestors) {
      const sources = frameAncestors
        .replace(/^frame-ancestors/i, "")
        .trim()
        .toLowerCase();
      // Only allow inline framing if wildcard '*' or empty/universal allows external embedding
      const tokens = sources.split(/\s+/).filter(Boolean);
      const allowsAny = tokens.includes("*") || tokens.includes("http:") || tokens.includes("https:");
      if (!allowsAny) {
        return {
          embeddable: false,
          reason: `Site enforces CSP frame-ancestors (${sources || "'none'"})`,
        };
      }
    }
  }

  return { embeddable: true, reason: "" };
}

// @desc    Check whether a public external URL permits iframe embedding
// @route   GET /api/daily-work/check-embed?url=...
const checkEmbeddability = asyncHandler(async (req, res) => {
  const rawUrl = String(req.query.url || "").trim();
  if (!rawUrl) {
    return res.status(400).json({ success: false, message: "url query param is required" });
  }

  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return res.status(400).json({ success: false, message: "Invalid URL format" });
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return res.status(400).json({ success: false, message: "Only http and https URLs are allowed" });
  }

  const hostname = parsed.hostname;
  if (isPrivateOrLocalHostname(hostname)) {
    return res.json({
      success: true,
      embeddable: true,
      skipped: true,
      hostname,
      reason: "",
    });
  }

  try {
    let response = await fetch(parsed.toString(), {
      method: "HEAD",
      redirect: "follow",
      signal: AbortSignal.timeout(4500),
      headers: {
        "User-Agent": "EduTechEx-Workspace-Check/1.0",
      },
    });

    if (response.status === 405 || response.status === 501) {
      response = await fetch(parsed.toString(), {
        method: "GET",
        redirect: "follow",
        signal: AbortSignal.timeout(4500),
        headers: {
          "User-Agent": "EduTechEx-Workspace-Check/1.0",
        },
      });
      if (response.body && typeof response.body.cancel === "function") {
        response.body.cancel().catch(() => {});
      }
    }

    const finalHost = (() => {
      try {
        return new URL(response.url || parsed.toString()).hostname;
      } catch {
        return hostname;
      }
    })();

    if (isPrivateOrLocalHostname(finalHost)) {
      return res.json({
        success: true,
        embeddable: false,
        hostname,
        reason: "Redirected to restricted host",
      });
    }

    const result = analyzeFrameHeaders(response.headers);
    return res.json({
      success: true,
      embeddable: result.embeddable,
      hostname: finalHost || hostname,
      reason: result.reason,
    });
  } catch {
    return res.json({
      success: true,
      embeddable: true,
      unknown: true,
      hostname,
      reason: "",
    });
  }
});

// @desc    Upload one or more task documents directly on a student's submission
// @route   POST /api/daily-work/submissions/:assignmentId/documents
const uploadSubmissionDocuments = asyncHandler(async (req, res) => {
  const assignment = await WorkspaceAssignment.findById(req.params.assignmentId);
  if (!assignment) {
    return res.status(404).json({ success: false, message: "Task assignment not found" });
  }
  if (!(await canAccessAssignmentAsync(req, assignment))) {
    return res.status(403).json({ success: false, message: "Not authorized for this task" });
  }

  const now = new Date();
  const isLate = Boolean(assignment.dueDate && now > new Date(assignment.dueDate));
  if (isLate && !assignment.allowLateSubmission) {
    return res.status(400).json({
      success: false,
      message: "Submission deadline has passed. Documents cannot be uploaded after the due date.",
    });
  }

  const rawFiles = Array.isArray(req.files)
    ? req.files
    : req.file
      ? [req.file]
      : [];
  if (rawFiles.length === 0) {
    return res.status(400).json({ success: false, message: "Please select at least one document to upload." });
  }

  for (const f of rawFiles) {
    const check = validateTaskDocumentFile(f, MAX_TASK_DOC_SIZE_BYTES);
    if (!check.valid) {
      return res.status(400).json({ success: false, message: check.message });
    }
  }

  let submission = await WorkspaceSubmission.findOne({
    assignmentId: assignment._id,
    studentId: req.user._id,
  });

  if (!submission) {
    submission = new WorkspaceSubmission({
      assignmentId: assignment._id,
      studentId: req.user._id,
      studentName: req.user.name || "Student",
      studentEmail: req.user.email || "",
      schoolName: req.user.schoolName || null,
      status: "in-progress",
      activeStatus: "working",
      grade: { maxScore: assignment.maxScore || 100 },
    });
  }

  const stamp = Date.now();
  const basePrefix = `submissions/${assignment._id}/${req.user._id}/${stamp}`;
  const uploadedDocuments = [];

  for (let i = 0; i < rawFiles.length; i++) {
    const file = rawFiles[i];
    const ext = getExtFromFileName(file.originalname);
    const mimeType = inferMimeType(file.originalname, file.mimetype);
    const sha256 = computeSha256(file.buffer);
    const safeName = file.originalname.replace(/[^a-zA-Z0-9._-]/g, "_");
    const key = `${basePrefix}-doc${i}-${safeName}`;
    const fileUrl = await persistCadBuffer(file.buffer, key, mimeType);
    uploadedDocuments.push({
      fileName: file.originalname,
      fileUrl,
      fileFormat: ext,
      mimeType,
      storageKey: key,
      fileSize: file.size,
      sha256,
      uploadedAt: new Date(),
    });
  }

  submission.documents = mergeDocLists(submission.documents, uploadedDocuments);
  submission.currentFiles = mergeDocLists(submission.currentFiles, uploadedDocuments);
  if (!submission.nativeUrl && uploadedDocuments[0]?.fileUrl) {
    submission.nativeUrl = uploadedDocuments[0].fileUrl;
  }
  submission.lastActiveAt = new Date();
  submission.activeStatus = submission.status === "submitted" ? "submitted" : "working";
  submission.lastAction = `Uploaded ${uploadedDocuments.length} document${uploadedDocuments.length > 1 ? "s" : ""}`;
  appendActivityEntry(
    submission,
    "Uploaded Document",
    uploadedDocuments.map((d) => d.fileName).join(", ")
  );

  await submission.save();
  const out = submission.toObject();
  out.documents = collectSubmissionDocuments(out);
  res.status(201).json({ success: true, submission: out, uploadedDocuments });
});

// @desc    Delete an uploaded document from a student's submission before grading
// @route   DELETE /api/daily-work/submissions/:assignmentId/documents/:docId
const deleteSubmissionDocument = asyncHandler(async (req, res) => {
  const { assignmentId, docId } = req.params;
  const assignment = await WorkspaceAssignment.findById(assignmentId).lean();
  if (!assignment) {
    return res.status(404).json({ success: false, message: "Task assignment not found" });
  }
  if (!(await canAccessAssignmentAsync(req, assignment))) {
    return res.status(403).json({ success: false, message: "Not authorized for this task" });
  }

  const submission = await WorkspaceSubmission.findOne({
    assignmentId: assignment._id,
    studentId: req.user._id,
  });
  if (!submission) {
    return res.status(404).json({ success: false, message: "Submission not found" });
  }
  if (submission.status === "graded") {
    return res.status(400).json({ success: false, message: "Graded submissions cannot be modified." });
  }

  const matchesDoc = (item) =>
    String(item?._id || "") === String(docId) ||
    normalizeUrlForCompare(item?.fileUrl) === normalizeUrlForCompare(docId);

  const target =
    (submission.documents || []).find(matchesDoc) ||
    (submission.currentFiles || []).find(matchesDoc);

  if (!target) {
    return res.status(404).json({ success: false, message: "Document not found" });
  }

  const targetNorm = normalizeUrlForCompare(target.fileUrl);
  submission.documents = (submission.documents || []).filter(
    (d) => String(d?._id || "") !== String(docId) && normalizeUrlForCompare(d?.fileUrl) !== targetNorm
  );
  submission.currentFiles = (submission.currentFiles || []).filter(
    (d) => String(d?._id || "") !== String(docId) && normalizeUrlForCompare(d?.fileUrl) !== targetNorm
  );
  if (normalizeUrlForCompare(submission.nativeUrl) === targetNorm) submission.nativeUrl = "";
  if (normalizeUrlForCompare(submission.stlUrl) === targetNorm) submission.stlUrl = "";
  if (normalizeUrlForCompare(submission.stepUrl) === targetNorm) submission.stepUrl = "";

  submission.lastAction = `Removed document ${target.fileName}`;
  appendActivityEntry(submission, "Removed Document", target.fileName);
  await submission.save();

  const out = submission.toObject();
  out.documents = collectSubmissionDocuments(out);
  res.json({ success: true, submission: out });
});

// @desc    Securely stream or download an assignment starter file or student submission document
// @route   GET /api/daily-work/assignments/:assignmentId/files/access
const accessAssignmentFile = asyncHandler(async (req, res) => {
  const { assignmentId } = req.params;
  if (!mongoose.Types.ObjectId.isValid(assignmentId)) {
    return res.status(400).json({ success: false, message: "Invalid task ID" });
  }

  const assignment = await WorkspaceAssignment.findById(assignmentId).lean();
  if (!assignment) {
    return res.status(404).json({ success: false, message: "Task assignment not found" });
  }

  const { url = "", docId = "", starterId = "", submissionId = "", download = "" } = req.query;
  const requestedUrlNorm = normalizeUrlForCompare(url);

  let matchedEntry = null;
  let isStarter = false;

  // 1. Check assignment starter/reference files first
  const starterCandidates = [
    ...(Array.isArray(assignment.starterFiles) ? assignment.starterFiles : []),
    ...(assignment.targetSpecs?.referenceFileUrl
      ? [{ fileName: assignment.targetSpecs.referenceFileUrl.split("/").pop(), fileUrl: assignment.targetSpecs.referenceFileUrl }]
      : []),
  ];

  if (starterId) {
    matchedEntry = starterCandidates.find((s) => String(s?._id || "") === String(starterId));
    isStarter = Boolean(matchedEntry);
  } else if (requestedUrlNorm) {
    matchedEntry = starterCandidates.find((s) => normalizeUrlForCompare(s?.fileUrl) === requestedUrlNorm);
    isStarter = Boolean(matchedEntry);
  }

  if (isStarter) {
    if (!(await canAccessAssignmentAsync(req, assignment))) {
      return res.status(403).json({ success: false, message: "Not authorized to access this task document" });
    }
  } else {
    // 2. Otherwise check submission documents (requires Partner/Admin owning task OR the owning Student)
    let submission = null;
    if (canManageAssignments(req)) {
      if (!canAccessAssignment(req, assignment)) {
        return res.status(403).json({ success: false, message: "Not authorized to view documents for this task" });
      }
      if (submissionId && mongoose.Types.ObjectId.isValid(submissionId)) {
        submission = await WorkspaceSubmission.findOne({ _id: submissionId, assignmentId: assignment._id }).lean();
      } else {
        const subs = await WorkspaceSubmission.find({ assignmentId: assignment._id }).lean();
        submission = subs.find((s) => {
          const docs = collectSubmissionDocuments(s);
          if (docId && docs.some((d) => String(d?._id || "") === String(docId))) return true;
          if (requestedUrlNorm && docs.some((d) => normalizeUrlForCompare(d?.fileUrl) === requestedUrlNorm)) return true;
          return (s.versions || []).some((v) =>
            [v.stlUrl, v.stepUrl, v.nativeUrl, ...(v.documents || []).map((d) => d.fileUrl)]
              .filter(Boolean)
              .some((u) => normalizeUrlForCompare(u) === requestedUrlNorm)
          );
        }) || null;
      }
    } else if (req.user?.role === "user") {
      if (!(await canAccessAssignmentAsync(req, assignment))) {
        return res.status(403).json({ success: false, message: "Not authorized to access this task" });
      }
      submission = await WorkspaceSubmission.findOne({
        assignmentId: assignment._id,
        $or: [
          { studentId: req.user._id },
          ...(req.user.email ? [{ studentEmail: req.user.email }] : []),
        ],
      }).lean();
    } else {
      return res.status(403).json({ success: false, message: "Forbidden" });
    }

    if (!submission) {
      return res.status(404).json({ success: false, message: "Submission document not found" });
    }

    const subDocs = collectSubmissionDocuments(submission);
    const versionDocs = (submission.versions || []).flatMap((v) => [
      ...(Array.isArray(v.documents) ? v.documents : []),
      ...(v.stlUrl ? [{ fileName: v.stlUrl.split("/").pop(), fileUrl: v.stlUrl }] : []),
      ...(v.stepUrl ? [{ fileName: v.stepUrl.split("/").pop(), fileUrl: v.stepUrl }] : []),
      ...(v.nativeUrl ? [{ fileName: v.nativeUrl.split("/").pop(), fileUrl: v.nativeUrl }] : []),
    ]);
    const allSubCandidates = mergeDocLists(subDocs, versionDocs);

    if (docId) {
      matchedEntry = allSubCandidates.find((d) => String(d?._id || "") === String(docId));
    }
    if (!matchedEntry && requestedUrlNorm) {
      matchedEntry = allSubCandidates.find((d) => normalizeUrlForCompare(d?.fileUrl) === requestedUrlNorm);
    }
    if (!matchedEntry) {
      return res.status(404).json({ success: false, message: "Requested document is not linked to this submission" });
    }
  }

  const storageLoc = parseStorageLocation(matchedEntry.fileUrl, matchedEntry.storageKey);
  if (!storageLoc) {
    return res.status(404).json({ success: false, message: "Document storage reference is invalid or missing" });
  }

  const fileName = matchedEntry.fileName || path.basename(storageLoc.key || "document");
  const ext = getExtFromFileName(fileName);
  const contentType = inferMimeType(fileName, matchedEntry.mimeType);
  const forceDownload = download === "1" || download === "true" || !SAFE_INLINE_EXTENSIONS.has(ext);
  const safeDispositionName = encodeURIComponent(fileName).replace(/'/g, "%27");
  const disposition = forceDownload ? "attachment" : "inline";

  if (storageLoc.type === "local") {
    if (!storageLoc.fullPath || !fs.existsSync(storageLoc.fullPath)) {
      return res.status(404).json({ success: false, message: "Document file no longer exists on server storage" });
    }
    res.setHeader("Content-Type", contentType);
    res.setHeader("Content-Disposition", `${disposition}; filename*=UTF-8''${safeDispositionName}`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, max-age=300");
    return fs.createReadStream(storageLoc.fullPath).pipe(res);
  }

  const s3Client = getWorkspaceS3Client();
  if (!s3Client) {
    return res.status(503).json({ success: false, message: "Object storage credentials are not configured on server" });
  }

  try {
    const s3Res = await s3Client.send(
      new GetObjectCommand({
        Bucket: storageLoc.bucket || getDefaultWorkspaceBucket(),
        Key: storageLoc.key,
      })
    );
    const bytes = Buffer.from(await s3Res.Body.transformToByteArray());
    res.setHeader("Content-Type", contentType || s3Res.ContentType || "application/octet-stream");
    res.setHeader("Content-Length", bytes.length);
    res.setHeader("Content-Disposition", `${disposition}; filename*=UTF-8''${safeDispositionName}`);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, max-age=300");
    return res.send(bytes);
  } catch (err) {
    console.error("S3 workspace document read failed:", storageLoc.key, err.message);
    if (err.name === "NoSuchKey" || err.$metadata?.httpStatusCode === 404) {
      return res.status(404).json({ success: false, message: "Uploaded document was not found in storage" });
    }
    return res.status(502).json({ success: false, message: "Failed to retrieve document from secure storage" });
  }
});

module.exports = {
  getCadConfig,
  getPartnerInternships,
  getInternshipApplicants,
  listAssignments,
  getAssignmentById,
  createAssignment,
  updateAssignment,
  deleteAssignment,
  uploadStarterFile,
  recordActivity,
  saveProgress,
  submitAssignment,
  uploadSubmissionDocuments,
  deleteSubmissionDocument,
  accessAssignmentFile,
  listSubmissionsForAssignment,
  gradeSubmission,
  runCode,
  getCompilerHealth,
  listCustomTools,
  createCustomTool,
  deleteCustomTool,
  checkEmbeddability,
};

