// File: adminRoutes.js

const express = require("express");
//Add resendLoginOtp 18-08-2026
const {
  loginUser,
  verifyLoginOtp,
  resendLoginOtp,
  forgotPassword,
  resetPassword,
  requestChangePasswordOtp,
  changePassword,
  createAdminToken,
  getSecuritySettings,
} = require("../../controllers/adminController");
const {
  authenticate,
  authorizeAdmin,
} = require("../../middlewares/authMiddleware");
const Admin = require("../../models/webapp-models/adminModel");
const bcrypt = require("bcryptjs");
const { validateEmailBackend } = require("../../utils/emailValidator");
const router = express.Router();

const STAFF_ROLES = ["Operations Admin", "Support Admin", "Finance Admin"];

const requireSuperAdmin = (req, res, next) => {
  if (req.user?.isAdmin !== true && req.user?.adminRole !== "Super Admin") {
    return res
      .status(403)
      .json({
        message: "Only a Super Admin can manage administrator accounts.",
      });
  }
  next();
};

// Login Route
router.post("/login", loginUser);
router.post("/verify-login-otp", verifyLoginOtp);
//Add for resend otp - 18-08-2026
router.post("/resend-login-otp", resendLoginOtp);
router.post("/forgot-password", forgotPassword);
router.post("/reset-password", resetPassword);

// Change Password Routes (Authenticated)
router.post("/change-password-otp", authenticate, requestChangePasswordOtp);
router.post("/change-password", authenticate, changePassword);

// Current authenticated administrator profile, authoritative role, & sliding session token
router.get("/me", authenticate, authorizeAdmin, async (req, res) => {
  try {
    const securitySettings = await getSecuritySettings();
    const rememberMe = Boolean(req.tokenPayload?.rememberMe);
    const resolvedRole =
      req.user.adminRole || (req.user.isAdmin ? "Super Admin" : "Support Admin");
    const refreshedToken = createAdminToken(
      { _id: req.user._id, isAdmin: req.user.isAdmin, role: resolvedRole },
      securitySettings.sessionExpiry,
      rememberMe,
    );

    res.json({
      id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      isAdmin: Boolean(req.user.isAdmin),
      role: resolvedRole,
      status: req.user.status || "Active",
      pic: req.user.pic,
      token: refreshedToken,
    });
  } catch (error) {
    res.status(500).json({ message: "Unable to refresh session." });
  }
});

// Get all admins (Super Admin only)
router.get("/all", authenticate, authorizeAdmin, requireSuperAdmin, async (req, res) => {
  try {
    const admins = await Admin.find()
      .select("name email role status isAdmin pic createdAt lastLogin")
      .sort({ createdAt: 1 })
      .lean();
    res.json(admins);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
});

// Create a staff administrator. Super Admin accounts cannot be created from
// the dashboard, preventing staff users from granting elevated access.
router.post(
  "/",
  authenticate,
  authorizeAdmin,
  requireSuperAdmin,
  async (req, res) => {
    try {
      const { name, email, password, role } = req.body;
      const trimmedName = typeof name === "string" ? name.trim() : "";
      const normalizedEmail =
        typeof email === "string" ? email.trim().toLowerCase() : "";

      if (!trimmedName || !normalizedEmail || !password || !role) {
        return res
          .status(400)
          .json({
            message: "Name, email, temporary password, and role are required.",
          });
      }
      if (
        trimmedName.length < 2 ||
        trimmedName.length > 50 ||
        !/^[A-Za-z][A-Za-z\s'.-]*$/.test(trimmedName)
      ) {
        return res.status(400).json({
          message:
            "Full name must be 2-50 characters, start with a letter, and contain only letters, spaces, hyphens, periods, or apostrophes.",
        });
      }
      const emailError = validateEmailBackend(normalizedEmail);
      if (emailError) {
        return res.status(400).json({ message: emailError });
      }
      if (
        typeof password !== "string" ||
        /\s/.test(password) ||
        password.length < 8 ||
        !/[A-Z]/.test(password) ||
        !/[a-z]/.test(password) ||
        !/[0-9]/.test(password) ||
        !/[^A-Za-z0-9\s]/.test(password)
      ) {
        return res.status(400).json({
          message:
            "Temporary password must be at least 8 characters with no spaces and include uppercase, lowercase, number, and special character.",
        });
      }
      if (!STAFF_ROLES.includes(role)) {
        return res
          .status(400)
          .json({ message: "Select a valid staff administrator role." });
      }

      const existing = await Admin.exists({ email: normalizedEmail });
      if (existing)
        return res
          .status(409)
          .json({
            message: "An administrator already uses this email address.",
          });

      const admin = await Admin.create({
        name: trimmedName,
        email: normalizedEmail,
        password: await bcrypt.hash(password, 10),
        role,
        isAdmin: false,
        status: "Active",
      });
      res
        .status(201)
        .json(
          await Admin.findById(admin._id).select(
            "name email role status isAdmin pic createdAt lastLogin",
          ),
        );
    } catch (error) {
      console.error("Unable to create administrator:", error);
      res
        .status(500)
        .json({ message: "Unable to create administrator account." });
    }
  },
);

router.patch(
  "/:id/access",
  authenticate,
  authorizeAdmin,
  requireSuperAdmin,
  async (req, res) => {
    try {
      const roles = [
        "Super Admin",
        "Operations Admin",
        "Support Admin",
        "Finance Admin",
      ];
      const statuses = ["Active", "Inactive", "Suspended"];
      const update = {};
      if (req.body.role !== undefined) {
        if (!roles.includes(req.body.role))
          return res.status(400).json({ message: "Invalid admin role." });
        update.role = req.body.role;
        update.isAdmin = req.body.role === "Super Admin";
      }
      if (req.body.status !== undefined) {
        if (!statuses.includes(req.body.status))
          return res.status(400).json({ message: "Invalid account status." });
        if (
          String(req.params.id) === String(req.user._id) &&
          req.body.status !== "Active"
        ) {
          return res
            .status(400)
            .json({ message: "You cannot deactivate your own account." });
        }
        update.status = req.body.status;
      }
      if (!Object.keys(update).length)
        return res
          .status(400)
          .json({ message: "No access changes were provided." });
      const admin = await Admin.findByIdAndUpdate(req.params.id, update, {
        new: true,
        runValidators: true,
      }).select("name email role status isAdmin pic createdAt lastLogin");
      if (!admin)
        return res.status(404).json({ message: "Admin account not found." });
      res.json(admin);
    } catch (error) {
      res.status(500).json({ message: "Unable to update admin access." });
    }
  },
);

// Permanently remove a staff account. A Super Admin cannot delete their own
// account from an active session, which avoids accidentally removing the last
// administrator able to manage the platform.
router.delete(
  "/:id",
  authenticate,
  authorizeAdmin,
  requireSuperAdmin,
  async (req, res) => {
    try {
      if (String(req.params.id) === String(req.user._id)) {
        return res
          .status(400)
          .json({
            message: "You cannot delete your own administrator account.",
          });
      }

      const admin = await Admin.findByIdAndDelete(req.params.id).select(
        "name email role status",
      );
      if (!admin)
        return res
          .status(404)
          .json({ message: "Administrator account not found." });

      res
        .status(200)
        .json({
          message: "Administrator account deleted.",
          id: String(admin._id),
        });
    } catch (error) {
      if (error.name === "CastError")
        return res
          .status(400)
          .json({ message: "Invalid administrator account." });
      console.error("Unable to delete administrator:", error);
      res
        .status(500)
        .json({ message: "Unable to delete administrator account." });
    }
  },
);

module.exports = router;
