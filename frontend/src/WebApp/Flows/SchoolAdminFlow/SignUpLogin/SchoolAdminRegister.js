import React, { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { FaEye, FaEyeSlash } from "react-icons/fa";
import axios from "../../../../api/axiosInstance";
import registrationImg from "../../../../assets-webapp/school-reg.png";
import { validateEmail } from "../../../../utils/validators";

const SchoolAdminRegister = () => {
  const [formData, setFormData] = useState({
    schoolName: "",
    email: "",
    password: "",
    confirmPassword: "",
  });

  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [otpVerified, setOtpVerified] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);
  const [errorMessage, setErrorMessage] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  const navigate = useNavigate();

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const timer = setInterval(() => {
      setResendCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCooldown]);

  const handleChange = (e) => {
    setFormData({ ...formData, [e.target.name]: e.target.value });
  };

  const sendOtp = async () => {
    const { email, password, confirmPassword } = formData;

    const emailErr = validateEmail(email);
    if (emailErr) {
      setErrorMessage(emailErr);
      return;
    }

    if (!password || !confirmPassword) {
      setErrorMessage("Please enter and confirm your password first.");
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage("Passwords do not match.");
      return;
    }

    try {
      setLoading(true);
      setErrorMessage("");
      setSuccessMessage("");

      const response = await axios.post("/api/school-admin/send-verification-code", {
        email: email.trim().toLowerCase(),
      });

      if (response.data.message) {
        setOtpSent(true);
        setResendCooldown(60);
        setSuccessMessage("OTP sent to email.");
      }
    } catch (error) {
      setErrorMessage(error.response?.data?.message || "Failed to send OTP. Try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async () => {
    if (!formData.email || resendCooldown > 0 || resendLoading || loading) {
      return;
    }

    const emailErr = validateEmail(formData.email);
    if (emailErr) {
      setErrorMessage(emailErr);
      return;
    }

    try {
      setResendLoading(true);
      setErrorMessage("");
      setSuccessMessage("");

      const response = await axios.post("/api/school-admin/send-verification-code", {
        email: formData.email.trim().toLowerCase(),
      });

      if (response.data.message) {
        setOtp("");
        setResendCooldown(60);
        setSuccessMessage("A new OTP has been sent to your email.");
      }
    } catch (error) {
      setErrorMessage(error.response?.data?.message || "Failed to resend OTP. Try again.");
      if (error.response?.data?.retryAfter) {
        setResendCooldown(error.response.data.retryAfter);
      }
    } finally {
      setResendLoading(false);
    }
  };

  const verifyOtp = async () => {
    if (!otp.trim()) {
      setErrorMessage("Please enter the OTP.");
      return;
    }

    try {
      setLoading(true);
      setErrorMessage("");
      setSuccessMessage("");

      const response = await axios.post("/api/school-admin/verify-otp", {
        email: formData.email.trim().toLowerCase(),
        otp: otp.trim(),
      });

      if (response.data.success) {
        setOtpVerified(true);
        setSuccessMessage("Email verified successfully!");
        navigate("/schooladmin/profile", { state: formData });
      }
    } catch (error) {
      setErrorMessage(error.response?.data?.message || "OTP verification failed.");
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    // Registration is completed only after OTP verification
  };

  return (
    <div className="min-h-screen flex font-poppins bg-gray-100">
      {/* Left Image */}
      <div className="hidden xl:block xl:w-1/2">
        <img
          src={registrationImg}
          alt="Charts and Registration"
          className="h-full w-full object-cover"
        />
      </div>

      {/* Right Form Section */}
      <div className="w-full xl:w-1/2 flex items-center justify-center p-8 min-h-screen">
        <form
          className="bg-white p-8 rounded-xl shadow-lg w-full max-w-md border border-gray-200"
          onSubmit={handleSubmit}
        >
          <h2 className="text-3xl font-bold mb-6 text-center text-blue-700">
            School Admin Registration
          </h2>

          {/* Success / Error Messages */}
          {successMessage && (
            <div className="mb-4 p-3 bg-green-100 text-green-800 rounded text-sm">
              {successMessage}
            </div>
          )}
          {errorMessage && (
            <div className="mb-4 p-3 bg-red-100 text-red-800 rounded text-sm">
              {errorMessage}
            </div>
          )}

          {/* School Name */}
          <input
            type="text"
            name="schoolName"
            placeholder="School / University Name"
            className="w-full mb-4 p-3 border border-gray-300 rounded-md"
            onChange={handleChange}
            required
          />

          {/* Email */}
          <input
            type="email"
            name="email"
            placeholder="Email"
            className="w-full mb-4 p-3 border border-gray-300 rounded-md"
            onChange={handleChange}
            required
            disabled={otpSent || otpVerified}
          />

          {/* Password */}
          <div className="relative flex items-center mb-4">
            <input
              type={showPassword ? "text" : "password"}
              name="password"
              placeholder="Password"
              className="w-full !mt-0 p-3 pr-11 border border-gray-300 rounded-md outline-none focus:ring-2 focus:ring-blue-500"
              onChange={handleChange}
              required
            />
            <button
              type="button"
              className="absolute right-3.5 top-1/2 -translate-y-1/2 flex items-center justify-center text-gray-500 hover:text-gray-700 cursor-pointer focus:outline-none"
              onClick={() => setShowPassword(!showPassword)}
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <FaEyeSlash size={20} /> : <FaEye size={20} />}
            </button>
          </div>

          {/* Confirm Password */}
          <div className="relative flex items-center mb-6">
            <input
              type={showConfirm ? "text" : "password"}
              name="confirmPassword"
              placeholder="Confirm Password"
              className="w-full !mt-0 p-3 pr-11 border border-gray-300 rounded-md outline-none focus:ring-2 focus:ring-blue-500"
              onChange={handleChange}
              required
            />
            <button
              type="button"
              className="absolute right-3.5 top-1/2 -translate-y-1/2 flex items-center justify-center text-gray-500 hover:text-gray-700 cursor-pointer focus:outline-none"
              onClick={() => setShowConfirm(!showConfirm)}
              aria-label={showConfirm ? "Hide confirm password" : "Show confirm password"}
            >
              {showConfirm ? <FaEyeSlash size={20} /> : <FaEye size={20} />}
            </button>
          </div>

          {/* Send OTP Button */}
          {!otpVerified && !otpSent && (
            <button
              type="button"
              className="w-full bg-blue-500 text-white py-2 rounded-md mb-4 hover:bg-blue-600 cursor-pointer disabled:opacity-60"
              onClick={sendOtp}
              disabled={loading}
            >
              {loading ? "Sending OTP..." : "Send OTP"}
            </button>
          )}

          {/* OTP Input */}
          {otpSent && !otpVerified && (
            <>
              <input
                type="text"
                name="otp"
                placeholder="Enter OTP"
                className="w-full mb-2 p-3 border border-gray-300 rounded-md"
                value={otp}
                onChange={(e) => setOtp(e.target.value)}
              />
              <div className="flex items-center justify-between text-xs mb-4">
                <button
                  type="button"
                  onClick={() => {
                    setOtpSent(false);
                    setOtp("");
                    setResendCooldown(0);
                    setErrorMessage("");
                    setSuccessMessage("");
                  }}
                  className="text-gray-500 hover:text-gray-700 hover:underline cursor-pointer"
                >
                  Change email
                </button>
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={resendCooldown > 0 || resendLoading || loading}
                  className={`font-semibold ${
                    resendCooldown > 0 || resendLoading || loading
                      ? "text-gray-400 cursor-not-allowed"
                      : "text-blue-600 hover:underline cursor-pointer"
                  }`}
                >
                  {resendLoading
                    ? "Resending OTP..."
                    : resendCooldown > 0
                    ? `Resend OTP in ${resendCooldown}s`
                    : "Resend OTP"}
                </button>
              </div>
              <button
                type="button"
                className="w-full bg-green-500 text-white py-2 rounded-md mb-4 hover:bg-green-600 cursor-pointer disabled:opacity-60"
                onClick={verifyOtp}
                disabled={loading || resendLoading}
              >
                {loading ? "Verifying..." : "Verify OTP"}
              </button>
            </>
          )}

          {/* Sign In Redirect */}
          <div className="text-center mt-4 text-sm text-gray-600">
            Already have an account?
            <button
              type="button"
              onClick={() => navigate("/schooladmin/login")}
              className="ml-1 text-blue-600 font-semibold hover:underline"
            >
              Sign in here
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default SchoolAdminRegister;
