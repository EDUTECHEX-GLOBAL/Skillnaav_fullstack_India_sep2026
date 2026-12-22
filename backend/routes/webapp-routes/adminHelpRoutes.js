const express = require("express");
const mongoose = require("mongoose");
const multer = require("multer");
const crypto = require("crypto");

const router = express.Router();
const {
  AdminHelpTicket,
  AdminHelpMessage,
} = require("../../models/webapp-models/AdminHelpTicketModel");
const Admin = require("../../models/webapp-models/adminModel");
const {
  authenticate,
  authorizeAdmin,
  authorizeAdminRoles,
} = require("../../middlewares/authMiddleware");
const { getIO } = require("../../utils/socket");

const STAFF_ROLES = ["Operations Admin", "Support Admin", "Finance Admin"];
const VALID_CATEGORIES = [
  "General",
  "Account & Access",
  "Operations",
  "Support Escalation",
  "Finance & Payments",
  "Technical Issue",
];
const VALID_PRIORITIES = ["Low", "Normal", "High", "Urgent"];
const VALID_STATUSES = ["Open", "In Progress", "Resolved"];

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 3 },
});

const handleUpload = (req, res, next) => {
  upload.array("attachments", 3)(req, res, (err) => {
    if (err) {
      return res.status(400).json({
        success: false,
        message: err.message || "File upload error (max 3 files, 10MB each).",
      });
    }
    if (!req.files) req.files = [];
    next();
  });
};

const isSuperAdminUser = (req) =>
  req.user?.isAdmin === true || req.user?.adminRole === "Super Admin";

const resolveRoleLabel = (req) =>
  isSuperAdminUser(req)
    ? "Super Admin"
    : req.user?.adminRole || "Support Admin";

const formatAttachmentMeta = (attachments = []) =>
  attachments.map((att) => ({
    _id: att._id,
    fileName: att.fileName,
    mimeType: att.mimeType,
    size: att.size,
  }));

const normalizeBrandName = (name = "") =>
  String(name || "").replace(/skill\s*naav/gi, "EDUTECHEX");

const serializeMessage = (msg) => ({
  _id: msg._id,
  ticketId: msg.ticketId,
  senderId: msg.senderId,
  senderName: normalizeBrandName(msg.senderName),
  senderEmail: msg.senderEmail,
  senderRole: msg.senderRole,
  senderType: msg.senderType,
  message: msg.message,
  replyTo:
    msg.replyTo && msg.replyTo.messageId
      ? {
          messageId: msg.replyTo.messageId,
          senderName: normalizeBrandName(msg.replyTo.senderName || ""),
          text: msg.replyTo.text || "",
        }
      : null,
  attachments: formatAttachmentMeta(msg.attachments || []),
  readBySuperAdmin: Boolean(msg.readBySuperAdmin),
  readByStaff: Boolean(msg.readByStaff),
  createdAt: msg.createdAt,
  updatedAt: msg.updatedAt,
});

const emitHelpSocketUpdate = (payload = {}) => {
  try {
    const io = getIO();
    if (io) {
      io.to("admin_room").emit("admin_help_updated", payload);
      if (payload.message) {
        io.to("admin_room").emit("admin_help_message", payload);
      }
    }
  } catch (err) {
    console.error("Socket emit failed in adminHelpRoutes:", err.message);
  }
};

const buildAttachmentsFromFiles = (files = []) =>
  files.map((file) => ({
    fileName: file.originalname || "attachment",
    mimeType: file.mimetype || "application/octet-stream",
    size: file.size || file.buffer?.length || 0,
    data: file.buffer,
  }));

router.use(
  authenticate,
  authorizeAdmin,
  authorizeAdminRoles("Operations Admin", "Support Admin", "Finance Admin")
);

// GET /api/admin/help/unread-count
router.get("/unread-count", async (req, res) => {
  try {
    const isSuper = isSuperAdminUser(req);
    const match = isSuper ? {} : { requesterId: req.user._id };
    const field = isSuper ? "unreadForSuperAdmin" : "unreadForStaff";

    const agg = await AdminHelpTicket.aggregate([
      { $match: match },
      { $group: { _id: null, total: { $sum: `$${field}` } } },
    ]);

    res.json({
      success: true,
      unreadCount: agg[0]?.total || 0,
    });
  } catch (error) {
    console.error("GET /api/admin/help/unread-count error:", error);
    res.status(500).json({ success: false, message: "Failed to fetch unread count." });
  }
});

// GET /api/admin/help/tickets
router.get("/tickets", async (req, res) => {
  try {
    const isSuper = isSuperAdminUser(req);
    const { status, role, search } = req.query;

    const baseFilter = isSuper ? {} : { requesterId: req.user._id };
    const queryFilter = { ...baseFilter };

    if (status && status !== "All" && VALID_STATUSES.includes(status)) {
      queryFilter.status = status;
    }

    if (isSuper && role && role !== "All" && STAFF_ROLES.includes(role)) {
      queryFilter.requesterRole = role;
    }

    if (search && String(search).trim()) {
      const escaped = String(search)
        .trim()
        .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const regex = new RegExp(escaped, "i");
      queryFilter.$or = [
        { ticketNumber: regex },
        { subject: regex },
        { lastMessage: regex },
        { requesterName: regex },
        { requesterEmail: regex },
        { requesterRole: regex },
      ];
    }

    const [tickets, allForCounts] = await Promise.all([
      AdminHelpTicket.find(queryFilter).sort({ lastMessageAt: -1 }).lean(),
      AdminHelpTicket.find(baseFilter)
        .select("status priority lastSenderType unreadForSuperAdmin unreadForStaff")
        .lean(),
    ]);

    const counts = {
      all: allForCounts.length,
      open: 0,
      inProgress: 0,
      resolved: 0,
      unread: 0,
      needsReply: 0,
      urgent: 0,
    };

    allForCounts.forEach((t) => {
      if (t.status === "Open") counts.open += 1;
      else if (t.status === "In Progress") counts.inProgress += 1;
      else if (t.status === "Resolved") counts.resolved += 1;
      const ticketUnread = isSuper
        ? t.unreadForSuperAdmin || 0
        : t.unreadForStaff || 0;
      counts.unread += ticketUnread;
      if (t.status !== "Resolved") {
        if (isSuper ? t.lastSenderType === "staff" : t.lastSenderType === "super_admin") {
          counts.needsReply += 1;
        }
        if (t.priority === "Urgent") {
          counts.urgent += 1;
        }
      }
    });

    res.json({
      success: true,
      tickets,
      counts,
      viewerIsSuperAdmin: isSuper,
    });
  } catch (error) {
    console.error("GET /api/admin/help/tickets error:", error);
    res.status(500).json({ success: false, message: "Failed to load help messages." });
  }
});

// POST /api/admin/help/tickets
router.post("/tickets", handleUpload, async (req, res) => {
  try {
    if (isSuperAdminUser(req)) {
      return res.status(403).json({
        success: false,
        message: "Staff administrators create help requests to message the Super Admin.",
      });
    }

    const role = resolveRoleLabel(req);
    if (!STAFF_ROLES.includes(role)) {
      return res.status(403).json({
        success: false,
        message: "Only Operations, Support, or Finance admins can open help requests.",
      });
    }

    const subject = typeof req.body.subject === "string" ? req.body.subject.trim() : "";
    const message = typeof req.body.message === "string" ? req.body.message.trim() : "";
    const category = VALID_CATEGORIES.includes(req.body.category)
      ? req.body.category
      : "General";
    const priority = VALID_PRIORITIES.includes(req.body.priority)
      ? req.body.priority
      : "Normal";
    const files = req.files || [];

    if (subject.length < 3 || subject.length > 150) {
      return res.status(400).json({
        success: false,
        message: "Subject must be between 3 and 150 characters.",
      });
    }

    if (!message && files.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please enter a message or attach a file.",
      });
    }

    const randomCode = crypto.randomBytes(2).toString("hex").toUpperCase();
    const ticketNumber = `HELP-${Date.now().toString().slice(-4)}${randomCode}`;
    const previewText =
      message || `Sent ${files.length} attachment${files.length > 1 ? "s" : ""}`;

    const ticket = await AdminHelpTicket.create({
      ticketNumber,
      subject,
      category,
      priority,
      status: "Open",
      requesterId: req.user._id,
      requesterName: req.user.name || role,
      requesterEmail: req.user.email,
      requesterRole: role,
      lastMessage: previewText.slice(0, 200),
      lastMessageAt: new Date(),
      lastSenderType: "staff",
      unreadForSuperAdmin: 1,
      unreadForStaff: 0,
    });

    const initialMessage = await AdminHelpMessage.create({
      ticketId: ticket._id,
      senderId: req.user._id,
      senderName: req.user.name || role,
      senderEmail: req.user.email,
      senderRole: role,
      senderType: "staff",
      message,
      attachments: buildAttachmentsFromFiles(files),
      readBySuperAdmin: false,
      readByStaff: true,
    });

    emitHelpSocketUpdate({
      type: "new_ticket",
      ticketId: String(ticket._id),
      requesterRole: role,
    });

    res.status(201).json({
      success: true,
      ticket,
      message: serializeMessage(initialMessage),
    });
  } catch (error) {
    console.error("POST /api/admin/help/tickets error:", error);
    res.status(500).json({ success: false, message: "Failed to send help request." });
  }
});

// GET /api/admin/help/tickets/:ticketId/messages
router.get("/tickets/:ticketId/messages", async (req, res) => {
  try {
    const { ticketId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(ticketId)) {
      return res.status(400).json({ success: false, message: "Invalid ticket ID." });
    }

    const ticket = await AdminHelpTicket.findById(ticketId);
    if (!ticket) {
      return res.status(404).json({ success: false, message: "Help conversation not found." });
    }

    const isSuper = isSuperAdminUser(req);
    const isOwner = String(ticket.requesterId) === String(req.user._id);
    if (!isSuper && !isOwner) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to view this help thread.",
      });
    }

    // Mark unread messages as read for the active viewer
    if (isSuper && ticket.unreadForSuperAdmin > 0) {
      ticket.unreadForSuperAdmin = 0;
      await ticket.save();
      await AdminHelpMessage.updateMany(
        { ticketId: ticket._id, readBySuperAdmin: false },
        { $set: { readBySuperAdmin: true } }
      );
      emitHelpSocketUpdate({ type: "read", ticketId: String(ticket._id) });
    } else if (!isSuper && isOwner && ticket.unreadForStaff > 0) {
      ticket.unreadForStaff = 0;
      await ticket.save();
      await AdminHelpMessage.updateMany(
        { ticketId: ticket._id, readByStaff: false },
        { $set: { readByStaff: true } }
      );
      emitHelpSocketUpdate({ type: "read", ticketId: String(ticket._id) });
    }

    const messages = await AdminHelpMessage.find({
      ticketId: ticket._id,
      deletedFor: { $ne: req.user._id },
    })
      .select("-attachments.data")
      .sort({ createdAt: 1 })
      .lean();

    res.json({
      success: true,
      ticket,
      messages: messages.map(serializeMessage),
    });
  } catch (error) {
    console.error("GET /api/admin/help/tickets/:ticketId/messages error:", error);
    res.status(500).json({ success: false, message: "Failed to load conversation messages." });
  }
});

// POST /api/admin/help/tickets/:ticketId/messages
router.post("/tickets/:ticketId/messages", handleUpload, async (req, res) => {
  try {
    const { ticketId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(ticketId)) {
      return res.status(400).json({ success: false, message: "Invalid ticket ID." });
    }

    const ticket = await AdminHelpTicket.findById(ticketId);
    if (!ticket) {
      return res.status(404).json({ success: false, message: "Help conversation not found." });
    }

    const isSuper = isSuperAdminUser(req);
    const isOwner = String(ticket.requesterId) === String(req.user._id);
    if (!isSuper && !isOwner) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to reply to this thread.",
      });
    }

    const messageText =
      typeof req.body.message === "string" ? req.body.message.trim() : "";
    const files = req.files || [];

    if (!messageText && files.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please write a message or attach a file.",
      });
    }

    const senderRole = resolveRoleLabel(req);
    const senderType = isSuper ? "super_admin" : "staff";

    let parsedReplyTo = null;
    if (req.body.replyTo) {
      try {
        const raw =
          typeof req.body.replyTo === "string"
            ? JSON.parse(req.body.replyTo)
            : req.body.replyTo;
        if (raw?.messageId && mongoose.Types.ObjectId.isValid(raw.messageId)) {
          parsedReplyTo = {
            messageId: raw.messageId,
            senderName: String(raw.senderName || "").slice(0, 80),
            text: String(raw.text || "").slice(0, 160),
          };
        }
      } catch (_) {}
    }

    const createdMsg = await AdminHelpMessage.create({
      ticketId: ticket._id,
      senderId: req.user._id,
      senderName: req.user.name || senderRole,
      senderEmail: req.user.email,
      senderRole,
      senderType,
      message: messageText,
      replyTo: parsedReplyTo,
      attachments: buildAttachmentsFromFiles(files),
      readBySuperAdmin: isSuper,
      readByStaff: !isSuper,
    });

    const previewText =
      messageText || `Sent ${files.length} attachment${files.length > 1 ? "s" : ""}`;
    ticket.lastMessage = previewText.slice(0, 200);
    ticket.lastMessageAt = createdMsg.createdAt || new Date();
    ticket.lastSenderType = senderType;

    if (isSuper) {
      ticket.unreadForStaff = (ticket.unreadForStaff || 0) + 1;
      ticket.unreadForSuperAdmin = 0;
      if (ticket.status === "Open") {
        ticket.status = "In Progress";
      }
    } else {
      ticket.unreadForSuperAdmin = (ticket.unreadForSuperAdmin || 0) + 1;
      ticket.unreadForStaff = 0;
      if (ticket.status === "Resolved") {
        ticket.status = "Open";
        ticket.resolvedAt = null;
        ticket.resolvedBy = null;
      }
    }

    await ticket.save();

    const serialized = serializeMessage(createdMsg);
    emitHelpSocketUpdate({
      type: "new_message",
      ticketId: String(ticket._id),
      message: serialized,
    });

    res.status(201).json({
      success: true,
      ticket,
      message: serialized,
    });
  } catch (error) {
    console.error("POST /api/admin/help/tickets/:ticketId/messages error:", error);
    res.status(500).json({ success: false, message: "Failed to send message." });
  }
});

// PATCH /api/admin/help/tickets/:ticketId/status
router.patch("/tickets/:ticketId/status", async (req, res) => {
  try {
    const { ticketId } = req.params;
    const { status } = req.body;

    if (!mongoose.Types.ObjectId.isValid(ticketId)) {
      return res.status(400).json({ success: false, message: "Invalid ticket ID." });
    }
    if (!VALID_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Status must be Open, In Progress, or Resolved.",
      });
    }

    const ticket = await AdminHelpTicket.findById(ticketId);
    if (!ticket) {
      return res.status(404).json({ success: false, message: "Help conversation not found." });
    }

    const isSuper = isSuperAdminUser(req);
    const isOwner = String(ticket.requesterId) === String(req.user._id);
    if (!isSuper && !isOwner) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to update this conversation.",
      });
    }

    ticket.status = status;
    if (status === "Resolved") {
      ticket.resolvedAt = new Date();
      ticket.resolvedBy = req.user.name || resolveRoleLabel(req);
    } else {
      ticket.resolvedAt = null;
      ticket.resolvedBy = null;
    }

    await ticket.save();
    emitHelpSocketUpdate({
      type: "status_updated",
      ticketId: String(ticket._id),
      status,
    });

    res.json({ success: true, ticket });
  } catch (error) {
    console.error("PATCH /api/admin/help/tickets/:ticketId/status error:", error);
    res.status(500).json({ success: false, message: "Failed to update ticket status." });
  }
});

const serveHelpAttachment = async (req, res, disposition) => {
  try {
    const { attachmentId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(attachmentId)) {
      return res.status(400).json({ success: false, message: "Invalid attachment ID." });
    }

    const msg = await AdminHelpMessage.findOne({ "attachments._id": attachmentId });
    if (!msg) {
      return res.status(404).json({ success: false, message: "Attachment not found." });
    }

    const ticket = await AdminHelpTicket.findById(msg.ticketId).select("requesterId").lean();
    if (!ticket) {
      return res.status(404).json({ success: false, message: "Ticket not found." });
    }

    const isSuper = isSuperAdminUser(req);
    const isOwner = String(ticket.requesterId) === String(req.user._id);
    if (!isSuper && !isOwner) {
      return res.status(403).json({ success: false, message: "Access denied." });
    }

    const att = msg.attachments.id(attachmentId);
    if (!att || !att.data) {
      return res.status(404).json({ success: false, message: "Attachment data unavailable." });
    }

    const safeFileName = encodeURIComponent(att.fileName || "attachment");
    res.setHeader("Content-Type", att.mimeType || "application/octet-stream");
    res.setHeader("Content-Disposition", `${disposition}; filename="${safeFileName}"`);
    res.send(att.data);
  } catch (error) {
    console.error("serveHelpAttachment error:", error);
    res.status(500).json({ success: false, message: "Failed to read attachment." });
  }
};

router.get("/file/:attachmentId/preview", (req, res) => serveHelpAttachment(req, res, "inline"));
router.get("/file/:attachmentId", (req, res) => serveHelpAttachment(req, res, "attachment"));

// DELETE /api/admin/help/tickets/:ticketId/messages/:messageId
router.delete("/tickets/:ticketId/messages/:messageId", async (req, res) => {
  try {
    const { ticketId, messageId } = req.params;
    if (
      !mongoose.Types.ObjectId.isValid(ticketId) ||
      !mongoose.Types.ObjectId.isValid(messageId)
    ) {
      return res.status(400).json({ success: false, message: "Invalid ID." });
    }

    const ticket = await AdminHelpTicket.findById(ticketId);
    if (!ticket) {
      return res.status(404).json({ success: false, message: "Ticket not found." });
    }

    const msg = await AdminHelpMessage.findOne({ _id: messageId, ticketId });
    if (!msg) {
      return res.status(404).json({ success: false, message: "Message not found." });
    }

    const isSuper = isSuperAdminUser(req);
    const isSender =
      String(msg.senderId) === String(req.user._id) ||
      (isSuper && msg.senderType === "super_admin");
    if (!isSuper && !isSender) {
      return res.status(403).json({
        success: false,
        message: "You can only delete your own messages.",
      });
    }

    // If Super Admin deletes a message sent by another admin, hide it ONLY for the Super Admin
    // so the staff admin's sent message history is never wiped out.
    if (!isSender) {
      await AdminHelpMessage.updateOne(
        { _id: msg._id },
        { $addToSet: { deletedFor: req.user._id } }
      );
      return res.json({ success: true, scope: "self", ticket });
    }

    await AdminHelpMessage.deleteOne({ _id: msg._id });

    const latest = await AdminHelpMessage.findOne({ ticketId })
      .sort({ createdAt: -1 })
      .select("message attachments createdAt senderType")
      .lean();
    if (latest) {
      ticket.lastMessage = (
        latest.message ||
        `Sent ${latest.attachments?.length || 1} attachment`
      ).slice(0, 200);
      ticket.lastMessageAt = latest.createdAt;
      ticket.lastSenderType = latest.senderType;
    } else {
      ticket.lastMessage = "";
      ticket.lastMessageAt = null;
    }
    await ticket.save();

    emitHelpSocketUpdate({
      type: "message_deleted",
      ticketId: String(ticketId),
      messageId: String(messageId),
    });

    res.json({ success: true, ticket });
  } catch (error) {
    console.error("DELETE /api/admin/help message error:", error);
    res.status(500).json({ success: false, message: "Failed to delete message." });
  }
});

// ─── Normal Direct Chat Endpoints ─────────────────────────────────────────────

// GET /api/admin/help/chat/conversations
router.get("/chat/conversations", async (req, res) => {
  try {
    const isSuper = isSuperAdminUser(req);
    const { search, role } = req.query;

    if (!isSuper) {
      const superAdmin = await Admin.findOne({
        $or: [{ isAdmin: true }, { role: "Super Admin" }],
      })
        .select("name email role pic")
        .sort({ createdAt: 1 })
        .lean();

      const tickets = await AdminHelpTicket.find({ requesterId: req.user._id })
        .sort({ lastMessageAt: -1 })
        .lean();

      const unreadCount = tickets.reduce((s, t) => s + (t.unreadForStaff || 0), 0);
      const latest = tickets[0] || null;

      return res.json({
        success: true,
        viewerIsSuperAdmin: false,
        superAdmin: superAdmin
          ? {
              ...superAdmin,
              name: normalizeBrandName(superAdmin.name || "EDUTECHEX"),
            }
          : {
              name: "EDUTECHEX",
              email: "",
              role: "Super Admin",
            },
        unreadCount,
        latestThread: latest,
      });
    }

    const staffFilter = {
      isAdmin: false,
      role: { $in: STAFF_ROLES },
    };
    if (role && role !== "All" && STAFF_ROLES.includes(role)) {
      staffFilter.role = role;
    }

    const [staffList, allTickets] = await Promise.all([
      Admin.find(staffFilter)
        .select("name email role status pic createdAt")
        .sort({ name: 1 })
        .lean(),
      AdminHelpTicket.find().sort({ lastMessageAt: -1 }).lean(),
    ]);

    const ticketMap = new Map();
    for (const t of allTickets) {
      const key = String(t.requesterId);
      const existing = ticketMap.get(key);
      if (!existing) {
        ticketMap.set(key, {
          latestThread: t,
          unreadCount: t.unreadForSuperAdmin || 0,
        });
      } else {
        existing.unreadCount += t.unreadForSuperAdmin || 0;
      }
    }

    let conversations = staffList.map((staff) => {
      const entry = ticketMap.get(String(staff._id));
      const rawLastMessage = entry?.latestThread?.lastMessage || "";
      const hasActiveLastMessage = Boolean(
        rawLastMessage && rawLastMessage !== "Message deleted"
      );
      return {
        staffAdminId: String(staff._id),
        name: staff.name || staff.role,
        email: staff.email,
        role: staff.role,
        status: staff.status || "Active",
        pic: staff.pic || "",
        ticketId: entry?.latestThread?._id ? String(entry.latestThread._id) : null,
        lastMessage: hasActiveLastMessage ? rawLastMessage : "",
        lastMessageAt: hasActiveLastMessage
          ? entry?.latestThread?.lastMessageAt || null
          : null,
        lastSenderType: entry?.latestThread?.lastSenderType || null,
        unreadCount: entry?.unreadCount || 0,
      };
    });

    if (search && String(search).trim()) {
      const q = String(search).trim().toLowerCase();
      conversations = conversations.filter(
        (c) =>
          (c.name || "").toLowerCase().includes(q) ||
          (c.email || "").toLowerCase().includes(q) ||
          (c.role || "").toLowerCase().includes(q) ||
          (c.lastMessage || "").toLowerCase().includes(q)
      );
    }

    conversations.sort((a, b) => {
      if ((b.unreadCount || 0) !== (a.unreadCount || 0)) {
        return (b.unreadCount || 0) - (a.unreadCount || 0);
      }
      const timeA = a.lastMessageAt ? new Date(a.lastMessageAt).getTime() : 0;
      const timeB = b.lastMessageAt ? new Date(b.lastMessageAt).getTime() : 0;
      if (timeB !== timeA) return timeB - timeA;
      return a.name.localeCompare(b.name);
    });

    res.json({
      success: true,
      viewerIsSuperAdmin: true,
      conversations,
    });
  } catch (error) {
    console.error("GET /api/admin/help/chat/conversations error:", error);
    res.status(500).json({ success: false, message: "Failed to load chats." });
  }
});

// GET /api/admin/help/chat/messages/:staffAdminId
router.get("/chat/messages/:staffAdminId", async (req, res) => {
  try {
    const isSuper = isSuperAdminUser(req);
    const requestedId =
      req.params.staffAdminId === "me" ? String(req.user._id) : req.params.staffAdminId;

    if (!mongoose.Types.ObjectId.isValid(requestedId)) {
      return res.status(400).json({ success: false, message: "Invalid admin ID." });
    }

    if (!isSuper && String(requestedId) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: "Access denied." });
    }

    const tickets = await AdminHelpTicket.find({ requesterId: requestedId })
      .sort({ lastMessageAt: -1 })
      .lean();

    if (tickets.length === 0) {
      return res.json({
        success: true,
        ticketId: null,
        messages: [],
      });
    }

    const ticketIds = tickets.map((t) => t._id);

    if (isSuper) {
      const hasUnread = tickets.some((t) => (t.unreadForSuperAdmin || 0) > 0);
      if (hasUnread) {
        await AdminHelpTicket.updateMany(
          { _id: { $in: ticketIds } },
          { $set: { unreadForSuperAdmin: 0 } }
        );
        await AdminHelpMessage.updateMany(
          { ticketId: { $in: ticketIds }, readBySuperAdmin: false },
          { $set: { readBySuperAdmin: true } }
        );
        emitHelpSocketUpdate({ type: "read", staffAdminId: requestedId });
      }
    } else {
      const hasUnread = tickets.some((t) => (t.unreadForStaff || 0) > 0);
      if (hasUnread) {
        await AdminHelpTicket.updateMany(
          { _id: { $in: ticketIds } },
          { $set: { unreadForStaff: 0 } }
        );
        await AdminHelpMessage.updateMany(
          { ticketId: { $in: ticketIds }, readByStaff: false },
          { $set: { readByStaff: true } }
        );
        emitHelpSocketUpdate({ type: "read", staffAdminId: requestedId });
      }
    }

    const messages = await AdminHelpMessage.find({
      ticketId: { $in: ticketIds },
      deletedFor: { $ne: req.user._id },
    })
      .select("-attachments.data")
      .sort({ createdAt: 1 })
      .lean();

    res.json({
      success: true,
      ticketId: String(tickets[0]._id),
      messages: messages.map(serializeMessage),
    });
  } catch (error) {
    console.error("GET /api/admin/help/chat/messages error:", error);
    res.status(500).json({ success: false, message: "Failed to load messages." });
  }
});

// POST /api/admin/help/chat/send
router.post("/chat/send", handleUpload, async (req, res) => {
  try {
    const isSuper = isSuperAdminUser(req);
    const messageText =
      typeof req.body.message === "string" ? req.body.message.trim() : "";
    const files = req.files || [];

    if (!messageText && files.length === 0) {
      return res.status(400).json({
        success: false,
        message: "Please write a message or attach a file.",
      });
    }

    let targetStaff = null;
    if (isSuper) {
      const staffId = req.body.staffAdminId;
      if (!staffId || !mongoose.Types.ObjectId.isValid(staffId)) {
        return res.status(400).json({
          success: false,
          message: "Select a staff administrator to message.",
        });
      }
      targetStaff = await Admin.findOne({ _id: staffId, isAdmin: false })
        .select("name email role")
        .lean();
      if (!targetStaff) {
        return res.status(404).json({
          success: false,
          message: "Staff administrator not found.",
        });
      }
    } else {
      const role = resolveRoleLabel(req);
      if (!STAFF_ROLES.includes(role)) {
        return res.status(403).json({
          success: false,
          message: "Only Operations, Support, or Finance admins can use Help chat.",
        });
      }
      targetStaff = {
        _id: req.user._id,
        name: req.user.name || role,
        email: req.user.email,
        role,
      };
    }

    let thread = await AdminHelpTicket.findOne({ requesterId: targetStaff._id }).sort({
      lastMessageAt: -1,
    });

    const previewText =
      messageText || `Sent ${files.length} attachment${files.length > 1 ? "s" : ""}`;

    if (!thread) {
      const randomCode = crypto.randomBytes(2).toString("hex").toUpperCase();
      thread = await AdminHelpTicket.create({
        ticketNumber: `HELP-${Date.now().toString().slice(-4)}${randomCode}`,
        subject: "Direct Help Chat",
        category: "General",
        priority: "Normal",
        status: "Open",
        requesterId: targetStaff._id,
        requesterName: targetStaff.name || targetStaff.role,
        requesterEmail: targetStaff.email,
        requesterRole: targetStaff.role,
        lastMessage: previewText.slice(0, 200),
        lastMessageAt: new Date(),
        lastSenderType: isSuper ? "super_admin" : "staff",
        unreadForSuperAdmin: isSuper ? 0 : 1,
        unreadForStaff: isSuper ? 1 : 0,
      });
    }

    let parsedReplyTo = null;
    if (req.body.replyTo) {
      try {
        const raw =
          typeof req.body.replyTo === "string"
            ? JSON.parse(req.body.replyTo)
            : req.body.replyTo;
        if (raw?.messageId && mongoose.Types.ObjectId.isValid(raw.messageId)) {
          parsedReplyTo = {
            messageId: raw.messageId,
            senderName: String(raw.senderName || "").slice(0, 80),
            text: String(raw.text || "").slice(0, 160),
          };
        }
      } catch (_) {}
    }

    const senderRole = resolveRoleLabel(req);
    const senderType = isSuper ? "super_admin" : "staff";

    const createdMsg = await AdminHelpMessage.create({
      ticketId: thread._id,
      senderId: req.user._id,
      senderName: req.user.name || senderRole,
      senderEmail: req.user.email,
      senderRole,
      senderType,
      message: messageText,
      replyTo: parsedReplyTo,
      attachments: buildAttachmentsFromFiles(files),
      readBySuperAdmin: isSuper,
      readByStaff: !isSuper,
    });

    thread.lastMessage = previewText.slice(0, 200);
    thread.lastMessageAt = createdMsg.createdAt || new Date();
    thread.lastSenderType = senderType;
    if (isSuper) {
      thread.unreadForStaff = (thread.unreadForStaff || 0) + 1;
      thread.unreadForSuperAdmin = 0;
    } else {
      thread.unreadForSuperAdmin = (thread.unreadForSuperAdmin || 0) + 1;
      thread.unreadForStaff = 0;
    }
    await thread.save();

    const serialized = serializeMessage(createdMsg);
    emitHelpSocketUpdate({
      type: "new_message",
      ticketId: String(thread._id),
      staffAdminId: String(targetStaff._id),
      message: serialized,
    });

    res.status(201).json({
      success: true,
      ticketId: String(thread._id),
      message: serialized,
    });
  } catch (error) {
    console.error("POST /api/admin/help/chat/send error:", error);
    res.status(500).json({ success: false, message: "Failed to send message." });
  }
});

// GET /api/admin/help/chat/unread-summary
router.get("/chat/unread-summary", async (req, res) => {
  try {
    const isSuper = isSuperAdminUser(req);

    if (isSuper) {
      const threads = await AdminHelpTicket.find({
        unreadForSuperAdmin: { $gt: 0 },
      })
        .sort({ lastMessageAt: -1 })
        .lean();

      const items = threads.map((t) => ({
        _id: String(t._id),
        ticketId: String(t._id),
        staffAdminId: String(t.requesterId),
        senderName: normalizeBrandName(t.requesterName || t.requesterRole),
        senderRole: t.requesterRole,
        lastMessage: t.lastMessage || "New help message",
        lastMessageAt: t.lastMessageAt || t.updatedAt,
        unreadCount: t.unreadForSuperAdmin || 0,
      }));

      return res.json({
        success: true,
        totalUnread: items.reduce((sum, i) => sum + (i.unreadCount || 0), 0),
        items,
      });
    }

    const threads = await AdminHelpTicket.find({
      requesterId: req.user._id,
      unreadForStaff: { $gt: 0 },
    })
      .sort({ lastMessageAt: -1 })
      .lean();

    const items = threads.map((t) => ({
      _id: String(t._id),
      ticketId: String(t._id),
      staffAdminId: String(req.user._id),
      senderName: "EDUTECHEX",
      senderRole: "Super Admin",
      lastMessage: t.lastMessage || "Reply from Super Admin",
      lastMessageAt: t.lastMessageAt || t.updatedAt,
      unreadCount: t.unreadForStaff || 0,
    }));

    return res.json({
      success: true,
      totalUnread: items.reduce((sum, i) => sum + (i.unreadCount || 0), 0),
      items,
    });
  } catch (error) {
    console.error("GET /api/admin/help/chat/unread-summary error:", error);
    res.status(500).json({ success: false, message: "Failed to load unread help messages." });
  }
});

// PATCH /api/admin/help/chat/read-all
router.patch("/chat/read-all", async (req, res) => {
  try {
    const isSuper = isSuperAdminUser(req);
    if (isSuper) {
      await AdminHelpTicket.updateMany(
        { unreadForSuperAdmin: { $gt: 0 } },
        { $set: { unreadForSuperAdmin: 0 } }
      );
      await AdminHelpMessage.updateMany(
        { readBySuperAdmin: false },
        { $set: { readBySuperAdmin: true } }
      );
    } else {
      const threads = await AdminHelpTicket.find({ requesterId: req.user._id })
        .select("_id")
        .lean();
      const ids = threads.map((t) => t._id);
      if (ids.length > 0) {
        await AdminHelpTicket.updateMany(
          { _id: { $in: ids } },
          { $set: { unreadForStaff: 0 } }
        );
        await AdminHelpMessage.updateMany(
          { ticketId: { $in: ids }, readByStaff: false },
          { $set: { readByStaff: true } }
        );
      }
    }

    emitHelpSocketUpdate({ type: "read_all" });
    res.json({ success: true });
  } catch (error) {
    console.error("PATCH /api/admin/help/chat/read-all error:", error);
    res.status(500).json({ success: false, message: "Failed to mark help messages read." });
  }
});

// PATCH /api/admin/help/chat/read/:staffAdminId
router.patch("/chat/read/:staffAdminId", async (req, res) => {
  try {
    const isSuper = isSuperAdminUser(req);
    const targetStaffId =
      req.params.staffAdminId === "me" ? String(req.user._id) : req.params.staffAdminId;

    if (!mongoose.Types.ObjectId.isValid(targetStaffId)) {
      return res.status(400).json({ success: false, message: "Invalid admin ID." });
    }
    if (!isSuper && String(targetStaffId) !== String(req.user._id)) {
      return res.status(403).json({ success: false, message: "Access denied." });
    }

    const threads = await AdminHelpTicket.find({ requesterId: targetStaffId })
      .select("_id")
      .lean();
    const ids = threads.map((t) => t._id);
    if (ids.length > 0) {
      if (isSuper) {
        await AdminHelpTicket.updateMany(
          { _id: { $in: ids } },
          { $set: { unreadForSuperAdmin: 0 } }
        );
        await AdminHelpMessage.updateMany(
          { ticketId: { $in: ids }, readBySuperAdmin: false },
          { $set: { readBySuperAdmin: true } }
        );
      } else {
        await AdminHelpTicket.updateMany(
          { _id: { $in: ids } },
          { $set: { unreadForStaff: 0 } }
        );
        await AdminHelpMessage.updateMany(
          { ticketId: { $in: ids }, readByStaff: false },
          { $set: { readByStaff: true } }
        );
      }
      emitHelpSocketUpdate({ type: "read", staffAdminId: targetStaffId });
    }

    res.json({ success: true });
  } catch (error) {
    console.error("PATCH /api/admin/help/chat/read/:staffAdminId error:", error);
    res.status(500).json({ success: false, message: "Failed to mark thread read." });
  }
});

module.exports = router;
