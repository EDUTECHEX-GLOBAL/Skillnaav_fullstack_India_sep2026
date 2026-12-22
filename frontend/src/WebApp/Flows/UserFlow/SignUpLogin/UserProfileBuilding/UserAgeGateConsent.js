import React, { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import axios from "../../../../../api/axiosInstance";

const UNDER18_CONSENT_POINTS = [
  "You confirm you are the child's parent or legal guardian and are legally allowed to provide consent.",
  "You consent to creating the child's account and allowing the child to use the platform features (including internships, learning tasks, and schedules).",
  "You consent to our processing of the child's basic account information and activity data to provide the service (e.g., login, scheduling, progress tracking, and support).",
  "We may contact the guardian email provided for verification, important account notices, safety-related communication, or consent-related updates.",
  "You understand you can request account deletion or withdraw consent at any time by contacting support (access may be removed if consent is withdrawn).",
];

const RELATIONSHIP_OPTIONS = [
  { value: "Parent", label: "Parent" },
  { value: "Guardian", label: "Guardian" },
  { value: "Other", label: "Other" },
];

const ConsentSelect = ({
  value,
  onChange,
  options = RELATIONSHIP_OPTIONS,
  placeholder = "Select Relationship",
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const selectRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (selectRef.current && !selectRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  const selectedOpt = options.find((opt) => String(opt.value) === String(value ?? ""));
  const displayLabel = selectedOpt ? selectedOpt.label : placeholder;

  return (
    <div className="relative w-full min-w-0" ref={selectRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className={`mt-1 w-full min-w-0 max-w-full px-3 py-2 text-left bg-white border rounded-md shadow-sm flex items-center justify-between gap-2 transition-all cursor-pointer box-border ${
          isOpen ? "border-purple-500 ring-2 ring-purple-200" : "border-gray-300 hover:border-gray-400"
        }`}
      >
        <span className="truncate text-sm block min-w-0 flex-1 text-gray-900">
          {displayLabel}
        </span>
        <svg
          className={`w-4 h-4 text-gray-500 transition-transform duration-200 flex-shrink-0 ${
            isOpen ? "rotate-180" : ""
          }`}
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {isOpen && (
        <div className="absolute left-0 right-0 top-full mt-1 w-full max-w-full bg-white border border-gray-200 rounded-md shadow-lg z-50 max-h-56 overflow-y-auto overflow-x-hidden py-1 box-border">
          {options.map((opt) => {
            const isSelected = String(opt.value) === String(value ?? "");
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  onChange(opt.value);
                  setIsOpen(false);
                }}
                className={`w-full min-w-0 max-w-full text-left px-3 py-2 text-sm transition-colors cursor-pointer truncate block box-border ${
                  isSelected
                    ? "bg-purple-100 text-purple-900 font-medium"
                    : "text-gray-700 hover:bg-purple-50"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};

const UserAgeGateConsent = ({ open, onComplete, saving = false, mode = "DEFAULT", onClose, userEmail = "" }) => {
  const isReverify = mode === "REVERIFY_OVER18";

  const [stage, setStage] = useState(isReverify ? "OVER18_CAMERA" : "AGE");
  const [ageCategory, setAgeCategory] = useState(isReverify ? "OVER_18" : "");

  const [guardianName, setGuardianName] = useState("");
  const [guardianEmail, setGuardianEmail] = useState("");
  const [guardianRelationship, setGuardianRelationship] = useState("Parent");
  const [agreeGuardian, setAgreeGuardian] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(false);

  // OTP state for User Email verification
  const [userOtp, setUserOtp] = useState("");
  const [userOtpSent, setUserOtpSent] = useState(false);
  const [userOtpError, setUserOtpError] = useState("");
  const [sendingUserOtp, setSendingUserOtp] = useState(false);
  const [verifyingUserOtp, setVerifyingUserOtp] = useState(false);

  // OTP state for Guardian Email verification
  const [guardianOtp, setGuardianOtp] = useState("");
  const [guardianOtpSent, setGuardianOtpSent] = useState(false);
  const [guardianOtpError, setGuardianOtpError] = useState("");
  const [sendingGuardianOtp, setSendingGuardianOtp] = useState(false);
  const [verifyingGuardianOtp, setVerifyingGuardianOtp] = useState(false);

  const [error, setError] = useState("");

  // --- Over 18 camera capture ---
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);

  const [cameraError, setCameraError] = useState("");
  const [isCameraReady, setIsCameraReady] = useState(false);
  const [capturedPreview, setCapturedPreview] = useState("");
  const [capturedFile, setCapturedFile] = useState(null);

  const emailOk = useMemo(() => {
    if (!guardianEmail) return false;
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(guardianEmail);
  }, [guardianEmail]);

  const isSameAsUserEmail = useMemo(() => {
    if (!guardianEmail || !userEmail) return false;
    return guardianEmail.trim().toLowerCase() === userEmail.trim().toLowerCase();
  }, [guardianEmail, userEmail]);

  const under18FieldsOk = useMemo(() => {
    const nameOk = guardianName.trim().length > 0;
    const relationshipOk = !!guardianRelationship;
    const emailValid = guardianEmail.trim().length > 0 && emailOk && !isSameAsUserEmail;
    return nameOk && emailValid && relationshipOk;
  }, [guardianName, guardianEmail, guardianRelationship, emailOk, isSameAsUserEmail]);

  const resetError = () => setError("");

  const stopCamera = () => {
    const stream = streamRef.current;
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setIsCameraReady(false);
  };

  const startCamera = async () => {
    setCameraError("");
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError("Camera is not supported in this browser.");
        setIsCameraReady(false);
        return;
      }
      // Stop existing stream if any before requesting new one
      stopCamera();

      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.onloadedmetadata = () => {
          setCameraError("");
          setIsCameraReady(true);
          videoRef.current?.play().catch((e) => {
            if (e.name !== "AbortError") {
              console.warn("Video play error:", e);
            }
          });
        };
        videoRef.current.onplay = () => {
          setCameraError("");
          setIsCameraReady(true);
        };
        videoRef.current.onplaying = () => {
          setCameraError("");
          setIsCameraReady(true);
        };
      }
    } catch (err) {
      if (err.name === "AbortError" || err.message?.includes("interrupted")) {
        // Harmless: play() request was interrupted by re-render or new load
        return;
      }
      console.error("Camera start error:", err);
      setCameraError(
        "Unable to access camera. Please allow camera permission and try again. (Camera works only on HTTPS or localhost.)"
      );
      setIsCameraReady(false);
    }
  };

  const capturePhoto = () => {
    resetError();
    setCameraError("");
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) {
      setError("Camera not ready. Please try again.");
      return;
    }
    const rawW = video.videoWidth;
    const rawH = video.videoHeight;
    if (!rawW || !rawH) {
      setError("Camera not ready. Please wait a moment and try again.");
      return;
    }

    // Scale down image to a max dimension of 800px for fast, reliable upload under 500KB
    const MAX_DIM = 800;
    let w = rawW;
    let h = rawH;
    if (w > MAX_DIM || h > MAX_DIM) {
      if (w > h) {
        h = Math.round((h * MAX_DIM) / w);
        w = MAX_DIM;
      } else {
        w = Math.round((w * MAX_DIM) / h);
        h = MAX_DIM;
      }
    }

    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(video, 0, 0, w, h);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
    setCapturedPreview(dataUrl);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          setError("Failed to capture photo. Please try again.");
          return;
        }
        const file = new File([blob], `age-verification-${Date.now()}.jpg`, {
          type: "image/jpeg",
        });
        setCapturedFile(file);
        stopCamera();
      },
      "image/jpeg",
      0.85
    );
  };

  const retakePhoto = async () => {
    resetError();
    setCapturedPreview("");
    setCapturedFile(null);
    await startCamera();
  };

  useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }
    if (stage === "OVER18_CAMERA" && !capturedPreview) {
      startCamera();
    } else {
      stopCamera();
    }
    return () => stopCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, stage, capturedPreview]);

  useEffect(() => {
    if (!open) return;
    if (isReverify) {
      setStage("OVER18_CAMERA");
      setAgeCategory("OVER_18");
      setCapturedPreview("");
      setCapturedFile(null);
      setError("");
      setCameraError("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const handleUnder18Click = () => {
    resetError();
    setAgeCategory("UNDER_18");
    setStage("UNDER18");
  };

  const handleOver18Click = () => {
    resetError();
    setAgeCategory("OVER_18");
    setCapturedPreview("");
    setCapturedFile(null);
    setStage("OVER18_CAMERA");
  };

  const handleUnder18Continue = () => {
    resetError();
    if (!guardianName.trim()) return setError("Please enter guardian name.");
    if (!guardianEmail.trim() || !emailOk) return setError("Please enter a valid guardian email.");
    if (isSameAsUserEmail) return setError("Guardian Email cannot be the same as the User Email. Please enter a different Guardian Email.");
    if (!guardianRelationship) return setError("Please select relationship.");
    if (!agreeGuardian) return setError("Please confirm guardian consent.");
    if (!agreeTerms) return setError("Please accept Terms & Privacy.");
    // 2705 FIX: User email already verified in Step 1 signup. Go directly to Guardian OTP.
    setStage("UNDER18_GUARDIAN_OTP");
  };

  const handleSendUserOtp = async () => {
    setUserOtpError("");
    setSendingUserOtp(true);
    try {
      // ✅ Use the dedicated age gate OTP endpoint (no registered-user check)
      await axios.post("/api/users/send-age-gate-otp", { email: userEmail });
      setUserOtpSent(true);
    } catch (err) {
      setUserOtpError("Failed to send OTP to your email. Please try again.");
    } finally {
      setSendingUserOtp(false);
    }
  };

  const handleVerifyUserOtp = async () => {
    setUserOtpError("");
    if (!userOtp) return setUserOtpError("Please enter the OTP.");
    setVerifyingUserOtp(true);
    try {
      const res = await axios.post("/api/users/verify-otp", {
        email: userEmail,
        otp: userOtp,
      });
      if (res.data.success) {
        setUserOtpError("");
        setStage("UNDER18_GUARDIAN_OTP");
      } else {
        setUserOtpError("Invalid OTP. Please try again.");
      }
    } catch (err) {
      setUserOtpError("OTP verification failed. Please try again.");
    } finally {
      setVerifyingUserOtp(false);
    }
  };

  const handleSendGuardianOtp = async () => {
    setGuardianOtpError("");
    setSendingGuardianOtp(true);
    try {
      // ✅ Use dedicated age gate OTP endpoint — guardian email is NOT a registered user
      await axios.post("/api/users/send-age-gate-otp", { email: guardianEmail.trim() });
      setGuardianOtpSent(true);
    } catch (err) {
      setGuardianOtpError("Failed to send OTP to guardian email. Please try again.");
    } finally {
      setSendingGuardianOtp(false);
    }
  };

  const handleVerifyGuardianOtp = async () => {
    setGuardianOtpError("");
    if (!guardianOtp) return setGuardianOtpError("Please enter the OTP.");
    setVerifyingGuardianOtp(true);
    try {
      const res = await axios.post("/api/users/verify-otp", {
        email: guardianEmail.trim(),
        otp: guardianOtp,
      });
      if (res.data.success) {
        setGuardianOtpError("");
        const payload = {
          ageCategory: "UNDER_18",
          ageGateCompleted: true,
          guardianConsentAccepted: true,
          guardianConsentAcceptedAt: new Date().toISOString(),
          guardianName: guardianName.trim(),
          guardianEmail: guardianEmail.trim(),
          guardianRelationship,
        };
        try {
          await onComplete?.(payload);
        } catch (saveErr) {
          const msg = saveErr?.response?.data?.message || saveErr?.message || "Failed to save consent. Please try again.";
          setError(msg);
        }
      } else {
        setGuardianOtpError("Invalid OTP. Please try again.");
      }
    } catch (err) {
      setGuardianOtpError("OTP verification failed. Please try again.");
    } finally {
      setVerifyingGuardianOtp(false);
    }
  };

  const handleOver18Continue = async () => {
    resetError();
    if (!capturedFile) {
      return setError("Please capture a photo to continue.");
    }
    const payload = {
      ageCategory: "OVER_18",
      ageGateCompleted: true,
      ageVerificationPhoto: capturedFile,
    };
    try {
      await onComplete?.(payload);
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || "Failed to save verification. Please try again.";
      setError(msg);
    }
  };

  const modalContent = (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-3 sm:p-4 bg-black/60 overflow-y-auto overflow-x-hidden backdrop-blur-sm">
      <div className="w-full max-w-lg bg-white rounded-2xl shadow-2xl flex flex-col max-h-[92vh] sm:max-h-[88vh] overflow-hidden my-auto mx-auto min-w-0 box-border border border-gray-100">
        <div className="p-4 sm:p-6 pb-3 sm:pb-4 border-b border-gray-100">
          <div className="mb-2">
            <h2 className="text-lg sm:text-xl font-bold text-gray-800 break-words">
              {stage === "AGE"
                ? "Age Confirmation"
                : stage === "UNDER18"
                  ? "Guardian Consent (Under 18)"
                  : stage === "UNDER18_USER_OTP"
                    ? "Verify Your Email"
                    : stage === "UNDER18_GUARDIAN_OTP"
                      ? "Verify Guardian Email"
                      : "Age Verification Selfie"}
            </h2>
            <p className="text-xs sm:text-sm text-gray-600 mt-1">
              {stage === "AGE"
                ? "Please confirm your age group to continue."
                : stage === "UNDER18"
                  ? "A parent/guardian must provide consent to proceed."
                  : stage === "UNDER18_USER_OTP"
                    ? "Enter the OTP sent to your email to verify your identity."
                    : stage === "UNDER18_GUARDIAN_OTP"
                      ? "Enter the OTP sent to the guardian's email to verify consent."
                      : "Please capture a clear selfie to continue."}
            </p>
          </div>
          {error && (
            <div className="p-3 rounded-lg bg-red-100 text-red-700 text-xs sm:text-sm border border-red-200">
              {error}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4 min-w-0">

          {/* AGE SELECTION */}
          {!isReverify && stage === "AGE" && (
            <div className="space-y-3">
              <button
                type="button"
                onClick={handleUnder18Click}
                disabled={saving}
                className="w-full bg-purple-600 text-white py-3 rounded-lg hover:bg-purple-700 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                Under 18
              </button>
              <button
                type="button"
                onClick={handleOver18Click}
                disabled={saving}
                className="w-full bg-gray-900 text-white py-3 rounded-lg hover:bg-black disabled:opacity-60 disabled:cursor-not-allowed"
              >
                Over 18
              </button>
            </div>
          )}

          {/* GUARDIAN CONSENT FORM */}
          {!isReverify && stage === "UNDER18" && (
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700">Guardian Full Name *</label>
                <input
                  type="text"
                  value={guardianName}
                  onChange={(e) => setGuardianName(e.target.value)}
                  className="mt-1 w-full px-3 py-2 border rounded-md border-gray-300"
                  placeholder="Enter guardian full name"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">Guardian Email *</label>
                <input
                  type="email"
                  value={guardianEmail}
                  onChange={(e) => setGuardianEmail(e.target.value)}
                  className="mt-1 w-full px-3 py-2 border rounded-md border-gray-300"
                  placeholder="Enter guardian email"
                />
                {guardianEmail && !emailOk && (
                  <p className="text-xs text-red-500 mt-1">Invalid email format.</p>
                )}
                {guardianEmail && emailOk && isSameAsUserEmail && (
                  <p className="text-xs text-red-500 mt-1">
                    Guardian Email cannot be the same as the User Email. Please enter a different Guardian Email.
                  </p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700">Relationship *</label>
                <ConsentSelect
                  value={guardianRelationship}
                  onChange={(val) => setGuardianRelationship(val)}
                  options={RELATIONSHIP_OPTIONS}
                  placeholder="Select Relationship"
                />
              </div>
              <div className="rounded-xl border border-purple-200 bg-purple-50 p-3 sm:p-4">
                <p className="text-xs sm:text-sm font-semibold text-purple-900">What you're consenting to</p>
                <ul className="mt-2 list-disc pl-4 text-xs sm:text-sm text-purple-900 space-y-1.5 leading-relaxed break-words">
                  {UNDER18_CONSENT_POINTS.map((point, idx) => (
                    <li key={idx}>{point}</li>
                  ))}
                </ul>
              </div>
              <div className="space-y-2.5 bg-gray-50 p-3 sm:p-4 rounded-xl border text-xs sm:text-sm">
                <label className="flex items-start gap-2.5 text-gray-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={agreeGuardian}
                    onChange={(e) => setAgreeGuardian(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded text-purple-600 focus:ring-purple-500"
                  />
                  <span className="leading-snug break-words">
                    I have read and agree to Terms of Service and Privacy Policy, including how personal
                    information is collected and used.
                  </span>
                </label>
                <label className="flex items-start gap-2.5 text-gray-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={agreeTerms}
                    onChange={(e) => setAgreeTerms(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 rounded text-purple-600 focus:ring-purple-500"
                  />
                  <span className="leading-snug break-words">I agree to the platform Terms & Privacy Policy.</span>
                </label>
              </div>
            </div>
          )}

          {/* STAGE: Verify User Email OTP */}
          {stage === "UNDER18_USER_OTP" && (
            <div className="space-y-4">
              <p className="text-sm text-gray-700">
                We need to verify your email: <strong>{userEmail}</strong>.
              </p>
              {!userOtpSent ? (
                <button
                  type="button"
                  disabled={sendingUserOtp}
                  onClick={handleSendUserOtp}
                  className="w-full py-3 rounded-lg bg-purple-600 text-white hover:bg-purple-700 disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {sendingUserOtp ? (
                    <>
                      <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                      <span>Sending OTP...</span>
                    </>
                  ) : (
                    "Send OTP to My Email"
                  )}
                </button>
              ) : (
                <>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={userOtp}
                    onChange={(e) => setUserOtp(String(e.target.value ?? "").replace(/\D/g, "").slice(0, 6))}
                    onPaste={(e) => {
                      e.preventDefault();
                      const cleaned = String(e.clipboardData?.getData("text") || "").replace(/\D/g, "").slice(0, 6);
                      if (cleaned) setUserOtp(cleaned);
                    }}
                    disabled={verifyingUserOtp}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md disabled:bg-gray-50 disabled:cursor-not-allowed"
                    placeholder="Enter OTP sent to your email"
                  />
                  {userOtpError && (
                    <p className="text-xs text-red-500">{userOtpError}</p>
                  )}
                  <button
                    type="button"
                    disabled={verifyingUserOtp || !userOtp}
                    onClick={handleVerifyUserOtp}
                    className="w-full py-3 rounded-lg bg-green-600 text-white hover:bg-green-700 disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {verifyingUserOtp ? (
                      <>
                        <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                        <span>Verifying...</span>
                      </>
                    ) : (
                      "Verify My Email OTP"
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={sendingUserOtp}
                    onClick={handleSendUserOtp}
                    className="text-sm text-blue-500 hover:underline"
                  >
                    {sendingUserOtp ? "Resending..." : "Resend OTP"}
                  </button>
                </>
              )}
            </div>
          )}

          {/* STAGE: Verify Guardian Email OTP */}
          {stage === "UNDER18_GUARDIAN_OTP" && (
            <div className="space-y-4">
              <p className="text-sm text-gray-700">
                We need to verify the guardian email: <strong>{guardianEmail}</strong>.
              </p>
              {!guardianOtpSent ? (
                <button
                  type="button"
                  disabled={sendingGuardianOtp}
                  onClick={handleSendGuardianOtp}
                  className="w-full py-3 rounded-lg bg-purple-600 text-white hover:bg-purple-700 disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                >
                  {sendingGuardianOtp ? (
                    <>
                      <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                      <span>Sending OTP...</span>
                    </>
                  ) : (
                    "Send OTP to Guardian Email"
                  )}
                </button>
              ) : (
                <>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={guardianOtp}
                    onChange={(e) => setGuardianOtp(String(e.target.value ?? "").replace(/\D/g, "").slice(0, 6))}
                    onPaste={(e) => {
                      e.preventDefault();
                      const cleaned = String(e.clipboardData?.getData("text") || "").replace(/\D/g, "").slice(0, 6);
                      if (cleaned) setGuardianOtp(cleaned);
                    }}
                    disabled={verifyingGuardianOtp}
                    className="w-full px-3 py-2 border border-gray-300 rounded-md disabled:bg-gray-50 disabled:cursor-not-allowed"
                    placeholder="Enter OTP sent to guardian email"
                  />
                  {guardianOtpError && (
                    <p className="text-xs text-red-500">{guardianOtpError}</p>
                  )}
                  <button
                    type="button"
                    disabled={verifyingGuardianOtp || !guardianOtp}
                    onClick={handleVerifyGuardianOtp}
                    className="w-full py-3 rounded-lg bg-green-600 text-white hover:bg-green-700 disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                  >
                    {verifyingGuardianOtp ? (
                      <>
                        <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                        <span>Verifying...</span>
                      </>
                    ) : (
                      "Verify Guardian Email OTP"
                    )}
                  </button>
                  <button
                    type="button"
                    disabled={sendingGuardianOtp}
                    onClick={handleSendGuardianOtp}
                    className="text-sm text-blue-500 hover:underline"
                  >
                    {sendingGuardianOtp ? "Resending..." : "Resend OTP"}
                  </button>
                </>
              )}
            </div>
          )}

          {/* OVER 18 CAMERA */}
          {stage === "OVER18_CAMERA" && (
            <div className="space-y-4">
              <p className="text-sm text-gray-700">
                Please take a clear selfie for age verification.
              </p>
              {cameraError && !isCameraReady && (
                <div className="p-3 rounded-md bg-yellow-100 text-yellow-800 text-sm border border-yellow-200">
                  {cameraError}
                </div>
              )}
              {!capturedPreview ? (
                <div className="w-full overflow-hidden rounded-lg border bg-black">
                  <video ref={videoRef} className="w-full h-auto" autoPlay playsInline muted />
                </div>
              ) : (
                <div className="w-full overflow-hidden rounded-lg border">
                  <img src={capturedPreview} alt="Captured selfie" className="w-full h-auto" />
                </div>
              )}
              <canvas ref={canvasRef} className="hidden" />
            </div>
          )}

          <input type="hidden" value={ageCategory} readOnly />
        </div>

        {/* FOOTER: Guardian Consent */}
        {stage === "UNDER18" && (
          <div className="p-4 sm:p-6 pt-3 sm:pt-4 border-t bg-gray-50/80">
            <div className="flex gap-2.5 sm:gap-3">
              <button
                type="button"
                disabled={saving}
                onClick={() => { resetError(); setStage("AGE"); setAgeCategory(""); }}
                className="w-full py-2.5 sm:py-3 rounded-lg border border-gray-300 text-sm sm:text-base font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-60 disabled:cursor-not-allowed transition"
              >
                Back
              </button>
              <button
                type="button"
                disabled={saving || !under18FieldsOk || !agreeGuardian || !agreeTerms}
                onClick={handleUnder18Continue}
                className="w-full py-2.5 sm:py-3 rounded-lg bg-purple-600 text-sm sm:text-base font-semibold text-white hover:bg-purple-700 disabled:opacity-60 disabled:cursor-not-allowed disabled:bg-gray-400 transition"
              >
                {saving ? "Saving..." : "Continue"}
              </button>
            </div>
          </div>
        )}

        {/* FOOTER: User OTP */}
        {stage === "UNDER18_USER_OTP" && (
          <div className="p-4 sm:p-6 pt-3 sm:pt-4 border-t bg-gray-50/80">
            <button
              type="button"
              disabled={verifyingUserOtp || sendingUserOtp}
              onClick={() => {
                resetError();
                setUserOtp("");
                setUserOtpSent(false);
                setUserOtpError("");
                setStage("UNDER18");
              }}
              className="w-full py-2.5 sm:py-3 rounded-lg border border-gray-300 text-sm sm:text-base font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-60 disabled:cursor-not-allowed transition"
            >
              Back
            </button>
          </div>
        )}

        {/* FOOTER: Guardian OTP */}
        {stage === "UNDER18_GUARDIAN_OTP" && (
          <div className="p-4 sm:p-6 pt-3 sm:pt-4 border-t bg-gray-50/80">
            <button
              type="button"
              disabled={verifyingGuardianOtp || sendingGuardianOtp}
              onClick={() => {
                resetError();
                setGuardianOtp("");
                setGuardianOtpSent(false);
                setGuardianOtpError("");
                setUserOtp("");
                setUserOtpSent(false);
                // 2705 FIX: Go back to guardian form, not user OTP (user OTP step is skipped)
                setStage("UNDER18");
              }}
              className="w-full py-2.5 sm:py-3 rounded-lg border border-gray-300 text-sm sm:text-base font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-60 disabled:cursor-not-allowed transition"
            >
              Back
            </button>
          </div>
        )}

        {/* FOOTER: Over 18 Camera */}
        {stage === "OVER18_CAMERA" && (
          <div className="p-4 sm:p-6 pt-3 sm:pt-4 border-t bg-gray-50/80">
            <div className="flex gap-2.5 sm:gap-3">
              {isReverify ? (
                onClose ? (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => onClose()}
                    className="w-full py-2.5 sm:py-3 rounded-lg border border-gray-300 text-sm sm:text-base font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-60 disabled:cursor-not-allowed transition"
                  >
                    Close
                  </button>
                ) : null
              ) : (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => {
                    resetError();
                    stopCamera();
                    setCapturedPreview("");
                    setCapturedFile(null);
                    setStage("AGE");
                    setAgeCategory("");
                  }}
                  className="w-full py-2.5 sm:py-3 rounded-lg border border-gray-300 text-sm sm:text-base font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-60 disabled:cursor-not-allowed transition"
                >
                  Back
                </button>
              )}
              {!capturedPreview ? (
                <button
                  type="button"
                  disabled={saving || !isCameraReady}
                  onClick={capturePhoto}
                  className="w-full py-2.5 sm:py-3 rounded-lg bg-purple-600 text-white hover:bg-purple-700 disabled:opacity-60 disabled:cursor-not-allowed disabled:bg-gray-400 font-semibold text-sm sm:text-base transition"
                >
                  Capture
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={retakePhoto}
                    className="w-full py-2.5 sm:py-3 rounded-lg border border-gray-300 text-sm sm:text-base font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-60 disabled:cursor-not-allowed transition"
                  >
                    Retake
                  </button>
                  <button
                    type="button"
                    disabled={saving || !capturedFile}
                    onClick={handleOver18Continue}
                    className="w-full py-2.5 sm:py-3 rounded-lg bg-purple-600 text-white hover:bg-purple-700 disabled:opacity-60 disabled:cursor-not-allowed disabled:bg-gray-400 font-semibold text-sm sm:text-base transition"
                  >
                    {saving ? "Saving..." : "Continue"}
                  </button>
                </>
              )}
            </div>
          </div>
        )}

      </div>
    </div>
  );

  if (typeof document !== "undefined") {
    return createPortal(modalContent, document.body);
  }
  return modalContent;
};

export default UserAgeGateConsent;