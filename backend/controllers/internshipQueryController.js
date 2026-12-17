const mongoose = require("mongoose");
const InternshipQuery = require("../models/webapp-models/InternshipQueryModel");
const Internship = require("../models/webapp-models/internshipPostModel");
const User = require("../models/webapp-models/userModel");
const Partner = require("../models/webapp-models/partnerModel");
const Admin = require("../models/webapp-models/adminModel");
const SchoolAdmin = require("../models/webapp-models/schoolAdmin/SchoolAdminModel");
const Notification = require("../models/webapp-models/NotificationModel");
const { getIO } = require("../utils/socket");

// Resolve the authoritative list of student IDs registered under a School Admin.
// Returns null if schoolAdminId is missing or invalid.
const getSchoolStudentIdsForAdmin = async (schoolAdminId) => {
  if (!schoolAdminId || !mongoose.Types.ObjectId.isValid(String(schoolAdminId))) {
    return null;
  }
  return User.find({ schoolAdmin: schoolAdminId }).distinct("_id");
};

// Helper to notify via socket
const emitSocketUpdate = (query) => {
  try {
    const io = getIO();
    if (!io) return;
    io.emit("internshipQueryMessage", {
      queryId: query._id,
      internshipId: query.internshipId,
      studentId: query.studentId,
      partnerId: query.partnerId,
      schoolAdminId: query.schoolAdminId || null,
      lastMessage: query.lastMessage,
      lastSenderRole: query.lastSenderRole,
      status: query.status,
      unreadCountForSchoolAdmin: query.unreadCountForSchoolAdmin || 0,
    });
    const adminPayload = {
      queryId: query._id,
      internshipId: query.internshipId,
      studentName: query.studentName,
      jobTitle: query.jobTitle,
      companyName: query.companyName,
      message: query.lastMessage,
      lastSenderRole: query.lastSenderRole,
      unreadCountForAdmin: query.unreadCountForAdmin,
    };
    io.emit("adminDoubtNotification", adminPayload);
    io.to("admin_notifications").emit("adminDoubtNotification", adminPayload);

    if (query.schoolAdminId) {
      const schoolPayload = {
        queryId: query._id,
        internshipId: query.internshipId,
        schoolAdminId: String(query.schoolAdminId),
        studentName: query.studentName,
        jobTitle: query.jobTitle,
        companyName: query.companyName,
        message: query.lastMessage,
        lastSenderRole: query.lastSenderRole,
        unreadCountForSchoolAdmin: query.unreadCountForSchoolAdmin || 0,
      };
      io.emit("schoolAdminDoubtNotification", schoolPayload);
      io.to(`schoolAdmin_${query.schoolAdminId}`).emit("schoolAdminDoubtNotification", schoolPayload);
    }
  } catch (err) {
    // Non-blocking socket failure
  }
};

/**
 * Send a new doubt / query or reply
 * POST /api/internship-queries/send
 */
exports.sendQuery = async (req, res) => {
  try {
    const {
      internshipId,
      queryId,
      message,
      senderRole: explicitRole,
      senderName: explicitName,
    } = req.body;

    if (!message || !message.trim()) {
      return res.status(400).json({ error: "Message content is required." });
    }

    // Determine sender identity and role
    let senderRole = explicitRole;
    let senderId = req.user?._id || req.body.senderId || req.body.schoolAdminId;
    let senderName = explicitName || req.user?.name || req.user?.schoolName || "";

    if (!senderRole) {
      if (req.isAdmin || req.user?.isAdmin || req.user?.role === "Super Admin" || req.user?.role === "admin") {
        senderRole = "admin";
        senderName = senderName || "Admin Support";
      } else if (req.isPartner || req.user?.role === "partner") {
        senderRole = "partner";
        senderName = senderName || req.user?.companyName || req.user?.name || "Partner";
      } else if (req.isSchoolAdmin || req.user?.schoolName || req.user?.role === "schoolAdmin") {
        senderRole = "schoolAdmin";
        senderName = senderName || req.user?.schoolName || "School Admin";
      } else {
        senderRole = "student";
        senderName = senderName || req.user?.name || "Student";
      }
    }

    let query = null;

    if (queryId) {
      query = await InternshipQuery.findById(queryId);
    }

    // If query not found by ID or no queryId provided, check by internshipId & studentId
    if (!query && internshipId) {
      const studentId = senderRole === "student" ? (senderId || req.user?._id) : req.body.studentId;
      if (studentId) {
        query = await InternshipQuery.findOne({ internshipId, studentId });
      }
    }

    // If still no query and sender is student, create a new one!
    let studentDoc = null;
    if (!query) {
      if (senderRole !== "student") {
        return res.status(400).json({ error: "Cannot create a new query thread without an existing student query." });
      }

      if (!internshipId) {
        return res.status(400).json({ error: "internshipId is required." });
      }

      const internship = await Internship.findById(internshipId);
      if (!internship) {
        return res.status(404).json({ error: "Internship not found." });
      }

      studentDoc = senderId ? await User.findById(senderId).select("name email schoolAdmin").lean() : null;

      query = new InternshipQuery({
        internshipId: internship._id,
        partnerId: internship.partnerId,
        schoolAdminId: studentDoc?.schoolAdmin || null,
        studentId: senderId,
        studentName: senderName || studentDoc?.name || "Student",
        studentEmail: studentDoc?.email || req.body.studentEmail || "",
        jobTitle: internship.jobTitle || "",
        companyName: internship.companyName || "",
        status: "open",
        messages: [],
      });
    } else {
      // Keep schoolAdminId strictly synchronized with the student's User record
      // so normal B2C students (schoolAdmin === null) are never exposed to School Admins.
      studentDoc = query.studentId
        ? await User.findById(query.studentId).select("schoolAdmin").lean()
        : null;
      const authoritativeSchoolAdminId = studentDoc?.schoolAdmin || null;
      if (String(query.schoolAdminId || "") !== String(authoritativeSchoolAdminId || "")) {
        query.schoolAdminId = authoritativeSchoolAdminId;
        if (!authoritativeSchoolAdminId) {
          query.unreadCountForSchoolAdmin = 0;
        }
      }
    }

    // Resolve authoritative School Admin display name and access check
    let resolvedSchoolAdminName = senderName;
    if (senderRole === "schoolAdmin") {
      const callerSchoolAdminId = req.body.schoolAdminId || req.user?._id || senderId;
      if (
        !callerSchoolAdminId ||
        !query.schoolAdminId ||
        String(query.schoolAdminId) !== String(callerSchoolAdminId)
      ) {
        return res.status(403).json({ error: "You can only reply to doubts from students enrolled under your school." });
      }
      senderId = callerSchoolAdminId;
      const saDoc = await SchoolAdmin.findById(callerSchoolAdminId).select("schoolName profile.contactPerson").lean();
      if (saDoc?.schoolName) {
        resolvedSchoolAdminName = explicitName || saDoc.schoolName;
      }
    }

    // Create the message object
    const newMessage = {
      senderId: senderId || (query ? query.studentId : null),
      senderRole,
      senderName:
        senderRole === "admin"
          ? "Admin Support"
          : senderRole === "partner"
          ? (query.companyName || senderName || "Partner")
          : senderRole === "schoolAdmin"
          ? (resolvedSchoolAdminName || "School Admin")
          : (senderName || query.studentName || "Student"),
      message: message.trim(),
      createdAt: new Date(),
      readByStudent: senderRole === "student",
      readByPartner: senderRole === "partner",
      readByAdmin: senderRole === "admin",
      readBySchoolAdmin: senderRole === "schoolAdmin",
    };

    query.messages.push(newMessage);
    query.lastMessage = message.trim();
    query.lastMessageAt = new Date();
    query.lastSenderRole = senderRole;

    if (senderRole === "student") {
      query.unreadCountForPartner = (query.unreadCountForPartner || 0) + 1;
      query.unreadCountForAdmin = (query.unreadCountForAdmin || 0) + 1;
      if (query.schoolAdminId) {
        query.unreadCountForSchoolAdmin = (query.unreadCountForSchoolAdmin || 0) + 1;
      }
      query.status = "open";
    } else if (senderRole === "partner") {
      query.unreadCountForStudent = (query.unreadCountForStudent || 0) + 1;
      query.unreadCountForAdmin = (query.unreadCountForAdmin || 0) + 1;
      if (query.schoolAdminId) {
        query.unreadCountForSchoolAdmin = (query.unreadCountForSchoolAdmin || 0) + 1;
      }
      query.status = "replied";
    } else if (senderRole === "admin") {
      query.unreadCountForStudent = (query.unreadCountForStudent || 0) + 1;
      query.unreadCountForPartner = (query.unreadCountForPartner || 0) + 1;
      if (query.schoolAdminId) {
        query.unreadCountForSchoolAdmin = (query.unreadCountForSchoolAdmin || 0) + 1;
      }
      query.status = "replied";
    } else if (senderRole === "schoolAdmin") {
      query.unreadCountForStudent = (query.unreadCountForStudent || 0) + 1;
      query.unreadCountForPartner = (query.unreadCountForPartner || 0) + 1;
      query.unreadCountForAdmin = (query.unreadCountForAdmin || 0) + 1;
      query.unreadCountForSchoolAdmin = 0;
      query.status = "replied";
    }

    await query.save();

    // ── Create In-App Notifications for Student / Partner / School Admin ───────
    try {
      const studentDashboardBase = query.schoolAdminId ? "/b2b-main-page" : "/user-main-page";
      const studentNotifLink = `${studentDashboardBase}?openTab=home&openDoubt=${query.internshipId}`;
      const trimmedMsg = message.trim();

      if ((senderRole === "admin" || senderRole === "partner" || senderRole === "schoolAdmin") && query.studentId) {
        const replyTitle =
          senderRole === "admin"
            ? `Admin Support replied to your doubt on ${query.jobTitle || "Internship"}`
            : senderRole === "schoolAdmin"
            ? `${newMessage.senderName} (School Admin) replied to your doubt on ${query.jobTitle || "Internship"}`
            : `${query.companyName || "Partner"} replied to your doubt on ${query.jobTitle || "Internship"}`;

        await Notification.create({
          studentId: query.studentId,
          title: replyTitle,
          message: `${newMessage.senderName}: "${trimmedMsg}"`,
          type: "general",
          link: studentNotifLink,
        });
      }

      if ((senderRole === "student" || senderRole === "schoolAdmin") && query.partnerId) {
        await Notification.create({
          partnerId: query.partnerId,
          title:
            senderRole === "schoolAdmin"
              ? `School Admin replied on ${query.jobTitle || "Internship"}`
              : `New Doubt on ${query.jobTitle || "Internship"}`,
          message:
            senderRole === "schoolAdmin"
              ? `${newMessage.senderName} (re: ${query.studentName || "Student"}): "${trimmedMsg}"`
              : `${query.studentName || "A student"} asked: "${trimmedMsg}"`,
          type: "general",
          link: `/partner-main-page?openDoubt=${query.internshipId}`,
        });
      }

      if (query.schoolAdminId && senderRole !== "schoolAdmin") {
        await Notification.create({
          schoolAdminId: query.schoolAdminId,
          userId: query.schoolAdminId,
          title:
            senderRole === "student"
              ? `New Student Doubt on ${query.jobTitle || "Internship"}`
              : `${newMessage.senderName} replied on ${query.studentName || "Student"}'s doubt`,
          message:
            senderRole === "student"
              ? `${query.studentName || "Your student"} asked: "${trimmedMsg}"`
              : `${newMessage.senderName}: "${trimmedMsg}"`,
          type: "general",
          link: `/schooladmin/dashboard/internships?openDoubt=${query.internshipId}`,
        });
      }
    } catch (notifErr) {
      console.error("Failed to create in-app notification:", notifErr?.message);
    }

    emitSocketUpdate(query);

    return res.status(200).json({
      success: true,
      message: "Message sent successfully.",
      query,
    });
  } catch (error) {
    console.error("sendQuery error:", error);
    return res.status(500).json({ error: "Failed to send message.", details: error.message });
  }
};

/**
 * Student retrieves their query thread for a specific internship
 * GET /api/internship-queries/student/:internshipId?studentId=...
 */
exports.getStudentQuery = async (req, res) => {
  try {
    const { internshipId } = req.params;
    const studentId = req.user?._id || req.query.studentId;

    if (!internshipId || !studentId) {
      return res.status(400).json({ error: "internshipId and studentId are required." });
    }

    const query = await InternshipQuery.findOne({ internshipId, studentId });

    if (query) {
      // Mark student as read
      let updated = false;
      query.messages.forEach((msg) => {
        if (!msg.readByStudent) {
          msg.readByStudent = true;
          updated = true;
        }
      });
      if (query.unreadCountForStudent > 0 || updated) {
        query.unreadCountForStudent = 0;
        await query.save();
      }
      // Remove matching in-app doubt notifications once the student views the messages
      await Notification.deleteMany({
        studentId,
        link: { $regex: `openDoubt=${internshipId}` },
      }).catch(() => {});
    }

    return res.status(200).json({ query: query || null });
  } catch (error) {
    console.error("getStudentQuery error:", error);
    return res.status(500).json({ error: "Failed to fetch student query.", details: error.message });
  }
};

/**
 * Partner, Admin, or School Admin gets query threads for an internship
 * GET /api/internship-queries/internship/:internshipId
 */
exports.getInternshipQueries = async (req, res) => {
  try {
    const { internshipId } = req.params;
    const explicitRole = req.query.role;
    const isPartner = explicitRole === "partner" || (!explicitRole && req.isPartner);
    const isAdmin = explicitRole === "admin" || (!explicitRole && req.isAdmin);
    const isSchoolAdmin = explicitRole === "schoolAdmin" || (!explicitRole && req.isSchoolAdmin);
    const schoolAdminId = req.query.schoolAdminId || (req.isSchoolAdmin ? req.user?._id : null) || null;

    if (!internshipId || !mongoose.Types.ObjectId.isValid(internshipId)) {
      return res.status(400).json({ error: "Valid internshipId is required." });
    }

    let filter = { internshipId };
    if (isSchoolAdmin) {
      const schoolStudentIds = await getSchoolStudentIdsForAdmin(schoolAdminId);
      if (schoolStudentIds === null) {
        return res.status(400).json({ error: "Valid schoolAdminId is required for schoolAdmin queries." });
      }
      if (schoolStudentIds.length === 0) {
        return res.status(200).json({ queries: [] });
      }
      filter = {
        internshipId,
        studentId: { $in: schoolStudentIds },
      };
    }

    const queries = await InternshipQuery.find(filter).sort({ lastMessageAt: -1 });

    // Mark as read according to caller role
    for (const q of queries) {
      let needsSave = false;
      if (isSchoolAdmin && schoolAdminId && String(q.schoolAdminId || "") !== String(schoolAdminId)) {
        q.schoolAdminId = schoolAdminId;
        needsSave = true;
      }
      if (isPartner && q.unreadCountForPartner > 0) {
        q.unreadCountForPartner = 0;
        q.messages.forEach((m) => { m.readByPartner = true; });
        needsSave = true;
      }
      if (isAdmin && q.unreadCountForAdmin > 0) {
        q.unreadCountForAdmin = 0;
        q.messages.forEach((m) => { m.readByAdmin = true; });
        needsSave = true;
      }
      if (
        isSchoolAdmin &&
        (q.unreadCountForSchoolAdmin > 0 ||
          q.unreadCountForSchoolAdmin === undefined ||
          q.unreadCountForSchoolAdmin === null)
      ) {
        q.unreadCountForSchoolAdmin = 0;
        q.messages.forEach((m) => { m.readBySchoolAdmin = true; });
        needsSave = true;
      }
      if (needsSave) {
        await q.save();
      }
    }

    if (isSchoolAdmin && schoolAdminId) {
      await Notification.deleteMany({
        $and: [
          { $or: [{ schoolAdminId }, { userId: schoolAdminId }] },
          { link: { $regex: `openDoubt=${internshipId}` } },
        ],
      }).catch(() => {});
    } else if (isPartner) {
      let resolvedPartnerId = queries[0]?.partnerId || req.user?._id || null;
      if (!resolvedPartnerId && mongoose.Types.ObjectId.isValid(internshipId)) {
        const internDoc = await Internship.findById(internshipId).select("partnerId").lean();
        resolvedPartnerId = internDoc?.partnerId || null;
      }
      if (resolvedPartnerId) {
        await Notification.deleteMany({
          partnerId: resolvedPartnerId,
          link: { $regex: `openDoubt=${internshipId}` },
        }).catch(() => {});
      }
    }

    return res.status(200).json({ queries });
  } catch (error) {
    console.error("getInternshipQueries error:", error);
    return res.status(500).json({ error: "Failed to fetch queries.", details: error.message });
  }
};

/**
 * Partner unread query counts grouped by internship
 * GET /api/internship-queries/partner/:partnerId/counts
 */
exports.getPartnerQueryCounts = async (req, res) => {
  try {
    const { partnerId } = req.params;
    if (!partnerId) {
      return res.status(400).json({ error: "partnerId is required." });
    }

    const queries = await InternshipQuery.find({ partnerId })
      .sort({ lastMessageAt: -1 })
      .select(
        "internshipId unreadCountForPartner studentName studentEmail jobTitle companyName lastMessage lastMessageAt lastSenderRole"
      );

    const counts = {};
    let totalUnread = 0;
    const unreadQueries = [];

    queries.forEach((q) => {
      const intId = q.internshipId.toString();
      const unread = Number(q.unreadCountForPartner) || 0;
      counts[intId] = (counts[intId] || 0) + unread;
      totalUnread += unread;
      if (unread > 0) {
        unreadQueries.push(q);
      }
    });

    return res.status(200).json({ counts, totalUnread, queries: unreadQueries });
  } catch (error) {
    console.error("getPartnerQueryCounts error:", error);
    return res.status(500).json({ error: "Failed to fetch partner query counts.", details: error.message });
  }
};

/**
 * Partner unread summary with detailed query list for notifications dropdown
 * GET /api/internship-queries/partner/:partnerId/unread-summary
 */
exports.getPartnerUnreadSummary = async (req, res) => {
  try {
    const { partnerId } = req.params;
    if (!partnerId) {
      return res.status(400).json({ error: "partnerId is required." });
    }

    const unreadQueries = await InternshipQuery.find({
      partnerId,
      unreadCountForPartner: { $gt: 0 },
    })
      .sort({ lastMessageAt: -1 })
      .select(
        "internshipId studentId studentName studentEmail jobTitle companyName lastMessage lastMessageAt lastSenderRole unreadCountForPartner"
      );

    const totalUnread = unreadQueries.reduce((sum, q) => sum + (q.unreadCountForPartner || 0), 0);

    return res.status(200).json({
      totalUnread,
      queries: unreadQueries,
    });
  } catch (error) {
    console.error("getPartnerUnreadSummary error:", error);
    return res.status(500).json({ error: "Failed to fetch partner unread doubts.", details: error.message });
  }
};

/**
 * Admin unread query counts
 * GET /api/internship-queries/admin/counts
 */
exports.getAdminQueryCounts = async (req, res) => {
  try {
    const queries = await InternshipQuery.find({ unreadCountForAdmin: { $gt: 0 } }).select("internshipId unreadCountForAdmin");

    const counts = {};
    let totalUnread = 0;

    queries.forEach((q) => {
      const intId = q.internshipId.toString();
      const unread = q.unreadCountForAdmin || 0;
      counts[intId] = (counts[intId] || 0) + unread;
      totalUnread += unread;
    });

    return res.status(200).json({ counts, totalUnread });
  } catch (error) {
    console.error("getAdminQueryCounts error:", error);
    return res.status(500).json({ error: "Failed to fetch admin query counts.", details: error.message });
  }
};

/**
 * Admin unread summary with detailed query list for notifications dropdown
 * GET /api/internship-queries/admin/unread-summary
 */
exports.getAdminUnreadSummary = async (req, res) => {
  try {
    const unreadQueries = await InternshipQuery.find({
      unreadCountForAdmin: { $gt: 0 },
    })
      .sort({ lastMessageAt: -1 })
      .select("internshipId studentId studentName studentEmail jobTitle companyName lastMessage lastMessageAt lastSenderRole unreadCountForAdmin");

    const totalUnread = unreadQueries.reduce((sum, q) => sum + (q.unreadCountForAdmin || 0), 0);

    return res.status(200).json({
      totalUnread,
      queries: unreadQueries,
    });
  } catch (error) {
    console.error("getAdminUnreadSummary error:", error);
    return res.status(500).json({ error: "Failed to fetch admin unread doubts.", details: error.message });
  }
};

/**
 * School Admin query counts (unread & total threads grouped by internship)
 * GET /api/internship-queries/school-admin/:schoolAdminId/counts
 */
exports.getSchoolAdminQueryCounts = async (req, res) => {
  try {
    const { schoolAdminId } = req.params;
    const schoolStudentIds = await getSchoolStudentIdsForAdmin(schoolAdminId);
    if (schoolStudentIds === null) {
      return res.status(400).json({ error: "Valid schoolAdminId is required." });
    }
    if (schoolStudentIds.length === 0) {
      return res.status(200).json({ counts: {}, totalCounts: {}, totalUnread: 0, queries: [] });
    }

    const filter = { studentId: { $in: schoolStudentIds } };

    const queries = await InternshipQuery.find(filter)
      .sort({ lastMessageAt: -1 })
      .select(
        "internshipId schoolAdminId studentId unreadCountForSchoolAdmin status studentName studentEmail jobTitle companyName lastMessage lastMessageAt lastSenderRole"
      )
      .lean();

    const counts = {};
    const totalCounts = {};
    let totalUnread = 0;
    const unreadQueries = [];

    queries.forEach((q) => {
      const intId = q.internshipId.toString();
      const rawUnread = q.unreadCountForSchoolAdmin;
      const unread =
        rawUnread !== undefined && rawUnread !== null
          ? Number(rawUnread) || 0
          : q.status === "open" && q.lastSenderRole === "student"
          ? 1
          : 0;
      counts[intId] = (counts[intId] || 0) + unread;
      totalCounts[intId] = (totalCounts[intId] || 0) + 1;
      totalUnread += unread;
      if (unread > 0) {
        unreadQueries.push({ ...q, unreadCountForSchoolAdmin: unread });
      }
    });

    return res.status(200).json({ counts, totalCounts, totalUnread, queries: unreadQueries });
  } catch (error) {
    console.error("getSchoolAdminQueryCounts error:", error);
    return res.status(500).json({ error: "Failed to fetch school admin query counts.", details: error.message });
  }
};

/**
 * School Admin unread summary with detailed query list for notifications
 * GET /api/internship-queries/school-admin/:schoolAdminId/unread-summary
 */
exports.getSchoolAdminUnreadSummary = async (req, res) => {
  try {
    const { schoolAdminId } = req.params;
    const schoolStudentIds = await getSchoolStudentIdsForAdmin(schoolAdminId);
    if (schoolStudentIds === null) {
      return res.status(400).json({ error: "Valid schoolAdminId is required." });
    }
    if (schoolStudentIds.length === 0) {
      return res.status(200).json({ totalUnread: 0, queries: [] });
    }

    const unreadQueries = await InternshipQuery.find({
      $and: [
        { studentId: { $in: schoolStudentIds } },
        {
          $or: [
            { unreadCountForSchoolAdmin: { $gt: 0 } },
            {
              unreadCountForSchoolAdmin: { $exists: false },
              status: "open",
              lastSenderRole: "student",
            },
          ],
        },
      ],
    })
      .sort({ lastMessageAt: -1 })
      .select(
        "internshipId schoolAdminId studentId studentName studentEmail jobTitle companyName lastMessage lastMessageAt lastSenderRole unreadCountForSchoolAdmin status"
      );

    const normalized = unreadQueries.map((q) => {
      const obj = typeof q.toObject === "function" ? q.toObject() : { ...q };
      if (!obj.unreadCountForSchoolAdmin) obj.unreadCountForSchoolAdmin = 1;
      return obj;
    });
    const totalUnread = normalized.reduce((sum, q) => sum + (q.unreadCountForSchoolAdmin || 0), 0);

    return res.status(200).json({
      totalUnread,
      queries: normalized,
    });
  } catch (error) {
    console.error("getSchoolAdminUnreadSummary error:", error);
    return res.status(500).json({ error: "Failed to fetch school admin unread doubts.", details: error.message });
  }
};

/**
 * Update query status
 * PATCH /api/internship-queries/:queryId/status
 */
exports.updateQueryStatus = async (req, res) => {
  try {
    const { queryId } = req.params;
    const { status } = req.body;

    if (!["open", "replied", "closed"].includes(status)) {
      return res.status(400).json({ error: "Invalid status value." });
    }

    const query = await InternshipQuery.findByIdAndUpdate(
      queryId,
      { status },
      { new: true }
    );

    if (!query) {
      return res.status(404).json({ error: "Query not found." });
    }

    return res.status(200).json({ success: true, query });
  } catch (error) {
    console.error("updateQueryStatus error:", error);
    return res.status(500).json({ error: "Failed to update status.", details: error.message });
  }
};

/**
 * Mark unread student/partner doubts as read for Admin (single thread, internship, or all)
 * PATCH /api/internship-queries/admin/read
 */
exports.markAdminQueriesRead = async (req, res) => {
  try {
    const { internshipId, queryId } = req.body || {};
    const filter = { unreadCountForAdmin: { $gt: 0 } };
    if (queryId && mongoose.Types.ObjectId.isValid(queryId)) {
      filter._id = queryId;
    } else if (internshipId && mongoose.Types.ObjectId.isValid(internshipId)) {
      filter.internshipId = internshipId;
    }

    const result = await InternshipQuery.updateMany(filter, {
      $set: {
        unreadCountForAdmin: 0,
        "messages.$[].readByAdmin": true,
      },
    });

    const io = getIO();
    if (io) {
      io.to("admin_notifications").emit("adminDoubtNotification", {
        internshipId: internshipId || null,
        queryId: queryId || null,
        unreadCountForAdmin: 0,
      });
    }

    return res.status(200).json({
      success: true,
      modifiedCount: result.modifiedCount || result.nModified || 0,
    });
  } catch (error) {
    console.error("markAdminQueriesRead error:", error);
    return res.status(500).json({ error: "Failed to mark admin doubts as read.", details: error.message });
  }
};

/**
 * Mark unread doubts as read for Partner (single thread, internship, or all)
 * PATCH /api/internship-queries/partner/:partnerId/read
 */
exports.markPartnerQueriesRead = async (req, res) => {
  try {
    const { partnerId } = req.params;
    const { internshipId, queryId } = req.body || {};
    if (!partnerId || !mongoose.Types.ObjectId.isValid(partnerId)) {
      return res.status(400).json({ error: "Valid partnerId is required." });
    }

    const filter = { partnerId, unreadCountForPartner: { $gt: 0 } };
    if (queryId && mongoose.Types.ObjectId.isValid(queryId)) {
      filter._id = queryId;
    } else if (internshipId && mongoose.Types.ObjectId.isValid(internshipId)) {
      filter.internshipId = internshipId;
    }

    const result = await InternshipQuery.updateMany(filter, {
      $set: {
        unreadCountForPartner: 0,
        "messages.$[].readByPartner": true,
      },
    });

    const notifFilter = {
      partnerId,
      link: {
        $regex: internshipId && mongoose.Types.ObjectId.isValid(internshipId)
          ? `openDoubt=${internshipId}`
          : "openDoubt=",
      },
    };
    await Notification.deleteMany(notifFilter).catch(() => {});

    const io = getIO();
    if (io) {
      io.to(`partner_${partnerId}`).emit("internshipQueryMessage", {
        partnerId,
        internshipId: internshipId || null,
        queryId: queryId || null,
      });
    }

    return res.status(200).json({
      success: true,
      modifiedCount: result.modifiedCount || result.nModified || 0,
    });
  } catch (error) {
    console.error("markPartnerQueriesRead error:", error);
    return res.status(500).json({ error: "Failed to mark partner doubts as read.", details: error.message });
  }
};
