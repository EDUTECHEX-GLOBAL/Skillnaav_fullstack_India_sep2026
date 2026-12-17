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

const AdminInternshipQueriesModal = ({ isOpen, onClose, internship }) => {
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
        `/api/internship-queries/internship/${internship._id}?role=admin`,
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
        window.dispatchEvent(new CustomEvent("adminQueriesRead"));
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
      console.error("Error fetching queries for admin:", err);
      const msg =
        err?.response?.data?.error ||
        err?.response?.data?.message ||
        "Failed to load student doubts.";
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
    if (sending || !text || !selectedQuery || !internship?._id) return;

    try {
      setSending(true);
      const payload = {
        internshipId: internship._id,
        queryId: selectedQuery._id,
        studentId: selectedQuery.studentId,
        message: text,
        senderRole: "admin",
      };

      const res = await axios.post("/api/internship-queries/send", payload);
      if (res.data?.success && res.data.query) {
        const updated = res.data.query;
        setSelectedQuery(updated);
        setQueries((prev) =>
          prev.map((q) => (q._id === updated._id ? updated : q))
        );
        setReplyText("");
        toast.success("Admin reply sent to student & partner!");
      }
    } catch (err) {
      console.error("Error sending admin reply:", err);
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
        {/* Header - Solid High Contrast Gradient */}
        <div
          style={{
            background: "linear-gradient(135deg, #1e1b4b 0%, #312e81 45%, #4338ca 100%)",
            color: "#ffffff",
          }}
          className="px-5 py-3.5 sm:px-6 sm:py-4 flex items-center justify-between shadow-md"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div
              style={{ backgroundColor: "rgba(255, 255, 255, 0.16)" }}
              className="w-10 h-10 rounded-xl flex items-center justify-center text-white flex-shrink-0 shadow-inner"
            >
              <FaShieldAlt size={20} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  style={{ backgroundColor: "rgba(255, 255, 255, 0.22)", color: "#ffffff" }}
                  className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider shadow-xs"
                >
                  Admin Support • Student Doubts
                </span>
                <span style={{ color: "#c7d2fe" }} className="text-xs font-semibold">
                  {queries.length} {queries.length === 1 ? "student" : "students"}
                </span>
              </div>
              <h3 style={{ color: "#ffffff" }} className="text-sm sm:text-base md:text-lg font-bold truncate mt-0.5">
                {internship?.jobTitle || "Internship Queries"}{" "}
                <span style={{ color: "#a5b4fc" }} className="font-normal">
                  — {internship?.companyName}
                </span>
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
              title="Refresh doubts"
              aria-label="Refresh doubts"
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

        {/* Content Layout - Desktop 2-column, Mobile view switcher */}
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
                Select to view/reply
              </span>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-gray-100 min-h-0">
              {showLoading ? (
                <div className="flex flex-col items-center justify-center p-8 gap-2.5">
                  <div className="animate-spin rounded-full h-7 w-7 border-2 border-indigo-600 border-t-transparent"></div>
                  <p className="text-xs font-medium text-slate-500">Loading student doubts...</p>
                </div>
              ) : errorMsg ? (
                <div className="p-6 text-center space-y-2.5">
                  <FaExclamationTriangle size={26} className="mx-auto text-rose-500" />
                  <p className="text-xs font-semibold text-rose-700">{errorMsg}</p>
                  <button
                    type="button"
                    onClick={fetchQueries}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-700 transition cursor-pointer"
                  >
                    <FaSyncAlt size={11} />
                    <span>Retry</span>
                  </button>
                </div>
              ) : queries.length === 0 ? (
                <div className="p-8 text-center text-gray-400">
                  <FaUserGraduate size={32} className="mx-auto mb-2 text-gray-300" />
                  <p className="text-xs font-medium">No student doubts for this internship yet.</p>
                </div>
              ) : (
                queries.map((q) => {
                  const isSelected = selectedQuery?._id === q._id;
                  const unread = q.unreadCountForAdmin || 0;

                  return (
                    <button
                      key={q._id}
                      onClick={() => handleSelectStudent(q)}
                      style={{
                        backgroundColor: isSelected ? "#eef2ff" : undefined,
                        borderLeft: isSelected ? "4px solid #4338ca" : "4px solid transparent",
                      }}
                      className={`w-full text-left p-3.5 transition-colors flex items-start gap-3 hover:bg-gray-50 cursor-pointer`}
                    >
                      <div
                        style={{ backgroundColor: "#e0e7ff", color: "#3730a3" }}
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
            {showLoading ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center min-h-0 gap-3">
                <div className="animate-spin rounded-full h-8 w-8 border-2 border-indigo-600 border-t-transparent"></div>
                <p style={{ color: "#475569" }} className="text-sm font-semibold">
                  Loading doubt conversation...
                </p>
              </div>
            ) : errorMsg ? (
              <div className="flex-1 flex flex-col items-center justify-center p-8 text-center min-h-0 gap-3">
                <FaExclamationTriangle size={34} className="text-rose-400" />
                <p style={{ color: "#be123c" }} className="text-sm font-semibold">
                  Unable to load doubts
                </p>
                <p style={{ color: "#64748b" }} className="text-xs max-w-sm">
                  {errorMsg}
                </p>
                <button
                  type="button"
                  onClick={fetchQueries}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-700 transition cursor-pointer"
                >
                  <FaSyncAlt size={12} />
                  <span>Retry</span>
                </button>
              </div>
            ) : selectedQuery ? (
              <>
                {/* Chat Top Bar */}
                <div
                  style={{ backgroundColor: "#ffffff", borderColor: "#e2e8f0" }}
                  className="px-4 py-3 sm:px-5 sm:py-3.5 border-b flex items-center justify-between shadow-xs flex-shrink-0"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      onClick={() => setMobileView("list")}
                      style={{ color: "#4338ca", borderColor: "#c7d2fe" }}
                      className="md:hidden flex items-center gap-1 text-xs font-semibold px-2.5 py-1.5 border rounded-lg hover:bg-indigo-50 transition"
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
                    const isAdmin = msg.senderRole === "admin";
                    const isPartner = msg.senderRole === "partner";
                    const isSchoolAdmin = msg.senderRole === "schoolAdmin";

                    return (
                      <div
                        key={msg._id || idx}
                        className={`flex flex-col ${isAdmin ? "items-end" : "items-start"}`}
                      >
                        <div className="flex items-center gap-1.5 mb-1 px-1">
                          {isAdmin ? (
                            <span
                              style={{ backgroundColor: "#e0e7ff", color: "#3730a3" }}
                              className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full"
                            >
                              <FaShieldAlt size={10} /> You (Admin Support)
                            </span>
                          ) : isPartner ? (
                            <span
                              style={{ backgroundColor: "#dcfce7", color: "#166534" }}
                              className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full"
                            >
                              <FaBuilding size={10} /> Partner • {internship?.companyName || msg.senderName}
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
                              <FaUserGraduate size={10} /> Student • {selectedQuery.studentName}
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
                            isAdmin
                              ? {
                                  backgroundColor: "#4338ca",
                                  color: "#ffffff",
                                  boxShadow: "0 2px 6px rgba(67, 56, 202, 0.25)",
                                }
                              : isPartner
                              ? {
                                  backgroundColor: "#ffffff",
                                  border: "1px solid #86efac",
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
                            isAdmin ? "rounded-tr-none" : "rounded-tl-none"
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
                      placeholder={`Reply as Admin to ${selectedQuery.studentName || "student"}...`}
                      value={replyText}
                      onChange={(e) => setReplyText(e.target.value)}
                      disabled={sending}
                      style={{
                        backgroundColor: "#f8fafc",
                        borderColor: "#cbd5e1",
                        color: "#0f172a",
                      }}
                      className="flex-1 px-4 py-2.5 text-sm border rounded-full focus:outline-none focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 disabled:opacity-60 transition"
                    />
                    <button
                      type="submit"
                      disabled={sending || !replyText.trim()}
                      style={{
                        backgroundColor: sending || !replyText.trim() ? "#94a3b8" : "#4338ca",
                        color: "#ffffff",
                        boxShadow: "0 2px 6px rgba(67, 56, 202, 0.3)",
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
                    Your reply is sent directly to the student and will also be visible to the partner company.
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
                  View doubt conversation and send official Admin replies.
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default AdminInternshipQueriesModal;
