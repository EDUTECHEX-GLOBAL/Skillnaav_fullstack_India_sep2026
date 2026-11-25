const mongoose = require("mongoose");

const workspaceCustomToolSchema = new mongoose.Schema(
  {
    creatorId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    creatorModel: {
      type: String,
      enum: ["Partnerwebapp", "SchoolAdmin", "Userwebapp"],
      default: "Partnerwebapp",
    },
    name: {
      type: String,
      required: true,
      trim: true,
    },
    category: {
      type: String,
      default: "Custom Lab",
      trim: true,
    },
    embedUrl: {
      type: String,
      required: true,
      trim: true,
    },
    license: {
      type: String,
      default: "Open Source / Free",
      trim: true,
    },
    description: {
      type: String,
      default: "",
      trim: true,
    },
    shortLabel: {
      type: String,
      default: "",
      trim: true,
    },
    sector: {
      type: String,
      default: "",
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

workspaceCustomToolSchema.index({ creatorId: 1, createdAt: -1 });

module.exports = mongoose.model("WorkspaceCustomTool", workspaceCustomToolSchema);
