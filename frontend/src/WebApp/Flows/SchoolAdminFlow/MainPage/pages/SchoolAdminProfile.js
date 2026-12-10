import React, { useState, useEffect } from "react";
import { motion } from "framer-motion";
import axios from "../../../../../api/axiosInstance";
import {
  validateEmail,
  validateContactPhone,
  validatePostalCode,
  validateContactName,
} from "../../../../../utils/validators";
import {
  FaSchool, FaMapMarkerAlt, FaCity, FaGlobe, FaUserTie,
  FaEnvelope, FaPhone, FaAddressCard, FaFlag, FaEdit,
  FaLanguage, FaClipboardList
} from "react-icons/fa";

const SchoolAdminProfile = () => {
  const [formData, setFormData] = useState({
    schoolName: "",
    affiliation: "",
    address: "",
    city: "",
    province: "",
    postalCode: "",
    country: "",
    website: "",
    contactPerson: "",
    contactEmail: "",
    contactPhone: "",
    schoolType: "",
    schoolNumber: "",
    languageOfInstruction: "",
    verificationDoc: "",
  });

  const [isEditing, setIsEditing] = useState(false);
  const [statusModal, setStatusModal] = useState(null);
  const [contactPersonError, setContactPersonError] = useState("");
  const [contactEmailError, setContactEmailError] = useState("");
  const [contactPhoneError, setContactPhoneError] = useState("");
  const [postalCodeError, setPostalCodeError] = useState("");

  const fetchProfile = async () => {
    try {
      const token = localStorage.getItem("schoolAdminToken");
      const res = await axios.get("/api/school-admin/profile", {
        headers: { Authorization: `Bearer ${token}` },
      });
      setFormData(res.data);
    } catch (err) {
      console.error("Error fetching profile:", err);
    }
  };

  useEffect(() => {
    fetchProfile();
  }, []);

  useEffect(() => {
    if (!statusModal) return;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setStatusModal(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [statusModal]);

  const handleCancel = () => {
    fetchProfile();
    setContactPersonError("");
    setContactEmailError("");
    setContactPhoneError("");
    setPostalCodeError("");
    setIsEditing(false);
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    if (name === "contactPerson") {
      setContactPersonError(validateContactName(value));
    }
    if (name === "contactEmail") {
      setContactEmailError(validateEmail(value));
    }
    if (name === "contactPhone") {
      setContactPhoneError(
        validateContactPhone(value, formData.country || "India")
      );
    }
    if (name === "postalCode") {
      setPostalCodeError(validatePostalCode(value, formData.country || "India"));
    }
    if (name === "country") {
      if (formData.contactPhone && formData.contactPhone.trim()) {
        setContactPhoneError(validateContactPhone(formData.contactPhone, value || "India"));
      }
      if (formData.postalCode && formData.postalCode.trim()) {
        setPostalCodeError(validatePostalCode(formData.postalCode, value || "India"));
      }
    }
  };

  const handleEditToggle = () => {
    setIsEditing(true);
    const activeCountry = formData.country || "India";
    if (formData.postalCode !== undefined && String(formData.postalCode).trim()) {
      setPostalCodeError(validatePostalCode(formData.postalCode, activeCountry));
    }
    if (formData.contactPerson !== undefined && String(formData.contactPerson).trim()) {
      setContactPersonError(validateContactName(formData.contactPerson));
    }
    if (formData.contactEmail !== undefined && String(formData.contactEmail).trim()) {
      setContactEmailError(validateEmail(formData.contactEmail));
    }
    if (formData.contactPhone !== undefined && String(formData.contactPhone).trim()) {
      setContactPhoneError(validateContactPhone(formData.contactPhone, activeCountry));
    }
  };

  const handleUpdate = async () => {
    const activeCountry = formData.country || "India";
    const postalErr = validatePostalCode(formData.postalCode, activeCountry);
    const personErr = validateContactName(formData.contactPerson);
    const emailErr = validateEmail(formData.contactEmail);
    const phoneErr = validateContactPhone(formData.contactPhone, activeCountry);

    setPostalCodeError(postalErr || "");
    setContactPersonError(personErr || "");
    setContactEmailError(emailErr || "");
    setContactPhoneError(phoneErr || "");

    if (postalErr || personErr || emailErr || phoneErr) {
      return;
    }
    try {
      const token = localStorage.getItem("schoolAdminToken");
      await axios.put("/api/school-admin/update-profile", formData, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      setStatusModal({
        type: "success",
        title: "Profile Updated",
        message: "Profile updated successfully!",
      });
      setIsEditing(false);
    } catch (error) {
      console.error("Update failed", error);
      setStatusModal({
        type: "error",
        title: "Update Failed",
        message: error?.response?.data?.message || "Failed to update profile.",
      });
    }
  };

  return (
    <div className="p-4 sm:p-6 font-poppins">
      <motion.div
        className="max-w-4xl mx-auto bg-white shadow-xl rounded-lg overflow-hidden"
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, type: "spring" }}
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-green-400 to-blue-600 p-4 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
          <div className="min-w-0 flex-1">
            <h2 className="text-white text-xl sm:text-2xl font-semibold break-words leading-snug">
              {formData.schoolName}
            </h2>
            <p className="text-white/90 text-sm mt-1 font-medium">School Admin</p>
          </div>
          {!isEditing ? (
            <motion.button
              onClick={handleEditToggle}
              className="bg-white text-blue-600 font-medium px-4 py-2 rounded-lg shadow-sm hover:bg-gray-100 flex items-center justify-center gap-2 whitespace-nowrap shrink-0 text-sm sm:text-base self-start sm:self-auto cursor-pointer"
              whileTap={{ scale: 0.95 }}
              whileHover={{ scale: 1.03 }}
            >
              <FaEdit className="text-sm shrink-0" />
              <span>Edit Profile</span>
            </motion.button>
          ) : (
            <div className="flex items-center gap-3 shrink-0 self-start sm:self-auto">
              <motion.button
                onClick={handleCancel}
                className="bg-white text-red-500 font-medium px-4 py-2 rounded-lg shadow-sm hover:bg-gray-100 text-sm sm:text-base whitespace-nowrap cursor-pointer"
                whileTap={{ scale: 0.95 }}
                whileHover={{ scale: 1.03 }}
              >
                Cancel
              </motion.button>
              <motion.button
                onClick={handleUpdate}
                className="bg-white text-green-600 font-medium px-4 py-2 rounded-lg shadow-sm hover:bg-gray-100 text-sm sm:text-base whitespace-nowrap cursor-pointer"
                whileTap={{ scale: 0.95 }}
                whileHover={{ scale: 1.03 }}
              >
                Update
              </motion.button>
            </div>
          )}
        </div>

        {/* Info */}
        <motion.div className="p-4 sm:p-6 space-y-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }}>
          <InfoSection title="Personal Information">
            <IconInput icon={<FaSchool />} label="School Name" name="schoolName" value={formData.schoolName} editable={isEditing} onChange={handleChange} />
            <IconInput icon={<FaFlag />} label="Affiliation" name="affiliation" value={formData.affiliation} editable={isEditing} onChange={handleChange} />
            <IconInput icon={<FaClipboardList />} label="School Type" name="schoolType" value={formData.schoolType} editable={isEditing} onChange={handleChange} />
            <IconInput icon={<FaClipboardList />} label="School Number" name="schoolNumber" value={formData.schoolNumber} editable={isEditing} onChange={handleChange} />
            <IconInput icon={<FaLanguage />} label="Language of Instruction" name="languageOfInstruction" value={formData.languageOfInstruction} editable={isEditing} onChange={handleChange} />
            <IconInput icon={<FaGlobe />} label="Website" name="website" value={formData.website} editable={isEditing} onChange={handleChange} />
          </InfoSection>

          <InfoSection title="Location Details">
            <IconInput icon={<FaCity />} label="City" name="city" value={formData.city} editable={isEditing} onChange={handleChange} />
            <IconInput icon={<FaMapMarkerAlt />} label="Province" name="province" value={formData.province} editable={isEditing} onChange={handleChange} />
            <div>
              <IconInput
                icon={<FaAddressCard />}
                label="Postal Code"
                name="postalCode"
                value={formData.postalCode}
                editable={isEditing}
                onChange={handleChange}
                error={isEditing ? postalCodeError : ""}
              />
              {isEditing && postalCodeError && (
                <p className="text-red-500 text-xs mt-1 pl-6">{postalCodeError}</p>
              )}
            </div>
            <IconInput icon={<FaGlobe />} label="Country" name="country" value={formData.country} editable={isEditing} onChange={handleChange} />
          </InfoSection>

          <InfoSection title="Contact Information">
            <div>
              <IconInput
                icon={<FaUserTie />}
                label="Contact Person"
                name="contactPerson"
                value={formData.contactPerson}
                editable={isEditing}
                onChange={handleChange}
                error={isEditing ? contactPersonError : ""}
              />
              {isEditing && contactPersonError && (
                <p className="text-red-500 text-xs mt-1 pl-6">{contactPersonError}</p>
              )}
            </div>
            <div>
              <IconInput
                icon={<FaEnvelope />}
                label="Contact Email"
                name="contactEmail"
                value={formData.contactEmail}
                editable={isEditing}
                onChange={handleChange}
                error={isEditing ? contactEmailError : ""}
              />
              {isEditing && contactEmailError && (
                <p className="text-red-500 text-xs mt-1 pl-6">{contactEmailError}</p>
              )}
            </div>
            <div>
              <IconInput
                icon={<FaPhone />}
                label="Contact Phone"
                name="contactPhone"
                value={formData.contactPhone}
                editable={isEditing}
                onChange={handleChange}
                error={isEditing ? contactPhoneError : ""}
              />
              {isEditing && contactPhoneError && (
                <p className="text-red-500 text-xs mt-1 pl-6">{contactPhoneError}</p>
              )}
            </div>
          </InfoSection>

          <div>
            <h3 className="text-lg font-semibold text-gray-700 mb-2">Address</h3>
            {isEditing ? (
              <textarea
                name="address"
                rows="2"
                value={formData.address}
                onChange={handleChange}
                className="w-full p-2 border border-gray-300 rounded-md"
              />
            ) : (
              <p className="bg-gray-50 p-2 border border-gray-300 rounded-md text-sm text-gray-800">{formData.address}</p>
            )}
          </div>


          {/* Verification Document (read-only display) */}
          <div>
            <h3 className="text-lg font-semibold text-gray-700 mb-2">Verification Document</h3>
            {formData.verificationDoc ? (
              <a
                href={formData.verificationDoc}
                target="_blank"
                rel="noreferrer"
                className="text-blue-600 underline text-sm"
              >
                View Uploaded Document
              </a>
            ) : (
              <p className="text-sm text-gray-500">No document uploaded.</p>
            )}
          </div>
        </motion.div>
      </motion.div>

      {/* Centered Status Notification Modal */}
      {statusModal && (
        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-[9999] p-4 font-poppins"
          onClick={() => setStatusModal(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="school-profile-status-title"
            className="bg-white rounded-2xl shadow-2xl max-w-sm w-full p-6 text-center border border-gray-100 relative"
            onClick={(e) => e.stopPropagation()}
          >
            {statusModal.type === "success" ? (
              <div className="w-14 h-14 mx-auto mb-4 bg-green-100 text-green-600 rounded-full flex items-center justify-center shadow-inner">
                <svg className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
              </div>
            ) : (
              <div className="w-14 h-14 mx-auto mb-4 bg-red-100 text-red-600 rounded-full flex items-center justify-center shadow-inner">
                <svg className="w-7 h-7" fill="none" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </div>
            )}
            <h3 id="school-profile-status-title" className="text-lg font-bold text-gray-800 mb-1.5">
              {statusModal.title}
            </h3>
            <p className="text-sm text-gray-600 mb-5">{statusModal.message}</p>
            <button
              type="button"
              onClick={() => setStatusModal(null)}
              className={`w-full py-2.5 rounded-xl text-sm font-semibold text-white transition-colors ${
                statusModal.type === "success"
                  ? "bg-blue-600 hover:bg-blue-700"
                  : "bg-red-600 hover:bg-red-700"
              }`}
            >
              OK
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

const InfoSection = ({ title, children }) => (
  <div>
    <h3 className="text-lg font-semibold text-gray-700 mb-3">{title}</h3>
    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">{children}</div>
  </div>
);

const IconInput = ({ icon, label, name, value, editable, onChange, error = "" }) => (
  <motion.div
    className="flex items-center space-x-2"
    whileHover={{ scale: 1.02 }}
    transition={{ type: "spring", stiffness: 300 }}
  >
    <span className="text-gray-600">{icon}</span>
    {editable ? (
      <input
        type="text"
        name={name}
        value={value}
        onChange={onChange}
        placeholder={label}
        className={`flex-1 p-2 border rounded-md ${error ? "border-red-500" : "border-gray-300"}`}
      />
    ) : (
      <div className="flex-1 p-2 bg-gray-50 border border-gray-300 rounded-md text-sm text-gray-800">
        {value}
      </div>
    )}
  </motion.div>
);

export default SchoolAdminProfile;
// feedback
