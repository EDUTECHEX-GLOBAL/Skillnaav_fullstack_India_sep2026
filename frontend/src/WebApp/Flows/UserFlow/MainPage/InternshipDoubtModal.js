import React, { useState, useEffect, useRef, useCallback } from "react";
import axios from "../../../../api/axiosInstance";
import { FaTimes, FaPaperPlane, FaBuilding, FaUserGraduate, FaShieldAlt, FaSchool } from "react-icons/fa";
import { toast } from "react-toastify";

const InternshipDoubtModal = ({ isOpen, onClose, internship, studentInfo }) => {
  const [messages, setMessages] = useState([]);
  const [inputText, setInputText] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [queryId, setQueryId] = useState(null);
  const messagesEndRef = useRef(null);

  const studentId = studentInfo?._id || studentInfo?.id;
  const studentName = studentInfo?.name || "Student";
  const studentEmail = studentInfo?.email || "";
  const schoolAdminId = studentInfo?.schoolAdminId || studentInfo?.schoolAdmin || null;
  const isSchoolStudent = Boolean(schoolAdminId || studentInfo?.isB2B);

  const fetchQuery = useCallback(async () => {
    if (!internship?._id || !studentId) return;
    try {
      setLoading(true);
      const res = await axios.get(
        `/api/internship-queries/student/${internship._id}?studentId=${studentId}`
      );
      if (res.data?.query) {
        setQueryId(res.data.query._id);
        setMessages(res.data.query.messages || []);
      } else {
        setQueryId(null);
        setMessages([]);
      }
      window.dispatchEvent(new CustomEvent("refreshNotifications"));
    } catch (err) {
      console.error("Error fetching doubts:", err);
    } finally {
      setLoading(false);
    }
  }, [internship?._id, studentId]);

  useEffect(() => {
    if (isOpen) {
      fetchQuery();
    }
  }, [isOpen, fetchQuery]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSend = async (e) => {
    e?.preventDefault();
    const text = inputText.trim();
    if (!text) return;

    if (!studentId) {
      toast.error("Please log in to send a doubt.");
      return;
    }

    try {
      setSending(true);
      const payload = {
        internshipId: internship._id,
        queryId,
        message: text,
        senderRole: "student",
        senderId: studentId,
        studentId: studentId,
        schoolAdminId: schoolAdminId || undefined,
        senderName: studentName,
        studentName: studentName,
        studentEmail: studentEmail,
      };

      const res = await axios.post("/api/internship-queries/send", payload);
      if (res.data?.success && res.data.query) {
        setQueryId(res.data.query._id);
        setMessages(res.data.query.messages || []);
        setInputText("");
      }
    } catch (err) {
      console.error("Error sending doubt:", err);
      toast.error(err.response?.data?.error || "Failed to send message. Please try again.");
    } finally {
      setSending(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4 bg-black/60 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-xl h-[600px] max-h-[90vh] flex flex-col overflow-hidden border border-gray-100">
        {/* Header */}
        <div
          style={{
            background: "linear-gradient(135deg, #e11d48 0%, #db2777 100%)",
            color: "#ffffff",
          }}
          className="px-4 sm:px-6 py-4 flex items-center justify-between gap-3 shadow-md shrink-0"
        >
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2">
              <span
                style={{ backgroundColor: "rgba(255, 255, 255, 0.2)", color: "#ffffff" }}
                className="px-2 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wider"
              >
                Internship Doubt
              </span>
            </div>
            <h3 style={{ color: "#ffffff" }} className="text-base sm:text-lg font-bold truncate mt-1">
              {internship?.jobTitle || "Internship Doubt"}
            </h3>
            <p style={{ color: "#ffe4e6" }} className="text-xs truncate">
              {internship?.companyName || "Partner"}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ backgroundColor: "rgba(255, 255, 255, 0.2)", color: "#ffffff" }}
            className="w-8 h-8 shrink-0 rounded-full hover:bg-white/30 flex items-center justify-center transition-colors cursor-pointer"
            aria-label="Close"
          >
            <FaTimes size={15} />
          </button>
        </div>

        {/* Notice Banner */}
        <div className="bg-rose-50 border-b border-rose-100 px-5 py-2.5 text-xs text-rose-800 flex items-center gap-2">
          <span className="flex-shrink-0">💬</span>
          <span>
            Ask any question or doubt regarding this internship.{" "}
            {isSchoolStudent ? (
              <>
                The <strong>Partner</strong>, <strong>Admin</strong>, and your{" "}
                <strong>School Admin</strong> will see your message and reply here directly.
              </>
            ) : (
              <>
                The <strong>Partner</strong> and <strong>Admin</strong> will see your message and reply here directly.
              </>
            )}
          </span>
        </div>

        {/* Messages Body */}
        <div className="flex-1 p-5 overflow-y-auto space-y-3 bg-gray-50/70">
          {loading ? (
            <div className="flex items-center justify-center h-full">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-rose-500"></div>
            </div>
          ) : messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-full text-center px-4 text-gray-500">
              <div className="w-14 h-14 bg-rose-100 text-rose-500 rounded-full flex items-center justify-center mb-3 shadow-inner">
                <FaUserGraduate size={24} />
              </div>
              <h4 className="font-bold text-gray-700 text-sm">Have a question?</h4>
              <p className="text-xs text-gray-500 max-w-xs mt-1">
                Have doubts about the roles, stipend, eligibility, or timings? Write your message below to ask the partner directly!
              </p>
            </div>
          ) : (
            messages.map((msg, idx) => {
              const isStudent = msg.senderRole === "student";
              const isPartner = msg.senderRole === "partner";
              const isSchoolAdmin = msg.senderRole === "schoolAdmin";

              return (
                <div
                  key={msg._id || idx}
                  className={`flex flex-col ${isStudent ? "items-end" : "items-start"}`}
                >
                  <div className="flex items-center gap-1.5 mb-1 px-1">
                    {isStudent ? (
                      <span className="text-[11px] font-semibold text-gray-500">You</span>
                    ) : isPartner ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-teal-700 bg-teal-100 px-2 py-0.5 rounded-full">
                        <FaBuilding size={10} /> Partner • {internship?.companyName || msg.senderName}
                      </span>
                    ) : isSchoolAdmin ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                        <FaSchool size={10} /> School Admin • {msg.senderName || "School Admin"}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-700 bg-purple-100 px-2 py-0.5 rounded-full">
                        <FaShieldAlt size={10} /> Admin Support
                      </span>
                    )}
                    <span className="text-[10px] text-gray-400">
                      {new Date(msg.createdAt).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>

                  <div
                    className={`max-w-[80%] rounded-2xl px-4 py-2.5 text-sm shadow-sm leading-relaxed ${
                      isStudent
                        ? "bg-rose-500 text-white rounded-tr-none"
                        : isPartner
                        ? "bg-white border border-teal-200 text-gray-800 rounded-tl-none shadow-teal-50"
                        : isSchoolAdmin
                        ? "bg-white border border-emerald-200 text-gray-800 rounded-tl-none shadow-emerald-50"
                        : "bg-white border border-purple-200 text-gray-800 rounded-tl-none shadow-purple-50"
                    }`}
                  >
                    <p className="whitespace-pre-wrap break-words">{msg.message}</p>
                  </div>
                </div>
              );
            })
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Input Footer */}
        <form onSubmit={handleSend} className="p-3 bg-white border-t border-gray-200 flex items-center gap-2 shrink-0">
          <input
            type="text"
            placeholder="Type your doubt or question..."
            value={inputText}
            onChange={(e) => setInputText(e.target.value)}
            disabled={sending}
            className="flex-1 min-w-0 !mt-0 px-4 py-2.5 text-sm border border-gray-300 rounded-full focus:outline-none focus:ring-2 focus:ring-rose-400 focus:border-rose-400 disabled:opacity-60"
          />
          <button
            type="submit"
            disabled={sending || !inputText.trim()}
            style={{
              backgroundColor: sending || !inputText.trim() ? "#cbd5e1" : "#e11d48",
              color: "#ffffff",
              boxShadow: "0 2px 6px rgba(225, 29, 72, 0.3)",
            }}
            className="shrink-0 flex items-center justify-center gap-1.5 px-4 sm:px-5 py-2.5 font-semibold rounded-full text-sm shadow transition-all duration-150 active:scale-95 disabled:cursor-not-allowed cursor-pointer"
          >
            {sending ? (
              <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
            ) : (
              <>
                <FaPaperPlane size={13} />
                <span>Send</span>
              </>
            )}
          </button>
        </form>
      </div>
    </div>
  );
};

export default InternshipDoubtModal;
