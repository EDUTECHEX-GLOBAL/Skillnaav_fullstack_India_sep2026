const express = require("express");
const multer = require("multer");
const { authenticate } = require("../../middlewares/authMiddleware");
const {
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
} = require("../../controllers/workspaceController");

const router = express.Router();

const cadMemoryUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024, files: 12 }, // 50 MB max per upload
});

const handleWorkspaceUpload = (middleware) => (req, res, next) => {
  middleware(req, res, (err) => {
    if (err) {
      return res.status(400).json({
        success: false,
        message: err.message || "File upload error (max 50 MB).",
      });
    }
    next();
  });
};

// Public open-source compiler runner, health check & CAD config
router.get("/config", getCadConfig);
router.get("/health", getCompilerHealth);
router.get("/check-embed", checkEmbeddability);
router.post("/run-code", runCode);

router.use(authenticate);

// Isolated custom tools per authenticated partner / instructor
router.get("/custom-tools", listCustomTools);
router.post("/custom-tools", createCustomTool);
router.delete("/custom-tools/:id", deleteCustomTool);

router.get("/partner/internships", getPartnerInternships);
router.get("/partner/internships/:internshipId/applicants", getInternshipApplicants);

router.get("/assignments", listAssignments);
router.post("/assignments", createAssignment);
router.get("/assignments/:id", getAssignmentById);
router.put("/assignments/:id", updateAssignment);
router.delete("/assignments/:id", deleteAssignment);

router.post(
  "/assignments/:id/upload-starter",
  handleWorkspaceUpload(cadMemoryUpload.single("file")),
  uploadStarterFile
);

router.get("/assignments/:id/submissions", listSubmissionsForAssignment);
router.get("/assignments/:assignmentId/files/access", accessAssignmentFile);

const submissionUploadFields = handleWorkspaceUpload(
  cadMemoryUpload.fields([
    { name: "stlFile", maxCount: 1 },
    { name: "stepFile", maxCount: 1 },
    { name: "nativeFile", maxCount: 1 },
    { name: "documents", maxCount: 10 },
    { name: "documentFile", maxCount: 5 },
  ])
);

router.post("/submissions/:assignmentId/activity", recordActivity);
router.post(
  "/submissions/:assignmentId/documents",
  handleWorkspaceUpload(cadMemoryUpload.array("documents", 10)),
  uploadSubmissionDocuments
);
router.delete("/submissions/:assignmentId/documents/:docId", deleteSubmissionDocument);
router.post("/submissions/:assignmentId/save", submissionUploadFields, saveProgress);
router.post("/submissions/:assignmentId/submit", submissionUploadFields, submitAssignment);
router.put("/submissions/:submissionId/grade", gradeSubmission);

module.exports = router;

