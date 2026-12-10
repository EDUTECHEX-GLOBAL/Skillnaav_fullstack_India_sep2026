const mongoose = require("mongoose");

const messageSchema = new mongoose.Schema({
  senderId: {
    type: mongoose.Schema.Types.ObjectId,
    required: true,
  },
  senderRole: {
    type: String,
    enum: ["student", "partner", "admin", "schoolAdmin"],
    required: true,
  },
  senderName: {
    type: String,
    required: true,
  },
  message: {
    type: String,
    required: true,
    trim: true,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
  readByStudent: {
    type: Boolean,
    default: false,
  },
  readByPartner: {
    type: Boolean,
    default: false,
  },
  readByAdmin: {
    type: Boolean,
    default: false,
  },
  readBySchoolAdmin: {
    type: Boolean,
    default: false,
  },
});

const internshipQuerySchema = new mongoose.Schema(
  {
    internshipId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "internshipPosting",
      required: true,
      index: true,
    },
    partnerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Partner",
      required: true,
      index: true,
    },
    schoolAdminId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "SchoolAdmin",
      default: null,
      index: true,
    },
    studentId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    studentName: {
      type: String,
      default: "",
    },
    studentEmail: {
      type: String,
      default: "",
    },
    jobTitle: {
      type: String,
      default: "",
    },
    companyName: {
      type: String,
      default: "",
    },
    status: {
      type: String,
      enum: ["open", "replied", "closed"],
      default: "open",
      index: true,
    },
    messages: [messageSchema],
    lastMessage: {
      type: String,
      default: "",
    },
    lastMessageAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
    lastSenderRole: {
      type: String,
      default: "student",
    },
    unreadCountForStudent: {
      type: Number,
      default: 0,
    },
    unreadCountForPartner: {
      type: Number,
      default: 0,
    },
    unreadCountForAdmin: {
      type: Number,
      default: 0,
    },
    unreadCountForSchoolAdmin: {
      type: Number,
      default: 0,
    },
  },
  { timestamps: true }
);

internshipQuerySchema.index({ internshipId: 1, studentId: 1 });
internshipQuerySchema.index({ partnerId: 1, lastMessageAt: -1 });
internshipQuerySchema.index({ schoolAdminId: 1, lastMessageAt: -1 });

module.exports = mongoose.model("InternshipQuery", internshipQuerySchema);
