const Notification = require("../models/webapp-models/NotificationModel");
const Admin = require("../models/webapp-models/adminModel");
const sendNotificationUtil = require("../utils/Notification");
const mongoose = require("mongoose");
const notifyUser = require("../utils/notifyUser");

// Resolve query criteria for a student/partner/schoolAdmin ID or the shared "admin" inbox.
const buildTargetQuery = async (targetId) => {
  if (!targetId) return null;

  if (String(targetId).toLowerCase() === "admin") {
    const adminIds = await Admin.find().distinct("_id");
    if (!adminIds.length) return null;
    return {
      $or: [
        { studentId: { $in: adminIds } },
        { partnerId: { $in: adminIds } },
        { schoolAdminId: { $in: adminIds } },
        { userId: { $in: adminIds } },
      ],
    };
  }

  if (!mongoose.Types.ObjectId.isValid(targetId)) {
    return null;
  }

  return {
    $or: [
      { studentId: targetId },
      { partnerId: targetId },
      { schoolAdminId: targetId },
      { userId: targetId },
    ],
  };
};

// ── Create & save a new notification ────────────────────────────────────────
const createNotification = async (req, res) => {
  try {
    let { studentId, email, title, message, link, type, skipEmail } = req.body;

    if (!studentId || !title || !message) {
      return res.status(400).json({
        success: false,
        message: "studentId, title, and message are required",
      });
    }

    if (!type) {
      if (title.toLowerCase().includes("offer")) type = "offer";
      else if (title.toLowerCase().includes("recommendation")) type = "recommendation";
      else type = "general";
    }

    const notification = await sendNotificationUtil({
      studentId,
      title,
      message,
      link,
      type,
    });

    if (skipEmail) {
      return res.status(201).json({ success: true, notification });
    }

    if (email) {
      try {
        await notifyUser(email, title, message);
      } catch (err) {
        console.error(`Failed to send email to ${email}:`, err.message);
      }
    }

    res.status(201).json({ success: true, notification });
  } catch (error) {
    console.error("Error creating notification:", error);
    res.status(500).json({
      success: false,
      message: "Failed to create notification",
    });
  }
};

// ── Fetch all notifications for a user (student, partner, school admin) ──────
const getNotificationsByStudent = async (req, res) => {
  try {
    const { studentId } = req.params;

    const query = await buildTargetQuery(studentId);
    if (!query) {
      return res.status(200).json({
        success: true,
        notifications: [],
      });
    }

    // Remove previously-read doubt message alerts so viewed messages do not clutter the inbox.
    await Notification.deleteMany({
      $and: [
        query,
        { link: { $regex: "openDoubt=" } },
        { $or: [{ isRead: true }, { read: true }] },
      ],
    }).catch(() => {});

    const notifications = await Notification.find(query).sort({
      createdAt: -1,
    });

    res.status(200).json({
      success: true,
      notifications,
    });
  } catch (error) {
    console.error("Error fetching notifications:", error);
    res.status(500).json({
      success: false,
      message: "Failed to fetch notifications",
    });
  }
};

// ── Mark one notification as read ────────────────────────────────────────────
const markNotificationAsRead = async (req, res) => {
  try {
    const { notificationId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(notificationId)) {
      return res.status(400).json({ success: false, message: "Invalid notification ID" });
    }

    const existing = await Notification.findById(notificationId).lean();
    if (!existing) {
      return res.status(404).json({ success: false, message: "Notification not found" });
    }

    if (existing.link && existing.link.includes("openDoubt=")) {
      await Notification.findByIdAndDelete(notificationId);
      return res.status(200).json({ success: true, deleted: true, notification: existing });
    }

    const notification = await Notification.findByIdAndUpdate(
      notificationId,
      { isRead: true, read: true },
      { new: true }
    );

    res.status(200).json({ success: true, notification });
  } catch (error) {
    console.error("Error marking notification as read:", error);
    res.status(500).json({ success: false, message: "Failed to mark notification as read" });
  }
};

// ── Mark one notification as unread ─────────────────────────────────────────
const markNotificationAsUnread = async (req, res) => {
  try {
    const { notificationId } = req.params;

    if (!mongoose.Types.ObjectId.isValid(notificationId)) {
      return res.status(400).json({ success: false, message: "Invalid notification ID" });
    }

    const notification = await Notification.findByIdAndUpdate(
      notificationId,
      { isRead: false, read: false },
      { new: true }
    );

    if (!notification) {
      return res.status(404).json({ success: false, message: "Notification not found" });
    }

    res.status(200).json({ success: true, notification });
  } catch (error) {
    console.error("Error marking notification as unread:", error);
    res.status(500).json({ success: false, message: "Failed to mark notification as unread" });
  }
};

// ── Mark ALL notifications as read ──────────────────────────────────────────
const markAllNotificationsRead = async (req, res) => {
  try {
    const { studentId, partnerId, schoolAdminId, userId } = req.body;
    const targetId = partnerId || studentId || schoolAdminId || userId;
    const isAdminTarget = String(targetId || "").toLowerCase() === "admin";

    if (!targetId || (!isAdminTarget && !mongoose.Types.ObjectId.isValid(targetId))) {
      return res.status(400).json({ success: false, message: "Valid user ID is required" });
    }

    const targetQuery = await buildTargetQuery(targetId);
    if (!targetQuery) {
      return res.status(200).json({
        success: true,
        modifiedCount: 0,
      });
    }

    await Notification.deleteMany({
      $and: [
        targetQuery,
        { link: { $regex: "openDoubt=" } },
      ],
    }).catch(() => {});

    const result = await Notification.updateMany(
      {
        $and: [
          targetQuery,
          {
            $or: [
              { isRead: false },
              { isRead: { $exists: false } },
              { isRead: null },
              { read: false },
            ],
          },
        ],
      },
      { $set: { isRead: true, read: true } }
    );

    res.status(200).json({
      success: true,
      modifiedCount: result.modifiedCount,
    });
  } catch (error) {
    console.error("Error marking all notifications as read:", error);
    res.status(500).json({ success: false, message: "Failed to mark all notifications as read" });
  }
};

// ── Delete a notification by ID ──────────────────────────────────────────────
const deleteNotification = async (req, res) => {
  const { notificationId } = req.params;

  if (!mongoose.Types.ObjectId.isValid(notificationId)) {
    return res.status(400).json({
      success: false,
      message: "Invalid notification ID",
    });
  }

  try {
    const deletedNotification = await Notification.findByIdAndDelete(notificationId);

    if (!deletedNotification) {
      return res.status(404).json({
        success: false,
        message: "Notification not found",
      });
    }

    res.status(200).json({
      success: true,
      message: "Notification deleted successfully",
    });
  } catch (error) {
    console.error("Error deleting notification:", error);
    res.status(500).json({
      success: false,
      message: "Failed to delete notification",
    });
  }
};

// ── Clear all read notifications for a user ─────────────────────────────────
const clearReadNotifications = async (req, res) => {
  try {
    const { userId, studentId, partnerId, schoolAdminId } = req.body;
    const targetId = userId || studentId || partnerId || schoolAdminId;
    const isAdminTarget = String(targetId || "").toLowerCase() === "admin";

    if (!targetId || (!isAdminTarget && !mongoose.Types.ObjectId.isValid(targetId))) {
      return res.status(400).json({ success: false, message: "Valid user ID is required" });
    }

    const targetQuery = await buildTargetQuery(targetId);
    if (!targetQuery) {
      return res.status(200).json({
        success: true,
        deletedCount: 0,
        message: "Read notifications cleared successfully",
      });
    }

    const result = await Notification.deleteMany({
      $and: [
        targetQuery,
        { $or: [{ isRead: true }, { read: true }] },
      ],
    });

    res.status(200).json({
      success: true,
      deletedCount: result.deletedCount,
      message: "Read notifications cleared successfully",
    });
  } catch (error) {
    console.error("Error clearing read notifications:", error);
    res.status(500).json({ success: false, message: "Failed to clear read notifications" });
  }
};

module.exports = {
  createNotification,
  getNotificationsByStudent,
  markNotificationAsRead,
  markNotificationAsUnread,
  markAllNotificationsRead,
  clearReadNotifications,
  deleteNotification,
};