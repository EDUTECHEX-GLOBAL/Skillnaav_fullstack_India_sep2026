import React, { useState, useEffect, useRef, useCallback } from "react";
import axios from "../../../../api/axiosInstance";
import {
  FaTimes,
  FaPaperPlane,
  FaComments,
  FaUserGraduate,
  FaShieldAlt,
  FaBuilding,
  FaArrowLeft,
  FaSchool,
  FaSyncAlt,
  FaExclamationTriangle,
} from "react-icons/fa";
import { toast } from "react-toastify";

const PartnerInternshipQueriesModal = ({ isOpen, onClose, internship }) => {
  const [queries, setQueries] = useState([]);
  const [selectedQuery, setSelectedQuery] = useState(null);
  const [loading, setLoading] = useState(false);
  const [fetchedInternshipId, setFetchedInternshipId] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [replyText, setReplyText] = useState("");
  const [sending, setSending] = useState(false);
  const [mobileView, setMobileView] = useState("list"); // "list" | "chat"
  const messagesEndRef = useRef(null);
  const abortControllerRef = useRef(null);
  const activeRequestIdRef = useRef(0);

  const partnerData = (() => {
    try {
      return JSON.parse(sessionStorage.getItem("partnerData") || "{}");
    } catch {
      return {};
    }
  })();

  const fetchQueries = useCallback(async () => {
    if (!internship?._id) {
      setQueries([]);
      setSelectedQuery(null);
      setErrorMsg("");
      setLoading(false);
      return;
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;
    const reqId = ++activeRequestIdRef.current;

    try {
      setLoading(true);
      setErrorMsg("");
      const res = await axios.get(
        `/api/internship-queries/internship/${internship._id}?role=partner`,
        { signal: controller.signal }
      );
      if (reqId !== activeRequestIdRef.current) return;

      const list = Array.isArray(res.data?.queries) ? res.data.queries : [];
      setQueries(list);
      if (list.length > 0) {
        setSelectedQuery((prev) => {
          if (!prev) return list[0];
          const found = list.find((q) => q._id === prev._id);
          return found || list[0];
        });
        window.dispatchEvent(new CustomEvent("partnerQueriesRead"));
      } else {
        setSelectedQuery(null);
      }
    } catch (err) {
      if (
        err?.name === "CanceledError" ||
        err?.name === "AbortError" ||
        err?.code === "ERR_CANCELED" ||
        reqId !== activeRequestIdRef.current
      ) {
        return;
      }
      console.error("Error fetching queries for partner:", err);
      const msg =
        err?.response?.data?.error ||
        err?.response?.data?.message ||
        "Failed to load student queries.";
      setErrorMsg(msg);
      setQueries([]);
      setSelectedQuery(null);
      toast.error(msg);
    } finally {
      if (reqId === activeRequestIdRef.current) {
        setFetchedInternshipId(String(internship._id));
        setLoading(false);
      }
    }
  }, [internship?._id]);

  useEffect(() => {
    if (!isOpen) {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      activeRequestIdRef.current += 1;
      setQueries([]);
      setSelectedQuery(null);
      setErrorMsg("");
      setReplyText("");
      setFetchedInternshipId("");
      setLoading(false);
      setMobileView("list");
      return;
    }

    // Clear previous internship's stale data immediately before fetching
    setQueries([]);
    setSelectedQuery(null);
    setErrorMsg("");
    setReplyText("");
    setMobileView("list");
    fetchQueries();

    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
    };
  }, [isOpen, fetchQueries]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [selectedQuery?.messages]);

  const handleSelectStudent = (query) => {
    setSelectedQuery(query);
    setReplyText("");
    setMobileView("chat");
  };

  const handleSendReply = async (e) => {
    e?.preventDefault();
    const text = replyText.trim();
    if (!text || !selectedQuery) return;

    try {
      setSending(true);
      const payload = {
        internshipId: internship._id,
        queryId: selectedQuery._id,
        studentId: selectedQuery.studentId,
        message: text,
        senderRole: "partner",
        senderName: partnerData.name || partnerData.companyName || "Partner",
      };

      const res = await axios.post("/api/internship-queries/send", payload);
      if (res.data?.success && res.data.query) {
        const updated = res.data.query;
        setSelectedQuery(updated);
        setQueries((prev) =>
          prev.map((q) => (q._id === updated._id ? updated : q))
        );
        setReplyText("");
        toast.success("Reply sent to student!");
      }
    } catch (err) {
      console.error("Error sending partner reply:", err);
      toast.error(err.response?.data?.error || "Failed to send reply.");
    } finally {
      setSending(false);
    }
  };

  if (!isOpen) return null;

  const showLoading =
    loading || (Boolean(internship?._id) && fetchedInternshipId !== String(internship._id) && !errorMsg);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 md:p-6 bg-black/60 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-5xl h-[650px] max-h-[94vh] flex flex-col overflow-hidden border border-gray-200">
        {/* Header - High Contrast Teal/Cyan Gradient */}
        <div
          style={{
            background: "linear-gradient(135deg, #0f766e 0%, #0d9488 45%, #0891b2 100%)",
            color: "#ffffff",
          }}
          className="px-5 py-3.5 sm:px-6 sm:py-4 flex items-center justify-between shadow-md"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              style={{ backgroundColor: "rgba(255, 255, 255, 0.18)" }}
              className="w-10 h-10 rounded-xl flex items-center justify-center text-white flex-shrink-0 shadow-inner"
            >
              <FaComments size={20} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  style={{ backgroundColor: "rgba(255, 255, 255, 0.22)", color: "#ffffff" }}
                  className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider shadow-xs"
                >
                  Student Doubts & Inquiries
                </span>
                <span style={{ color: "#ccfbf1" }} className="text-xs font-semibold">
                  {queries.length} {queries.length === 1 ? "student" : "students"}
                </span>
              </div>
              <h3 style={{ color: "#ffffff" }} className="text-sm sm:text-base md:text-lg font-bold truncate mt-0.5">
                {internship?.jobTitle || "Internship Queries"}
              </h3>
            </div>
          </div>
          <div className="flex items-center gap-2 flex-shrink-0">
            <button
              type="button"
              onClick={fetchQueries}
              disabled={showLoading || !internship?._id}
              style={{ backgroundColor: "rgba(255, 255, 255, 0.16)", color: "#ffffff" }}
              className="w-9 h-9 rounded-full hover:bg-white/30 flex items-center justify-center transition-colors disabled:opacity-50 cursor-pointer"
              title="Refresh queries"
              aria-label="Refresh queries"
            >
              <FaSyncAlt size={13} className={showLoading ? "animate-spin" : ""} />
            </button>
            <button
              type="button"
              onClick={onClose}
              style={{ backgroundColor: "rgba(255, 255, 255, 0.18)", color: "#ffffff" }}
              className="w-9 h-9 rounded-full hover:bg-white/30 flex items-center justify-center transition-colors cursor-pointer"
              aria-label="Close"
            >
              <FaTimes size={16} />
            </button>
          </div>
        </div>

        {/* Content Layout */}
        <div className="flex-1 flex flex-row overflow-hidden bg-gray-50 min-h-0">
          {/* Left Column: Student List */}
          <div
            className={`w-full md:w-80 md:min-w-[300px] md:max-w-[320px] border-r border-gray-200 bg-white flex flex-col flex-shrink-0 min-h-0 ${
              mobileView === "chat" ? "hidden md:flex" : "flex"
            }`}
          >
            <div
              style={{ backgroundColor: "#f8fafc", borderColor: "#e2e8f0" }}
              className="px-4 py-3 border-b flex items-center justify-between"
            >
              <span style={{ color: "#475569" }} className="text-xs font-bold uppercase tracking-wider">
                Students ({queries.length})
              </span>
              <span style={{ color: "#94a3b8" }} className="text-xs">
                Click to view chat
              </span>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-gray-100 min-h-0">
              {showLoading ? (
                <div className="flex flex-col items-center justify-center p-8 gap-2.5">
                  <div className="animate-spin rounded-full h-7 w-7 border-2 border-teal-600 border-t-transparent"></div>
                  <p className="text-xs font-medium text-slate-500">Loading student queries...</p>
                </div>
              ) : errorMsg ? (
                <div className="p-6 text-center space-y-2.5">
                  <FaExclamationTriangle size={26} className="mx-auto text-rose-500" />
                  <p className="text-xs font-semibold text-rose-700">{errorMsg}</p>
                  <button
                    type="button"
                    onClick={fetchQueries}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-teal-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-700 transition cursor-pointer"
                  >
                    <FaSyncAlt size={11} />
                    <span>Retry</span>
                  </button>
                </div>
              ) : queries.length === 0 ? (
                <div className="p-8 text-center text-gray-400">
                  <FaUserGraduate size={32} className="mx-auto mb-2 text-gray-300" />
                  <p className="text-xs font-medium">No doubts received from students yet for this internship.</p>
                </div>
              ) : (
                queries.map((q) => {
                  const isSelected = selectedQuery?._id === q._id;
                  const unread = q.unreadCountForPartner || 0;

                  return (
                    <button
                      key={q._id}
                      onClick={() => handleSelectStudent(q)}
                      style={{
                        backgroundColor: isSelected ? "#f0fdfa" : undefined,
                        borderLeft: isSelected ? "4px solid #0d9488" : "4px solid transparent",
                      }}
                      className={`w-full text-left p-3.5 transition-colors flex items-start gap-3 hover:bg-gray-50 cursor-pointer`}
                    >
                      <div
                        style={{ backgroundColor: "#ccfbf1", color: "#0f766e" }}
                        className="w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm flex-shrink-0 shadow-xs"
                      >
                        {q.studentName ? q.studentName.charAt(0).toUpperCase() : "S"}
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between mb-0.5">
                          <p style={{ color: "#1e293b" }} className="text-xs font-bold truncate">
                            {q.studentName || "Student"}
                          </p>
                          <span style={{ color: "#94a3b8" }} className="text-[10px] ml-1 flex-shrink-0">
                            {q.lastMessageAt
                              ? new Date(q.lastMessageAt).toLocaleDateString([], {
                                  month: "short",
                                  day: "numeric",
                                })
                              : ""}
                          </span>
                        </div>
                        <p style={{ color: "#64748b" }} className="text-[11px] truncate mb-1">
                          {q.studentEmail || ""}
                        </p>
                        <p style={{ color: "#475569" }} className="text-xs truncate font-medium">
                          {q.lastMessage || "No message"}
                        </p>
                      </div>
                      {unread > 0 && (
                        <span
                          style={{ backgroundColor: "#ef4444", color: "#ffffff" }}
                          className="text-[10px] font-bold px-1.5 py-0.5 rounded-full flex-shrink-0 shadow-xs"
                        >
                          {unread}
                        </span>
                      )}
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Column: Chat Pane */}
          <div
            className={`flex-1 flex flex-col bg-slate-50 overflow-hidden min-w-0 min-h-0 ${
              mobileView === "list" ? "hidden md:flex" : "flex"
            }`}
          >
            {selectedQuery ? (
              <>
                {/* Chat Top Bar */}
                <div
                  style={{ backgroundColor: "#ffffff", borderColor: "#e2e8f0" }}
                  className="px-4 py-3 sm:px-5 sm:py-3.5 border-b flex items-center justify-between shadow-xs flex-shrink-0"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      onClick={() => setMobileView("list")}
                      style={{ color: "#0d9488", borderColor: "#99f6e4" }}
                      className="md:hidden flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 border rounded-lg hover:bg-teal-50 transition"
                    >
                      <FaArrowLeft size={11} />
                      <span>Back</span>
                    </button>
                    <div className="min-w-0">
                      <h4 style={{ color: "#0f172a" }} className="text-sm font-bold truncate">
                        {selectedQuery.studentName || "Student"}
                      </h4>
                      <p style={{ color: "#64748b" }} className="text-xs truncate">
                        {selectedQuery.studentEmail || "Student Email"}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Messages Scroll Area */}
                <div className="flex-1 p-3.5 sm:p-5 overflow-y-auto space-y-3.5 min-h-0 bg-slate-50">
                  {(selectedQuery.messages || []).map((msg, idx) => {
                    const isPartner = msg.senderRole === "partner";
                    const isAdmin = msg.senderRole === "admin";
                    const isSchoolAdmin = msg.senderRole === "schoolAdmin";

                    return (
                      <div
                        key={msg._id || idx}
                        className={`flex flex-col ${isPartner ? "items-end" : "items-start"}`}
                      >
                        <div className="flex items-center gap-1.5 mb-1 px-1">
                          {isPartner ? (
                            <span
                              style={{ backgroundColor: "#ccfbf1", color: "#0f766e" }}
                              className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full"
                            >
                              <FaBuilding size={10} /> You (Partner)
                            </span>
                          ) : isAdmin ? (
                            <span
                              style={{ backgroundColor: "#e0e7ff", color: "#3730a3" }}
                              className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full"
                            >
                              <FaShieldAlt size={10} /> Admin Support
                            </span>
                          ) : isSchoolAdmin ? (
                            <span
                              style={{ backgroundColor: "#d1fae5", color: "#065f46" }}
                              className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full"
                            >
                              <FaSchool size={10} /> School Admin • {msg.senderName || "School Admin"}
                            </span>
                          ) : (
                            <span
                              style={{ backgroundColor: "#ffe4e6", color: "#9f1239" }}
                              className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full"
                            >
                              <FaUserGraduate size={10} /> {selectedQuery.studentName || "Student"}
                            </span>
                          )}
                          <span style={{ color: "#94a3b8" }} className="text-[10px]">
                            {new Date(msg.createdAt).toLocaleTimeString([], {
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </span>
                        </div>

                        <div
                          style={
                            isPartner
                              ? {
                                  backgroundColor: "#0d9488",
                                  color: "#ffffff",
                                  boxShadow: "0 2px 6px rgba(13, 148, 136, 0.25)",
                                }
                              : isAdmin
                              ? {
                                  backgroundColor: "#faf5ff",
                                  border: "1px solid #d8b4fe",
                                  color: "#1e293b",
                                  boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
                                }
                              : isSchoolAdmin
                              ? {
                                  backgroundColor: "#ecfdf5",
                                  border: "1px solid #6ee7b7",
                                  color: "#1e293b",
                                  boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
                                }
                              : {
                                  backgroundColor: "#ffffff",
                                  border: "1px solid #e2e8f0",
                                  color: "#1e293b",
                                  boxShadow: "0 1px 3px rgba(0,0,0,0.05)",
                                }
                          }
                          className={`max-w-[85%] sm:max-w-[78%] rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                            isPartner ? "rounded-tr-none" : "rounded-tl-none"
                          }`}
                        >
                          <p className="whitespace-pre-wrap break-words">{msg.message}</p>
                        </div>
                      </div>
                    );
                  })}
                  <div ref={messagesEndRef} />
                </div>

                {/* Reply Footer */}
                <form
                  onSubmit={handleSendReply}
                  style={{ backgroundColor: "#ffffff", borderColor: "#e2e8f0" }}
                  className="p-3 sm:p-4 border-t flex flex-col gap-1.5 flex-shrink-0"
                >
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder={`Reply to ${selectedQuery.studentName || "student"}...`}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      disabled={sending}
                      style={{
                        backgroundColor: "#f8fafc",
                        borderColor: "#cbd5e1",
                        color: "#0f172a",
                      }}
                      className="flex-1 px-4 py-2.5 text-sm border rounded-full focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500 disabled:opacity-60 transition"
                    />
                    <button
                      type="submit"
                      disabled={sending || !replyText.trim()}
                      style={{
                        backgroundColor: sending || !replyText.trim() ? "#94a3b8" : "#0d9488",
                        color: "#ffffff",
                        boxShadow: "0 2px 6px rgba(13, 148, 136, 0.3)",
                      }}
                      className="flex items-center justify-center gap-1.5 px-5 py-2.5 font-bold rounded-full text-sm shadow transition-all duration-150 active:scale-95 disabled:cursor-not-allowed cursor-pointer flex-shrink-0"
                    >
                      {sending ? (
                        <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                      ) : (
                        <>
                          <FaPaperPlane size={13} />
                          <span>Reply</span>
                        </>
                      )}
                    </button>
                  </div>
                  <p style={{ color: "#64748b" }} className="text-[11px] px-2">
                    Your reply is sent directly to the student and will also be visible to the Admin support team.
                  </p>
                </form>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center min-h-0">
                <FaComments size={40} className="text-gray-300 mb-2" />
                <p style={{ color: "#64748b" }} className="text-sm font-semibold">
                  Select a student from the list
                </p>
                <p style={{ color: "#94a3b8" }} className="text-xs mt-0.5">
                  View student doubt questions and reply directly.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default PartnerInternshipQueriesModal;
