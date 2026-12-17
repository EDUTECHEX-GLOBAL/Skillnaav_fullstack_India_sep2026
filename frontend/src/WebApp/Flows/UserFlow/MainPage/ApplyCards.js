import React, { useEffect, useRef, useState } from "react";
import axios from "../../../../api/axiosInstance";
import {
  FaChevronDown,
  FaRupeeSign,
  FaHeadset,
  FaMapMarkerAlt,
  FaTrash,
  FaArrowLeft,
  FaGraduationCap,
} from "react-icons/fa";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faClock } from "@fortawesome/free-solid-svg-icons";
import { format } from "date-fns";
import { toast } from "react-toastify";
import SkillAnalysis from "./EdutechexAnalysis";
import ProctoredAssessment from "./AssessmentModal";
import InternshipDoubtModal from "./InternshipDoubtModal";

const MAX_LIMITS = {
  Free: { applications: 5, saves: 3 },
  Freemium: { applications: 5, saves: 3 },
  "Premium Basic": { applications: 25, saves: 25 },
  "Premium Plus": { applications: Infinity, saves: Infinity },
};

const parseStoredJson = (...keys) => {
  for (const key of keys) {
    try {
      const value = localStorage.getItem(key);
      if (value) return JSON.parse(value);
    } catch {
      // Continue to the next storage key.
    }
  }
  return null;
};

const getUserToken = () => {
  const token = localStorage.getItem("userToken");
  if (!token) return null;
  try {
    return JSON.parse(token);
  } catch {
    return token;
  }
};

const ApplyCards = ({ job, onBack, initialOpenDoubt = false }) => {
  const [isApplied, setIsApplied] = useState(false);
  const [resume, setResume] = useState(null);
  const [isUploading, setIsUploading] = useState(false);
  const [, setApplicationCount] = useState(0);
  const [showLimitPopup, setShowLimitPopup] = useState(false);
  const [showResumePopup, setShowResumePopup] = useState(false);
  const [showSkillAnalysis, setShowSkillAnalysis] = useState(false);
  const [planType, setPlanType] = useState("Free");
  const [schoolAdminId, setSchoolAdminId] = useState(null);
  const [loadingAssessment, setLoadingAssessment] = useState(false);
  const [assessment, setAssessment] = useState(null);
  const [assessmentSubmission, setAssessmentSubmission] = useState(null);
  const [showAssessmentModal, setShowAssessmentModal] = useState(false);
  const [showAssessmentRequiredPopup, setShowAssessmentRequiredPopup] = useState(false);
  const [assessmentPopupConfig, setAssessmentPopupConfig] = useState({
    title: "Assessment Required",
    message: "Please complete the assessment before applying for this stipend internship.",
    actionText: "Take Assessment",
  });
  const [existingResumes, setExistingResumes] = useState([]);
  const [selectedResumeUrl, setSelectedResumeUrl] = useState(null);
  const [showResumeDropdown, setShowResumeDropdown] = useState(false);
  const [showDoubtModal, setShowDoubtModal] = useState(Boolean(initialOpenDoubt));

  useEffect(() => {
    if (initialOpenDoubt) {
      setShowDoubtModal(true);
    }
  }, [initialOpenDoubt]);
  const [resumeToDelete, setResumeToDelete] = useState(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    const fetchApplicationData = async () => {
      const userInfo = parseStoredJson("studentInfo", "userInfo");
      const studentId = userInfo?._id;
      const token = getUserToken();
      setSchoolAdminId(userInfo?.schoolAdminId || userInfo?.schoolAdmin || null);

      if (!studentId) return;

      try {
        let freshPlan = userInfo?.planType || "Free";
        if (token) {
          try {
            const { data: profileData } = await axios.get("/api/users/profile", {
              headers: { Authorization: `Bearer ${token}` },
            });
            freshPlan = profileData.planType || freshPlan;
            localStorage.setItem("studentInfo", JSON.stringify({ ...userInfo, planType: freshPlan }));
          } catch {
            // Fall back to the locally stored plan type.
          }
        }
        setPlanType(freshPlan);

        const { data: appliedData } = await axios.get(`/api/applications/check-applied/${studentId}/${job._id}`);
        setIsApplied(appliedData.isApplied);

        const { data: countData } = await axios.get(`/api/applications/count/${studentId}`);
        setApplicationCount(countData.count);
      } catch (error) {
        console.error("Error fetching application data:", error);
      }
    };

    fetchApplicationData();
  }, [job._id]);

  useEffect(() => {
    const fetchResumes = async () => {
      const userInfo = parseStoredJson("studentInfo", "userInfo");
      const studentId = userInfo?._id;
      if (!studentId) return;

      try {
        const res = await axios.get(`/api/resumes/user/${studentId}`);
        setExistingResumes(res.data.resumes || []);
      } catch (error) {
        console.error("Error fetching resumes", error);
      }
    };

    fetchResumes();
  }, []);

  useEffect(() => {
    let isCancelled = false;

    const fetchAssessmentAndSubmission = async () => {
      setAssessment(null);
      setAssessmentSubmission(null);

      const userInfo = parseStoredJson("studentInfo", "userInfo");
      const studentId = userInfo?._id;
      if (!studentId || !job?._id) return;

      try {
        const { data } = await axios.get(`/api/assessments/${studentId}/${job._id}`);
        if (isCancelled) return;

        if (data?.assessment) {
          setAssessment(data.assessment);
          try {
            const subRes = await axios.get(
              `/api/assessments/submission/${studentId}/${data.assessment._id}`
            );
            if (!isCancelled && subRes.data?.submission) {
              setAssessmentSubmission(subRes.data.submission);
            }
          } catch (subErr) {
            if (subErr.response?.status !== 404) {
              console.error("Error fetching assessment submission:", subErr);
            }
          }
        }
      } catch (error) {
        if (error.response?.status !== 404) {
          console.error("Error fetching existing assessment:", error);
        }
      }
    };

    fetchAssessmentAndSubmission();
    return () => {
      isCancelled = true;
    };
  }, [job._id]);

  useEffect(() => {
    const handleAssessmentCompleted = async (event) => {
      const detail = event?.detail;
      if (detail?.submission) {
        if (!detail.assessmentId || !assessment?._id || detail.assessmentId === assessment._id) {
          setAssessmentSubmission(detail.submission);
        }
        return;
      }

      const userInfo = parseStoredJson("studentInfo", "userInfo");
      const studentId = userInfo?._id;
      if (!studentId || !assessment?._id) return;

      try {
        const { data } = await axios.get(
          `/api/assessments/submission/${studentId}/${assessment._id}`
        );
        if (data?.submission) {
          setAssessmentSubmission(data.submission);
        }
      } catch (err) {
        if (err.response?.status !== 404) {
          console.error("Error refreshing assessment submission:", err);
        }
      }
    };

    window.addEventListener("assessmentCompleted", handleAssessmentCompleted);
    return () => window.removeEventListener("assessmentCompleted", handleAssessmentCompleted);
  }, [assessment?._id]);

  const handleFileChange = (event) => {
    const file = event.target.files[0];
    if (!file) return;

    const allowedTypes = [
      "application/pdf",
      "application/msword",
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ];

    if (!allowedTypes.includes(file.type)) return toast.error("Only PDF, DOC and DOCX files are allowed.");
    if (file.size > 5 * 1024 * 1024) return toast.error("File size should not exceed 5MB.");

    setResume(file);
    setSelectedResumeUrl(null);
  };

  const handleStartAssessmentFromPopup = async () => {
    setShowAssessmentRequiredPopup(false);
    if (assessment) {
      setShowAssessmentModal(true);
    } else {
      const generated = await handleGenerateAssessment();
      if (generated) setShowAssessmentModal(true);
    }
  };

  const handleApply = async () => {
    if (isApplied) return;

    const userInfo = parseStoredJson("studentInfo", "userInfo");
    const studentId = userInfo?._id;
    const token = getUserToken();

    if (!studentId || !token) {
      toast.error("Session expired. Please log in again.");
      return;
    }

    if (job.internshipType === "STIPEND") {
      const isPremiumWaiver = planType === "Premium Plus" || planType === "Premium Basic";

      if (!isPremiumWaiver) {
        let studentAssessment = assessment;

        if (!studentAssessment) {
          try {
            const { data } = await axios.get(`/api/assessments/${studentId}/${job._id}`, {
              headers: { Authorization: `Bearer ${token}` },
            });
            studentAssessment = data.assessment;
            if (studentAssessment) setAssessment(studentAssessment);
          } catch (error) {
            if (error.response?.status !== 404) console.error("Error fetching assessment:", error);
          }
        }

        if (!studentAssessment) {
          setAssessmentPopupConfig({
            title: "Assessment Required",
            message: "Please complete the assessment before applying for this stipend internship.",
            actionText: "Take Assessment",
          });
          setShowAssessmentRequiredPopup(true);
          return;
        }

        let submission = null;
        try {
          const { data } = await axios.get(
            `/api/assessments/submission/${studentId}/${studentAssessment._id}`,
            {
              headers: { Authorization: `Bearer ${token}` },
            }
          );
          submission = data.submission;
          if (submission) setAssessmentSubmission(submission);
        } catch {
          submission = null;
        }

        if (!submission) {
          setAssessmentPopupConfig({
            title: "Assessment Incomplete",
            message: "You have an assessment pending. Please complete the assessment before applying for this internship.",
            actionText: "Complete Assessment",
          });
          setShowAssessmentRequiredPopup(true);
          return;
        }

        if (job.passingScore && submission.score < job.passingScore) {
          setAssessmentPopupConfig({
            title: "Assessment Not Cleared",
            message: `You scored ${submission.score}%. A passing score of at least ${job.passingScore}% is required to apply. Please retake the assessment.`,
            actionText: "Retake Assessment",
          });
          setShowAssessmentRequiredPopup(true);
          return;
        }
      }
    }

    if (!resume && !selectedResumeUrl) {
      setShowResumePopup(true);
      return;
    }

    try {
      const { data: countData } = await axios.get(`/api/applications/count/${studentId}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      const maxApps = MAX_LIMITS[planType]?.applications || 5;
      if (countData.count >= maxApps) {
        setShowLimitPopup(true);
        return;
      }
    } catch (error) {
      console.error("Error checking application count:", error);
      return;
    }

    setIsUploading(true);
    try {
      const formData = new FormData();
      formData.append("studentId", studentId);
      formData.append("internshipId", job._id);
      if (resume) formData.append("resume", resume);
      if (selectedResumeUrl) formData.append("resumeUrl", selectedResumeUrl);
      if (schoolAdminId) formData.append("schoolAdminId", schoolAdminId);

      const res = await axios.post("/api/applications/apply", formData, {
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "multipart/form-data",
        },
      });

      if (res.status === 201) {
        setIsApplied(true);
        const { data } = await axios.get(`/api/applications/count/${studentId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        setApplicationCount(data.count);
      }
    } catch (error) {
      const { status, data } = error.response || {};
      if (status === 403 || data?.message?.includes("already applied")) {
        toast.error("Please login to apply");
      } else {
        toast.error(data?.message || "Something went wrong.");
      }
    } finally {
      setIsUploading(false);
    }
  };

  const handleSkillAnalysis = () => {
    if (!job?.jobDescription || !job?.qualifications?.length) {
      toast.error("Job details are incomplete for skill analysis.");
      return;
    }
    setShowSkillAnalysis(true);
  };

  const handleGenerateAssessment = async () => {
    const userInfo = parseStoredJson("studentInfo", "userInfo");
    const studentId = userInfo?._id;
    if (!studentId) {
      toast.error("Please log in first.");
      return null;
    }

    if (assessment) {
      return assessment;
    }

    setLoadingAssessment(true);
    try {
      const response = await axios.post("/api/assessments/generate", {
        internshipId: job._id,
        studentId,
      });
      const generated = response.data.assessment;
      setAssessment(generated);
      toast.success("AI Assessment generated successfully!");
      return generated;
    } catch (error) {
      console.error("Failed to fetch assessment:", error);
      const serverMsg = error?.response?.data?.message || "Failed to generate assessment. Please try again later.";
      toast.error(serverMsg);
      return null;
    } finally {
      setLoadingAssessment(false);
    }
  };

  const handleDeleteResume = async (resumeId) => {
    const deletedResume = existingResumes.find((item) => item._id === resumeId);
    try {
      await axios.delete(`/api/resumes/${resumeId}`);
      setExistingResumes((prev) => prev.filter((item) => item._id !== resumeId));
      if (deletedResume?.fileUrl === selectedResumeUrl) setSelectedResumeUrl(null);
      toast.success("Resume deleted successfully");
    } catch (error) {
      console.error(error);
      toast.error("Failed to delete resume");
    } finally {
      setResumeToDelete(null);
    }
  };

  const maxAppsDisplay = MAX_LIMITS[planType]?.applications || 5;
  const selectedResumeName =
    existingResumes.find((item) => item.fileUrl === selectedResumeUrl)?.fileName || "No resume selected";

  return (
    <div className="relative bg-white rounded-lg shadow-lg w-full max-w-full mx-auto p-4 sm:p-6 lg:p-8 xl:p-12 overflow-hidden pb-24 sm:pb-12 break-words">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-100 hover:bg-purple-50 text-slate-700 hover:text-purple-700 font-semibold text-sm sm:text-base transition-all duration-200 border border-slate-200/80 hover:border-purple-200 shadow-xs group mb-5 cursor-pointer"
        aria-label="Go back"
      >
        <FaArrowLeft className="text-xs sm:text-sm group-hover:-translate-x-1 transition-transform duration-200" />
        <span>Back</span>
      </button>

      <div className="flex flex-col md:flex-row items-start justify-between mb-4 w-full min-w-0">
        <div className="flex items-start mb-4 md:mb-0 w-full min-w-0">
          {job.imgUrl && (
            <img src={job.imgUrl} alt="company-logo" className="rounded-full w-12 h-12 mr-4 shrink-0 object-cover" />
          )}
          <div className="flex-1 min-w-0">
            <h2 className="text-xl md:text-2xl font-semibold text-gray-800 break-words [overflow-wrap:anywhere]">{job.jobTitle}</h2>
            <p className="text-gray-500 break-words [overflow-wrap:anywhere]">{job.companyName}</p>
            <p className="text-gray-400 text-sm mt-1 break-all">ID: {job._id}</p>

            <div className="text-gray-500 mt-2 text-sm md:text-base flex items-center">
              <FaMapMarkerAlt className="mr-2 shrink-0" />
              <p className="break-words [overflow-wrap:anywhere]">{job.location || "Location not specified"}</p>
            </div>

            <div className="flex items-center text-gray-500 mt-2 text-sm md:text-base">
              <p className="flex items-center break-words [overflow-wrap:anywhere]">
                <FontAwesomeIcon icon={faClock} className="mr-2 shrink-0" />
                {isNaN(Date.parse(job.startDate)) ? (job.startDate || "Date unknown") : format(new Date(job.startDate), "dd MMM yyyy")} -{" "}
                {(job.endDateOrDuration || job.duration) ? (isNaN(Date.parse(job.endDateOrDuration || job.duration)) ? (job.endDateOrDuration || job.duration) : format(new Date(job.endDateOrDuration || job.duration), "dd MMM yyyy")) : "-"}
              </p>
            </div>

            <div className="flex items-center text-gray-500 mt-2 text-sm md:text-base">
              <FaRupeeSign className="mr-2 shrink-0" />
              <p className="break-words [overflow-wrap:anywhere]">
                {job.compensationDetails?.pdfExtractedCompensation
                  ? job.compensationDetails.pdfExtractedCompensation
                  : job.internshipType === "STIPEND"
                  ? `${String(job.compensationDetails?.amount || "—").replace(/^[₹$€£\s]+/, "")}${
                      job.compensationDetails?.currency && job.compensationDetails.currency !== "INR" && job.compensationDetails.currency !== "₹" ? ` ${job.compensationDetails.currency}` : ""
                    }${
                      job.compensationDetails?.frequency ? ` per ${job.compensationDetails.frequency.toLowerCase().replace(/_/g, " ")}` : ""
                    }`.trim()
                  : job.internshipType === "FREE"
                  ? "Unpaid / Free"
                  : job.internshipType === "PAID"
                  ? `Student Pays: ${String(job.compensationDetails?.amount || "—").replace(/^[₹$€£\s]+/, "")}${job.compensationDetails?.currency && job.compensationDetails?.currency !== "INR" && job.compensationDetails?.currency !== "₹" ? ` ${job.compensationDetails.currency}` : ""}`.trim()
                  : "N/A"}
              </p>
            </div>

            <div className="mt-4">
              {existingResumes.length > 0 && (
                <div className="mb-3">
                  <p className="text-sm font-semibold text-gray-700 mb-1">Select Existing Resume</p>
                  <div className="relative w-full">
                    <button
                      type="button"
                      disabled={isApplied}
                      onClick={() => setShowResumeDropdown((prev) => !prev)}
                      className={`w-full border rounded-md px-4 py-2 flex justify-between items-center bg-white ${
                        isApplied ? "cursor-not-allowed bg-gray-100" : ""
                      }`}
                    >
                      <span>{selectedResumeUrl ? selectedResumeName : "-- Choose Resume --"}</span>
                      <FaChevronDown />
                    </button>

                    {showResumeDropdown && !isApplied && (
                      <div className="absolute z-50 w-full bg-white border rounded-md shadow-lg mt-1 max-h-60 overflow-y-auto">
                        {existingResumes.map((item) => (
                          <div
                            key={item._id}
                            className="flex items-center justify-between px-4 py-2 hover:bg-gray-100 cursor-pointer"
                          >
                            <span
                              className="flex-1 truncate"
                              onClick={() => {
                                setSelectedResumeUrl(item.fileUrl);
                                setResume(null);
                                setShowResumeDropdown(false);
                              }}
                            >
                              {item.fileName}
                            </span>
                            <button
                              type="button"
                              className="text-red-500 hover:text-red-700 ml-3"
                              onClick={(event) => {
                                event.stopPropagation();
                                setResumeToDelete(item._id);
                              }}
                            >
                              <FaTrash />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {selectedResumeUrl && (
                    <button
                      type="button"
                      onClick={() => setSelectedResumeUrl(null)}
                      className="text-red-500 text-sm hover:underline mt-2"
                    >
                      Clear selected resume
                    </button>
                  )}
                </div>
              )}

              <p className="text-sm text-gray-500 mt-1">{existingResumes.length}/5 resumes used</p>
              {existingResumes.length >= 5 && (
                <p className="text-red-500 text-sm mt-1">Maximum 5 resumes allowed. Delete one to upload another.</p>
              )}

              {/* Small compact file upload box with choose file aligned to the left */}
              <div className="mt-3">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.doc,.docx"
                  disabled={isApplied || existingResumes.length >= 5 || Boolean(selectedResumeUrl)}
                  onChange={handleFileChange}
                  className="hidden"
                />

                <div
                  onClick={() => {
                    if (!isApplied && existingResumes.length < 5 && !selectedResumeUrl) {
                      fileInputRef.current?.click();
                    }
                  }}
                  className={`w-full max-w-xl h-11 px-3 border border-gray-300 rounded-md bg-white flex items-center justify-start gap-3 transition-colors ${
                    isApplied || existingResumes.length >= 5 || selectedResumeUrl
                      ? "bg-gray-50 opacity-60 cursor-not-allowed"
                      : "cursor-pointer hover:border-gray-400"
                  }`}
                >
                  <button
                    type="button"
                    disabled={isApplied || existingResumes.length >= 5 || Boolean(selectedResumeUrl)}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!isApplied && existingResumes.length < 5 && !selectedResumeUrl) {
                        fileInputRef.current?.click();
                      }
                    }}
                    className={`px-3 py-1 text-xs sm:text-sm font-medium rounded border transition-colors ${
                      isApplied || existingResumes.length >= 5 || selectedResumeUrl
                        ? "bg-gray-100 text-gray-400 border-gray-300 cursor-not-allowed"
                        : "bg-gray-100 hover:bg-gray-200 text-gray-700 border-gray-300 cursor-pointer"
                    }`}
                  >
                    Choose File
                  </button>

                  <span className="text-xs sm:text-sm text-gray-500 truncate max-w-[200px] sm:max-w-xs">
                    {resume ? (
                      <span className="text-gray-800 font-medium">{resume.name}</span>
                    ) : (
                      "No file chosen"
                    )}
                  </span>

                  {resume && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setResume(null);
                        if (fileInputRef.current) fileInputRef.current.value = "";
                      }}
                      className="text-xs text-red-500 hover:text-red-700 hover:underline ml-1"
                    >
                      Remove
                    </button>
                  )}
                </div>

                {selectedResumeUrl && (
                  <p className="text-gray-500 text-xs mt-1.5">
                    File upload disabled because a saved resume is selected.
                  </p>
                )}
              </div>

              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 mt-4">
                <p className="text-sm font-semibold text-gray-700">Resume that will be submitted</p>
                <p className="text-blue-700 mt-1 font-medium">
                  {resume?.name || (selectedResumeUrl ? selectedResumeName : "No resume selected")}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-3 mt-4">
              {job.applicationOpen ? (
                <button
                  onClick={handleApply}
                  disabled={isApplied || isUploading}
                  className={`text-white px-4 py-2 rounded-full font-semibold ${
                    isApplied ? "bg-green-500" : "bg-purple-500 hover:bg-purple-600"
                  }`}
                >
                  {isApplied ? "Applied" : isUploading ? "Uploading..." : "Apply now"}
                </button>
              ) : (
                <div className="text-red-600 font-semibold p-2 border border-red-400 rounded">
                  Applications are currently closed for this internship.
                </div>
              )}

              <button onClick={handleSkillAnalysis} className="text-white bg-blue-500 hover:bg-blue-600 px-4 py-2 rounded-full font-semibold">
                Skill Analysis
              </button>

              {job.internshipType === "STIPEND" && (
                <button
                  type="button"
                  onClick={async () => {
                    if (assessment) {
                      setShowAssessmentModal(true);
                    } else {
                      const generated = await handleGenerateAssessment();
                      if (generated) setShowAssessmentModal(true);
                    }
                  }}
                  disabled={loadingAssessment}
                  className={`px-4 py-2 rounded-full font-semibold ${
                    assessmentSubmission
                      ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                      : assessment
                      ? "bg-green-500 hover:bg-green-600 text-white"
                      : "bg-orange-500 hover:bg-orange-600 text-white"
                  }`}
                >
                  {loadingAssessment
                    ? "Generating..."
                    : assessmentSubmission
                    ? "Assessment Completed"
                    : assessment
                    ? "Take Assessment"
                    : "Generate Assessment"}
                </button>
              )}

              <button
                onClick={() => {
                  const userInfo = parseStoredJson("studentInfo", "userInfo");
                  if (!userInfo?._id) {
                    toast.error("Please log in to ask a doubt about this internship.");
                    return;
                  }
                  setShowDoubtModal(true);
                }}
                className="flex items-center gap-2 text-white px-4 py-2 rounded-full font-semibold transition-all bg-rose-500 hover:bg-rose-600 shadow-sm hover:shadow-md cursor-pointer"
                title="Ask a doubt or message the partner regarding this internship"
              >
                <FaHeadset className="text-sm" />
                <span>Ask a Doubt</span>
              </button>
            </div>
          </div>
        </div>

        {showResumePopup && (
          <div className="fixed inset-0 flex items-center justify-center bg-black bg-opacity-50 z-50">
            <div className="bg-white p-6 rounded-lg shadow-lg text-center">
              <h2 className="text-xl font-semibold mb-2">Resume Required</h2>
              <p className="text-gray-600">Please upload or select your resume before applying.</p>
              <button onClick={() => setShowResumePopup(false)} className="mt-4 px-4 py-2 bg-red-500 text-white rounded-lg hover:bg-red-600">
                Close
              </button>
            </div>
          </div>
        )}

        {showAssessmentRequiredPopup && (
          <div className="fixed inset-0 flex items-center justify-center bg-black bg-opacity-50 z-50 p-4">
            <div className="bg-white rounded-2xl shadow-2xl p-6 sm:p-7 max-w-sm w-full text-center border border-gray-100 flex flex-col items-center">
              <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-4 shadow-sm bg-orange-50 text-orange-500 border border-orange-100">
                <FaGraduationCap className="text-2xl" />
              </div>
              <h2 className="text-xl font-bold text-gray-800 mb-2">
                {assessmentPopupConfig.title}
              </h2>
              <p className="text-sm text-gray-600 mb-6 leading-relaxed">
                {assessmentPopupConfig.message}
              </p>
              <div className="flex flex-col gap-2.5 w-full">
                <button
                  type="button"
                  onClick={handleStartAssessmentFromPopup}
                  className="w-full py-2.5 px-4 rounded-xl bg-orange-500 hover:bg-orange-600 text-white font-semibold text-sm shadow-md transition-all cursor-pointer"
                >
                  {assessmentPopupConfig.actionText}
                </button>
                <button
                  type="button"
                  onClick={() => setShowAssessmentRequiredPopup(false)}
                  className="w-full py-2 px-4 rounded-xl border border-gray-200 text-gray-600 hover:bg-gray-50 font-medium text-sm transition-all cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {showLimitPopup && (
          <div className="fixed inset-0 flex items-center justify-center bg-black bg-opacity-50 z-50">
            <div className="bg-white p-6 rounded-lg shadow-lg max-w-sm text-center">
              <h2 className="text-xl font-semibold text-gray-800">Application Limit Reached</h2>
              <p className="text-gray-600 mt-2">
                You have reached the maximum of {maxAppsDisplay === Infinity ? "unlimited" : maxAppsDisplay} applications allowed under your plan ({planType}).
              </p>
              <p className="text-gray-600 mt-1">Upgrade your plan to apply for more internships.</p>
              <button className="bg-purple-500 text-white px-4 py-2 rounded-md mt-4 hover:bg-purple-600" onClick={() => setShowLimitPopup(false)}>
                Close
              </button>
            </div>
          </div>
        )}

        {resumeToDelete && (
          <div className="fixed inset-0 flex items-center justify-center bg-black bg-opacity-50 z-50">
            <div className="bg-white p-6 rounded-lg shadow-lg max-w-sm w-full text-center">
              <h2 className="text-xl font-semibold text-gray-800">Delete Resume</h2>
              <p className="text-gray-600 mt-2 mb-6">
                Are you sure you want to delete this resume? This action cannot be undone.
              </p>
              <div className="flex justify-center gap-4">
                <button
                  className="px-4 py-2 border border-gray-300 text-gray-700 rounded hover:bg-gray-100"
                  onClick={() => setResumeToDelete(null)}
                >
                  Cancel
                </button>
                <button
                  className="px-4 py-2 bg-red-600 text-white rounded hover:bg-red-700"
                  onClick={() => handleDeleteResume(resumeToDelete)}
                >
                  Confirm Delete
                </button>
              </div>
            </div>
          </div>
        )}

        {showSkillAnalysis && (
          <div className="fixed inset-0 flex items-center justify-center bg-black bg-opacity-50 z-50 p-0 sm:p-4">
            <div className="bg-white rounded-none sm:rounded-2xl shadow-2xl max-w-3xl w-full h-full sm:h-[85vh] sm:max-h-[720px] overflow-hidden flex flex-col">
              <SkillAnalysis job={job} onClose={() => setShowSkillAnalysis(false)} />
            </div>
          </div>
        )}

      </div>

      <hr className="my-4" />

      <div className="mb-6 w-full min-w-0">
        <h3 className="text-lg md:text-xl font-semibold text-gray-800 mb-2">About the job</h3>
        <p
          className="text-gray-600 leading-relaxed whitespace-pre-wrap w-full max-w-full"
          style={{ wordBreak: "break-all", overflowWrap: "anywhere" }}
        >
          {job.jobDescription || "No description available"}
        </p>
      </div>

      <div className="w-full min-w-0">
        <h3 className="text-lg md:text-xl font-semibold text-gray-800 mb-2">Skills required</h3>
        <div className="flex flex-wrap gap-2 max-w-full">
          {(job.qualifications || []).map((qualification, index) => (
            <span
              key={index}
              className="text-sm bg-gray-200 text-gray-800 py-1 px-3 rounded-full max-w-full"
              style={{ wordBreak: "break-all", overflowWrap: "anywhere" }}
            >
              {qualification}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-6 w-full min-w-0">
        <h3 className="text-lg md:text-xl font-semibold text-gray-800 mb-2">Contact Information</h3>
        <div
          className="bg-gray-50 border border-gray-200 rounded-lg p-3 md:p-4 text-sm md:text-base text-gray-700 space-y-3 w-full max-w-full overflow-hidden"
          style={{
            wordBreak: "break-all",
            overflowWrap: "anywhere",
            boxSizing: "border-box",
          }}
        >
          {typeof job.contactInfo === "string" ? (
            <div
              className="text-gray-700 whitespace-pre-wrap"
              style={{ wordBreak: "break-all", overflowWrap: "anywhere", maxWidth: "100%" }}
            >
              {job.contactInfo}
            </div>
          ) : (
            <>
              {job.contactInfo?.name && (
                <div className="w-full min-w-0" style={{ wordBreak: "break-all", overflowWrap: "anywhere" }}>
                  <span className="font-semibold text-gray-900 block sm:inline sm:mr-2">Name:</span>
                  <span
                    className="text-gray-800 whitespace-pre-wrap"
                    style={{ wordBreak: "break-all", overflowWrap: "anywhere", maxWidth: "100%" }}
                  >
                    {job.contactInfo.name}
                  </span>
                </div>
              )}
              {job.contactInfo?.email && (
                <div className="w-full min-w-0" style={{ wordBreak: "break-all", overflowWrap: "anywhere" }}>
                  <span className="font-semibold text-gray-900 block sm:inline sm:mr-2">Email:</span>
                  <a
                    href={`mailto:${job.contactInfo.email}`}
                    className="text-blue-600 hover:underline"
                    style={{ wordBreak: "break-all", overflowWrap: "anywhere", maxWidth: "100%" }}
                  >
                    {job.contactInfo.email}
                  </a>
                </div>
              )}
              {job.contactInfo?.phone && (
                <div className="w-full min-w-0" style={{ wordBreak: "break-all", overflowWrap: "anywhere" }}>
                  <span className="font-semibold text-gray-900 block sm:inline sm:mr-2">Phone:</span>
                  <a
                    href={`tel:${job.contactInfo.phone}`}
                    className="text-blue-600 hover:underline"
                    style={{ wordBreak: "break-all", overflowWrap: "anywhere", maxWidth: "100%" }}
                  >
                    {job.contactInfo.phone}
                  </a>
                </div>
              )}
              {!job.contactInfo?.name && !job.contactInfo?.email && !job.contactInfo?.phone && (
                <span className="text-gray-500">Not provided</span>
              )}
            </>
          )}
        </div>
      </div>

      {showAssessmentModal && assessment && (
        <ProctoredAssessment
          assessment={assessment}
          studentId={parseStoredJson("studentInfo", "userInfo")?._id}
          onClose={() => setShowAssessmentModal(false)}
          onCompleted={(completedSubmission) => {
            if (completedSubmission) setAssessmentSubmission(completedSubmission);
          }}
        />
      )}

      <InternshipDoubtModal
        isOpen={showDoubtModal}
        onClose={() => setShowDoubtModal(false)}
        internship={job}
        studentInfo={parseStoredJson("studentInfo", "userInfo")}
      />
    </div>
  );
};

export default ApplyCards;
