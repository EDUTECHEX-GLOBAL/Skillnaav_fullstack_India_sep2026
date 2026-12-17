const express = require("express");
const router = express.Router();

const {
    getAllCertificates,
    updateCertificateStatus
} = require("../../controllers/adminCertificateController");
const { authenticate, authorizeAdmin, authorizeAdminRoles } = require("../../middlewares/authMiddleware");

router.use(authenticate, authorizeAdmin, authorizeAdminRoles("Operations Admin"));

router.get("/", getAllCertificates);
router.put("/:id/status", updateCertificateStatus);

module.exports = router;
