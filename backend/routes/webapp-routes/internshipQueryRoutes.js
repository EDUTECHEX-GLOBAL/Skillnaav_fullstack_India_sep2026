const express = require("express");
const router = express.Router();
const {
  sendQuery,
  getStudentQuery,
  getInternshipQueries,
  getPartnerQueryCounts,
  getPartnerUnreadSummary,
  getAdminQueryCounts,
  getAdminUnreadSummary,
  getSchoolAdminQueryCounts,
  getSchoolAdminUnreadSummary,
  updateQueryStatus,
  markAdminQueriesRead,
  markPartnerQueriesRead,
} = require("../../controllers/internshipQueryController");
const { authenticate } = require("../../middlewares/authMiddleware");

// Optional authenticate helper that doesn't 401 if token is absent
const optionalAuth = (req, res, next) => {
  const auth = req.headers.authorization;
  if (auth && auth.startsWith("Bearer ")) {
    return authenticate(req, res, next);
  }
  next();
};

// Send query or reply
router.post("/send", optionalAuth, sendQuery);

// Student gets their query thread for an internship
router.get("/student/:internshipId", optionalAuth, getStudentQuery);

// Partner / Admin gets all queries for an internship
router.get("/internship/:internshipId", optionalAuth, getInternshipQueries);

// Partner unread counts
router.get("/partner/:partnerId/counts", optionalAuth, getPartnerQueryCounts);

// Partner unread doubts summary for notifications
router.get("/partner/:partnerId/unread-summary", optionalAuth, getPartnerUnreadSummary);

// Admin unread counts
router.get("/admin/counts", optionalAuth, getAdminQueryCounts);

// Admin unread doubts summary for notifications
router.get("/admin/unread-summary", optionalAuth, getAdminUnreadSummary);

// School Admin unread counts & thread counts
router.get("/school-admin/:schoolAdminId/counts", optionalAuth, getSchoolAdminQueryCounts);

// School Admin unread doubts summary
router.get("/school-admin/:schoolAdminId/unread-summary", optionalAuth, getSchoolAdminUnreadSummary);

// Mark unread doubts as read for Partner or Admin
router.patch("/partner/:partnerId/read", optionalAuth, markPartnerQueriesRead);
router.patch("/admin/read", optionalAuth, markAdminQueriesRead);

// Update status
router.patch("/:queryId/status", optionalAuth, updateQueryStatus);

module.exports = router;
