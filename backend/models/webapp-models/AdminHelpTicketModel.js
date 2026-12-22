const mongoose = require("mongoose");

const attachmentSchema = new mongoose.Schema({
  fileName: { type: String, required: true },
  mimeType: { type: String, default: "application/octet-stream" },
  size: { type: Number, default: 0 },
  data: { type: Buffer, required: true },
});

const adminHelpTicketSchema = new mongoose.Schema(
  {
    ticketNumber: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },
    subject: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },
    category: {
      type: String,
      enum: [
        "General",
        "Account & Access",
        "Operations",
        "Support Escalation",
        "Finance & Payments",
        "Technical Issue",
      ],
      default: "General",
    },
    priority: {
      type: String,
      enum: ["Low", "Normal", "High", "Urgent"],
      default: "Normal",
    },
    status: {
      type: String,
      enum: ["Open", "In Progress", "Resolved"],
      default: "Open",
      index: true,
    },
    requesterId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "adminwebapps",
      required: true,
      index: true,
    },
    requesterName: {
      type: String,
      required: true,
      trim: true,
    },
    requesterEmail: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    requesterRole: {
      type: String,
      enum: ["Operations Admin", "Support Admin", "Finance Admin"],
      required: true,
      index: true,
    },
    lastMessage: {
      type: String,
      default: "",
    },
    lastMessageAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    lastSenderType: {
      type: String,
      enum: ["staff", "super_admin"],
      default: "staff",
    },
    unreadForSuperAdmin: {
      type: Number,
      default: 1,
      min: 0,
    },
    unreadForStaff: {
      type: Number,
      default: 0,
      min: 0,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
    resolvedBy: {
      type: String,
      default: null,
    },
  },
  { timestamps: true }
);

const adminHelpMessageSchema = new mongoose.Schema(
  {
    ticketId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "AdminHelpTicket",
      required: true,
      index: true,
    },
    senderId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "adminwebapps",
      required: true,
    },
    senderName: {
      type: String,
      required: true,
      trim: true,
    },
    senderEmail: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    senderRole: {
      type: String,
      required: true,
    },
    senderType: {
      type: String,
      enum: ["staff", "super_admin"],
      required: true,
    },
    message: {
      type: String,
      default: "",
      trim: true,
    },
    replyTo: {
      messageId: { type: mongoose.Schema.Types.ObjectId, default: null },
      senderName: { type: String, default: "" },
      text: { type: String, default: "" },
    },
    attachments: {
      type: [attachmentSchema],
      default: [],
    },
    readBySuperAdmin: {
      type: Boolean,
      default: false,
    },
    readByStaff: {
      type: Boolean,
      default: false,
    },
    deletedFor: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "adminwebapps" }],
      default: [],
    },
  },
  { timestamps: true }
);

const AdminHelpTicket = mongoose.model("AdminHelpTicket", adminHelpTicketSchema);
const AdminHelpMessage = mongoose.model("AdminHelpMessage", adminHelpMessageSchema);

module.exports = {
  AdminHelpTicket,
  AdminHelpMessage,
};
