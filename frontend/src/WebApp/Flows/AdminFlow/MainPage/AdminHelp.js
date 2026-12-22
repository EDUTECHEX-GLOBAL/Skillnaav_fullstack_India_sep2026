import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "../../../../api/axiosInstance";
import { io as ioClient } from "socket.io-client";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCheck,
  Download,
  FileText,
  Loader2,
  MessageCircle,
  Mic,
  MicOff,
  Paperclip,
  Reply,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import { useTabContext } from "./UserHomePageContext/HomePageContext";
import { ADMIN_ROLES } from "./adminPermissions";

const ROLE_BADGE_STYLES = {
  "Operations Admin": "bg-teal-50 text-teal-700 border border-teal-200",
  "Support Admin": "bg-violet-50 text-violet-700 border border-violet-200",
  "Finance Admin": "bg-sky-50 text-sky-700 border border-sky-200",
  "Super Admin": "bg-indigo-100 text-indigo-800 border border-indigo-200",
};

const ROLE_FILTERS = [
  { key: "All", label: "All" },
  { key: "Operations Admin", label: "Operations" },
  { key: "Support Admin", label: "Support" },
  { key: "Finance Admin", label: "Finance" },
];

const getInitials = (name = "A") =>
  String(name)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((n) => n[0])
    .join("")
    .toUpperCase() || "A";

const formatMsgTime = (value) => {
  if (!value) return "";
  return new Date(value).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
};

const formatListTime = (value) => {
  if (!value) return "";
  const d = new Date(value);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) {
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
};

const getDayLabel = (value) => {
  if (!value) return "";
  const d = new Date(value);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
};

const formatBytes = (bytes = 0) => {
  if (!bytes) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const formatBrandName = (name = "") =>
  String(name || "").replace(/skill\s*naav/gi, "EDUTECHEX");

export default function AdminHelp() {
  const { adminRole, adminInfo } = useTabContext();
  const isSuperAdmin = adminRole === ADMIN_ROLES.SUPER;

  const [conversations, setConversations] = useState([]);
  const [superAdminContact, setSuperAdminContact] = useState({
    name: "EDUTECHEX",
    email: "",
    role: "Super Admin",
  });
  const [selectedStaffId, setSelectedStaffId] = useState(null);
  const [roleFilter, setRoleFilter] = useState("All");
  const [searchTerm, setSearchTerm] = useState("");
  const [loadingConversations, setLoadingConversations] = useState(true);

  const [messages, setMessages] = useState([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [mobileShowChat, setMobileShowChat] = useState(!isSuperAdmin);

  const [messageText, setMessageText] = useState("");
  const [pendingFiles, setPendingFiles] = useState([]);
  const [replyingTo, setReplyingTo] = useState(null);
  const [sending, setSending] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [isListening, setIsListening] = useState(false);

  const [socketConnected, setSocketConnected] = useState(false);
  const [typingName, setTypingName] = useState(null);
  const [imagePreviews, setImagePreviews] = useState({});
  const [errorMsg, setErrorMsg] = useState("");

  const socketRef = useRef(null);
  const typingTimerRef = useRef(null);
  const recognitionRef = useRef(null);
  const fileInputRef = useRef(null);
  const textareaRef = useRef(null);
  const messagesEndRef = useRef(null);
  const fetchedPreviewsRef = useRef(new Set());

  const activeStaffId = isSuperAdmin
    ? selectedStaffId
    : adminInfo?.id || "me";

  const selectedConversation = useMemo(() => {
    if (!isSuperAdmin) return null;
    return (
      conversations.find(
        (c) => String(c.staffAdminId) === String(selectedStaffId)
      ) || null
    );
  }, [isSuperAdmin, conversations, selectedStaffId]);

  const getAuthConfig = (extra = {}) => {
    const adminToken =
      typeof window !== "undefined" ? window.localStorage.getItem("adminToken") : null;
    const headers = { ...(extra.headers || {}) };
    if (adminToken && adminToken !== "null" && adminToken !== "undefined" && !headers.Authorization) {
      headers.Authorization = `Bearer ${adminToken}`;
    }
    return { ...extra, headers };
  };

  const fetchConversations = useCallback(
    async ({ silent = false, retryCount = 0 } = {}) => {
      try {
        if (!silent && retryCount === 0) setLoadingConversations(true);
        const params = {};
        if (isSuperAdmin && roleFilter !== "All") params.role = roleFilter;
        if (isSuperAdmin && searchTerm.trim()) params.search = searchTerm.trim();

        const { data } = await axios.get(
          "/api/admin/help/chat/conversations",
          getAuthConfig({ params })
        );
        if (data?.success) {
          if (data.viewerIsSuperAdmin) {
            const list = Array.isArray(data.conversations)
              ? data.conversations
              : [];
            setConversations(list);
          } else if (data.superAdmin) {
            setSuperAdminContact(data.superAdmin);
          }
          setErrorMsg("");
        }
      } catch (err) {
        const status = err?.response?.status;
        const isTransient = !err?.response || err?.code === "ERR_NETWORK" || status >= 502;
        if (isTransient && retryCount < 2) {
          setTimeout(() => {
            fetchConversations({ silent, retryCount: retryCount + 1 });
          }, 700 * (retryCount + 1));
          return;
        }
        console.error("Failed to load help chat conversations:", err);
        if (!silent) {
          setErrorMsg(
            err?.response?.data?.message || "Failed to load conversations."
          );
        }
      } finally {
        if (!silent) setLoadingConversations(false);
      }
    },
    [isSuperAdmin, roleFilter, searchTerm]
  );

  const fetchMessages = useCallback(
    async (targetId, { silent = false } = {}) => {
      if (!targetId) return;
      try {
        if (!silent) setLoadingMessages(true);
        const { data } = await axios.get(
          `/api/admin/help/chat/messages/${targetId}`,
          getAuthConfig()
        );
        if (data?.success) {
          setMessages(Array.isArray(data.messages) ? data.messages : []);
          window.dispatchEvent(new Event("adminHelpUpdated"));
          if (isSuperAdmin) {
            fetchConversations({ silent: true });
          }
        }
      } catch (err) {
        console.error("Failed to load chat messages:", err);
        if (!silent) {
          setErrorMsg(
            err?.response?.data?.message || "Could not load chat messages."
          );
        }
      } finally {
        if (!silent) setLoadingMessages(false);
      }
    },
    [isSuperAdmin, fetchConversations]
  );

  useEffect(() => {
    const t = setTimeout(() => fetchConversations(), searchTerm ? 250 : 0);
    return () => clearTimeout(t);
  }, [fetchConversations, searchTerm]);

  // Auto-select staff conversation when opened from Notifications or default first thread
  useEffect(() => {
    const applyPendingTarget = () => {
      const pendingId = sessionStorage.getItem("adminOpenHelpStaffId");
      if (isSuperAdmin && pendingId) {
        setSelectedStaffId(pendingId);
        setMobileShowChat(true);
        sessionStorage.removeItem("adminOpenHelpStaffId");
        return true;
      }
      return false;
    };

    if (!applyPendingTarget() && isSuperAdmin && !selectedStaffId && conversations.length > 0) {
      setSelectedStaffId(conversations[0].staffAdminId);
    }

    const handleOpenEvent = (e) => {
      const targetId = e?.detail?.staffAdminId;
      if (isSuperAdmin && targetId) {
        setSelectedStaffId(targetId);
        setMobileShowChat(true);
        sessionStorage.removeItem("adminOpenHelpStaffId");
      }
    };

    window.addEventListener("adminOpenHelpChat", handleOpenEvent);
    return () => window.removeEventListener("adminOpenHelpChat", handleOpenEvent);
  }, [isSuperAdmin, selectedStaffId, conversations]);

  useEffect(() => {
    if (activeStaffId) {
      fetchMessages(activeStaffId);
    } else {
      setMessages([]);
    }
  }, [activeStaffId, fetchMessages]);

  // Preload authenticated previews for image attachments
  useEffect(() => {
    const imgs = [];
    messages.forEach((m) => {
      (m.attachments || []).forEach((att) => {
        if (
          att._id &&
          att.mimeType?.startsWith("image/") &&
          !fetchedPreviewsRef.current.has(att._id)
        ) {
          imgs.push(att);
        }
      });
    });
    if (imgs.length === 0) return;

    imgs.forEach(async (att) => {
      fetchedPreviewsRef.current.add(att._id);
      try {
        const res = await axios.get(
          `/api/admin/help/file/${att._id}/preview`,
          { responseType: "blob" }
        );
        const url = window.URL.createObjectURL(
          new Blob([res.data], { type: att.mimeType })
        );
        setImagePreviews((prev) => ({ ...prev, [att._id]: url }));
      } catch (_) {}
    });
  }, [messages]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, typingName]);

  // Live Socket.IO updates
  useEffect(() => {
    const SOCKET_URL =
      process.env.REACT_APP_SOCKET_URL || "http://localhost:5000";
    const socket = ioClient(SOCKET_URL, { withCredentials: true });
    socketRef.current = socket;

    const onConnect = () => {
      setSocketConnected(true);
      socket.emit("joinAdminRoom");
      fetchConversations({ silent: true });
      if (activeStaffId) {
        fetchMessages(activeStaffId, { silent: true });
      }
    };
    const onDisconnect = () => setSocketConnected(false);

    const onHelpUpdated = (payload) => {
      fetchConversations({ silent: true });
      window.dispatchEvent(new Event("adminHelpUpdated"));
      if (
        activeStaffId &&
        (!payload?.staffAdminId ||
          String(payload.staffAdminId) === String(activeStaffId) ||
          !isSuperAdmin)
      ) {
        fetchMessages(activeStaffId, { silent: true });
      }
    };

    const onTyping = (payload) => {
      if (
        activeStaffId &&
        String(payload?.staffAdminId) === String(activeStaffId) &&
        String(payload?.senderId) !== String(adminInfo?.id)
      ) {
        setTypingName(payload?.senderName || payload?.senderRole || "Typing");
      }
    };

    const onStopTyping = (payload) => {
      if (
        activeStaffId &&
        String(payload?.staffAdminId) === String(activeStaffId)
      ) {
        setTypingName(null);
      }
    };

    socket.on("connect", onConnect);
    socket.on("disconnect", onDisconnect);
    socket.on("admin_help_updated", onHelpUpdated);
    socket.on("admin_help_typing", onTyping);
    socket.on("admin_help_stop_typing", onStopTyping);

    return () => {
      socket.off("connect", onConnect);
      socket.off("disconnect", onDisconnect);
      socket.off("admin_help_updated", onHelpUpdated);
      socket.off("admin_help_typing", onTyping);
      socket.off("admin_help_stop_typing", onStopTyping);
      socket.disconnect();
    };
  }, [
    fetchConversations,
    fetchMessages,
    activeStaffId,
    isSuperAdmin,
    adminInfo?.id,
  ]);

  const emitTyping = (typing) => {
    if (!socketRef.current || !activeStaffId) return;
    socketRef.current.emit(
      typing ? "admin_help_typing" : "admin_help_stop_typing",
      {
        ticketId: String(activeStaffId),
        staffAdminId: String(activeStaffId),
        senderId: adminInfo?.id,
        senderName: adminInfo?.name || adminRole,
        senderRole: adminRole,
      }
    );
  };

  const handleTextareaChange = (e) => {
    const val = e.target.value;
    setMessageText(val);
    const el = e.target;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;

    emitTyping(true);
    if (typingTimerRef.current) clearTimeout(typingTimerRef.current);
    typingTimerRef.current = setTimeout(() => emitTyping(false), 1800);
  };

  const handleSend = async (e) => {
    e?.preventDefault?.();
    if (sending) return;
    if (isSuperAdmin && !selectedStaffId) return;

    const trimmed = messageText.trim();
    if (!trimmed && pendingFiles.length === 0) return;

    setSending(true);
    setErrorMsg("");
    emitTyping(false);

    try {
      const formData = new FormData();
      formData.append("message", trimmed);
      if (isSuperAdmin) {
        formData.append("staffAdminId", selectedStaffId);
      }
      if (replyingTo?._id) {
        formData.append(
          "replyTo",
          JSON.stringify({
            messageId: replyingTo._id,
            senderName: replyingTo.senderName,
            text:
              replyingTo.message ||
              (replyingTo.attachments?.length ? "Attachment" : ""),
          })
        );
      }
      pendingFiles.forEach((f) => formData.append("attachments", f));

      const { data } = await axios.post("/api/admin/help/chat/send", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      if (data?.success && data.message) {
        setMessages((prev) => [...prev, data.message]);
        setMessageText("");
        setPendingFiles([]);
        setReplyingTo(null);
        if (textareaRef.current) textareaRef.current.style.height = "auto";
        if (fileInputRef.current) fileInputRef.current.value = "";
        fetchConversations({ silent: true });
        window.dispatchEvent(new Event("adminHelpUpdated"));
      }
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || "Failed to send message.");
    } finally {
      setSending(false);
    }
  };

  const handleDeleteMessage = async (msg) => {
    if (!msg?._id || !msg?.ticketId || deletingId) return;
    setDeletingId(msg._id);
    try {
      const { data } = await axios.delete(
        `/api/admin/help/tickets/${msg.ticketId}/messages/${msg._id}`
      );
      if (data?.success) {
        setMessages((prev) => prev.filter((m) => m._id !== msg._id));
        fetchConversations({ silent: true });
        window.dispatchEvent(new Event("adminHelpUpdated"));
      }
    } catch (err) {
      setErrorMsg(err?.response?.data?.message || "Failed to delete message.");
    } finally {
      setDeletingId(null);
    }
  };

  const handleAttachmentAction = async (att, preview = false) => {
    try {
      const url = preview
        ? `/api/admin/help/file/${att._id}/preview`
        : `/api/admin/help/file/${att._id}`;
      const res = await axios.get(url, { responseType: "blob" });
      const blobUrl = window.URL.createObjectURL(
        new Blob([res.data], { type: att.mimeType || "application/octet-stream" })
      );
      if (preview) {
        const win = window.open(blobUrl, "_blank", "noopener,noreferrer");
        if (!win) {
          const a = document.createElement("a");
          a.href = blobUrl;
          a.download = att.fileName || "attachment";
          document.body.appendChild(a);
          a.click();
          a.remove();
        }
      } else {
        const a = document.createElement("a");
        a.href = blobUrl;
        a.download = att.fileName || "attachment";
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
    } catch (err) {
      console.error("Attachment error:", err);
      setErrorMsg("Unable to open attachment.");
    }
  };

  const toggleVoice = () => {
    const SpeechRecognition =
      window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      setErrorMsg("Voice input is not supported in this browser.");
      return;
    }
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }
    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = true;
    let baseText = messageText.trim();

    recognition.onresult = (e) => {
      let finalStr = "";
      let interimStr = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) finalStr += e.results[i][0].transcript;
        else interimStr += e.results[i][0].transcript;
      }
      if (finalStr) {
        baseText = baseText + (baseText ? " " : "") + finalStr;
        setMessageText(baseText + (interimStr ? " " + interimStr : ""));
      } else {
        setMessageText(baseText + (baseText ? " " : "") + interimStr);
      }
    };
    recognition.onend = () => setIsListening(false);
    recognition.onerror = () => setIsListening(false);

    recognitionRef.current = recognition;
    recognition.start();
    setIsListening(true);
  };

  const canSend =
    (messageText.trim().length > 0 || pendingFiles.length > 0) &&
    !sending &&
    (!isSuperAdmin || Boolean(selectedStaffId));

  return (
    <div className="max-w-6xl mx-auto font-poppins">
      {errorMsg && (
        <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setErrorMsg("");
                fetchConversations();
                if (activeStaffId) fetchMessages(activeStaffId);
              }}
              className="px-2.5 py-1 rounded-lg bg-red-100 hover:bg-red-200 text-red-700 font-semibold transition"
            >
              Retry
            </button>
            <button
              type="button"
              onClick={() => setErrorMsg("")}
              className="text-red-500 hover:text-red-700"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Normal Split Chat Window */}
      <div className="bg-white rounded-2xl border border-gray-200 shadow-sm flex overflow-hidden h-[calc(100vh-140px)] min-h-[540px]">
        {/* LEFT CONVERSATIONS SIDEBAR (Super Admin sees all Staff Admins) */}
        {isSuperAdmin && (
          <div
            className={`w-full md:w-[320px] border-r border-gray-200 flex flex-col bg-white shrink-0 ${
              mobileShowChat ? "hidden md:flex" : "flex"
            }`}
          >
            <div className="p-4 border-b border-gray-100 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-gray-900">Help Chats</h2>
                <span
                  className={`flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-full ${
                    socketConnected
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-gray-100 text-gray-500"
                  }`}
                >
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${
                      socketConnected ? "bg-emerald-500 animate-pulse" : "bg-gray-400"
                    }`}
                  />
                  {socketConnected ? "Live" : "Offline"}
                </span>
              </div>

              <div className="flex items-center gap-2 w-full rounded-xl border border-gray-200 bg-gray-50 focus-within:bg-white focus-within:border-indigo-500 focus-within:ring-2 focus-within:ring-indigo-100 px-3 py-2 transition-colors">
                <Search className="w-4 h-4 text-gray-400 shrink-0 pointer-events-none" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Search staff admin…"
                  aria-label="Search staff admin"
                  className="input-reset flex-1 min-w-0 w-full text-xs text-gray-800 placeholder:text-gray-400 outline-none bg-transparent"
                  style={{ marginTop: 0, paddingLeft: 0, paddingRight: 0 }}
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => setSearchTerm("")}
                    aria-label="Clear search"
                    className="shrink-0 text-gray-400 hover:text-gray-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap">
                {ROLE_FILTERS.map((rf) => (
                  <button
                    key={rf.key}
                    type="button"
                    onClick={() => setRoleFilter(rf.key)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition ${
                      roleFilter === rf.key
                        ? "bg-indigo-600 text-white"
                        : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                    }`}
                  >
                    {rf.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto divide-y divide-gray-100">
              {loadingConversations ? (
                <div className="flex items-center justify-center py-12 text-gray-400 text-xs">
                  <Loader2 className="w-4 h-4 animate-spin mr-2 text-indigo-600" />
                  Loading chats…
                </div>
              ) : conversations.length === 0 ? (
                <div className="py-12 px-5 text-center text-xs text-gray-400">
                  No staff admins found.
                </div>
              ) : (
                conversations.map((conv) => {
                  const isActive =
                    String(selectedStaffId) === String(conv.staffAdminId);
                  return (
                    <button
                      key={conv.staffAdminId}
                      type="button"
                      onClick={() => {
                        setSelectedStaffId(conv.staffAdminId);
                        setMobileShowChat(true);
                        setReplyingTo(null);
                        setTypingName(null);
                      }}
                      className={`w-full text-left px-4 py-3.5 flex items-center gap-3 transition hover:bg-indigo-50/40 ${
                        isActive ? "bg-indigo-50/70 border-l-4 border-l-indigo-600" : ""
                      }`}
                    >
                      <div className="w-10 h-10 rounded-full bg-gradient-to-br from-indigo-500 to-blue-600 text-white font-bold text-xs flex items-center justify-center shrink-0">
                        {getInitials(conv.name)}
                      </div>

                      <div className="flex-1 min-w-0">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-gray-900 truncate">
                            {conv.name}
                          </span>
                          <span className="text-[11px] text-gray-400 shrink-0">
                            {conv.lastMessage && conv.lastMessage !== "Message deleted"
                              ? formatListTime(conv.lastMessageAt)
                              : ""}
                          </span>
                        </div>

                        <div className="flex items-center justify-between gap-2 mt-0.5">
                          <span className="text-xs text-gray-500 truncate">
                            {conv.lastMessage && conv.lastMessage !== "Message deleted"
                              ? conv.lastMessage
                              : "Click to start chatting"}
                          </span>
                          {conv.unreadCount > 0 && (
                            <span className="min-w-[18px] h-[18px] px-1.5 rounded-full bg-indigo-600 text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                              {conv.unreadCount}
                            </span>
                          )}
                        </div>

                        <span
                          className={`inline-block mt-1 text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                            ROLE_BADGE_STYLES[conv.role] ||
                            "bg-gray-100 text-gray-700"
                          }`}
                        >
                          {conv.role}
                        </span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        )}

        {/* RIGHT: NORMAL CHAT WINDOW */}
        <div
          className={`flex-1 flex flex-col overflow-hidden ${
            isSuperAdmin && !mobileShowChat ? "hidden md:flex" : "flex"
          }`}
        >
          {isSuperAdmin && !selectedConversation ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center p-8 bg-gray-50">
              <div className="w-16 h-16 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center mb-3">
                <MessageCircle className="w-8 h-8" />
              </div>
              <h3 className="text-base font-bold text-gray-800">
                Select an Admin to Chat
              </h3>
              <p className="text-xs text-gray-500 max-w-sm mt-1">
                Choose any Operations, Support, or Finance Admin on the left to
                view or send messages.
              </p>
            </div>
          ) : (
            <>
              {/* Chat Header */}
              <div className="bg-gradient-to-r from-indigo-600 to-blue-600 text-white px-5 py-3.5 flex items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3 min-w-0">
                  {isSuperAdmin && (
                    <button
                      type="button"
                      onClick={() => setMobileShowChat(false)}
                      className="md:hidden p-1.5 rounded-lg hover:bg-white/20 transition"
                    >
                      <ArrowLeft className="w-4 h-4" />
                    </button>
                  )}

                  <div className="w-10 h-10 rounded-full bg-white/20 flex items-center justify-center font-bold text-sm shrink-0">
                    {isSuperAdmin ? (
                      getInitials(selectedConversation?.name)
                    ) : (
                      <ShieldCheck className="w-5 h-5" />
                    )}
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="font-bold text-sm sm:text-base truncate">
                        {isSuperAdmin
                          ? selectedConversation?.name
                          : formatBrandName(superAdminContact?.name) || "EDUTECHEX"}
                      </h2>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white/20 text-white">
                        {isSuperAdmin
                          ? selectedConversation?.role
                          : "Main Admin"}
                      </span>
                    </div>
                    <p className="text-blue-100 text-xs truncate">
                      {isSuperAdmin
                        ? selectedConversation?.email
                        : `Chatting as ${adminRole}`}
                    </p>
                  </div>
                </div>

                <span
                  className={`flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full shrink-0 ${
                    socketConnected
                      ? "bg-white/20 text-white"
                      : "bg-white/10 text-blue-100"
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      socketConnected ? "bg-emerald-300 animate-pulse" : "bg-amber-300"
                    }`}
                  />
                  {socketConnected ? "Online" : "Connecting"}
                </span>
              </div>

              {/* Messages Feed */}
              <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-4 bg-gray-50 space-y-2">
                {loadingMessages ? (
                  <div className="h-full flex items-center justify-center text-gray-400 text-sm">
                    <Loader2 className="w-5 h-5 animate-spin text-indigo-600 mr-2" />
                    Loading messages…
                  </div>
                ) : messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center py-12">
                    <div className="w-14 h-14 bg-indigo-100 rounded-full flex items-center justify-center mb-3">
                      <MessageCircle className="w-7 h-7 text-indigo-600" />
                    </div>
                    <p className="text-sm font-semibold text-gray-700">
                      No messages yet
                    </p>
                    <p className="text-xs text-gray-500 max-w-xs mt-1">
                      {isSuperAdmin
                        ? `Say hi to ${selectedConversation?.name} below.`
                        : "Write a message below to chat directly with the Super Admin."}
                    </p>
                  </div>
                ) : (
                  messages.map((msg, idx) => {
                    const isOwn = isSuperAdmin
                      ? msg.senderType === "super_admin"
                      : msg.senderType === "staff";
                    const prev = messages[idx - 1];
                    const showDate =
                      !prev ||
                      new Date(prev.createdAt).toDateString() !==
                        new Date(msg.createdAt).toDateString();
                    const canDelete = isOwn;

                    return (
                      <React.Fragment key={msg._id}>
                        {showDate && (
                          <div className="flex justify-center my-3">
                            <span className="px-3 py-1 rounded-full bg-white border border-gray-200 text-[11px] font-medium text-gray-500 shadow-sm">
                              {getDayLabel(msg.createdAt)}
                            </span>
                          </div>
                        )}

                        <div
                          className={`flex mb-2 group ${
                            isOwn ? "justify-end" : "justify-start"
                          }`}
                        >
                          <div
                            className={`max-w-[78%] sm:max-w-[70%] flex flex-col ${
                              isOwn ? "items-end" : "items-start"
                            }`}
                          >
                            {!isOwn && (
                              <span className="text-[11px] font-semibold text-gray-500 mb-1 px-1">
                                {formatBrandName(msg.senderName)} •{" "}
                                {msg.senderRole === "Super Admin"
                                  ? "Super Admin"
                                  : msg.senderRole}
                              </span>
                            )}

                            <div
                              className={`flex items-end gap-1.5 ${
                                isOwn ? "flex-row-reverse" : "flex-row"
                              }`}
                            >
                              <div
                                className={`px-4 py-2.5 rounded-2xl shadow-sm text-sm leading-relaxed ${
                                  isOwn
                                    ? "bg-gradient-to-br from-indigo-500 to-blue-600 text-white rounded-br-sm"
                                    : "bg-white text-gray-800 border border-gray-200 rounded-bl-sm"
                                }`}
                              >
                                {msg.replyTo && (
                                  <div
                                    className={`mb-2 px-2.5 py-1.5 rounded-lg text-xs border-l-2 ${
                                      isOwn
                                        ? "bg-white/15 border-white/70 text-white/95"
                                        : "bg-indigo-50 border-indigo-400 text-gray-700"
                                    }`}
                                  >
                                    <p className="font-semibold text-[11px]">
                                      {msg.replyTo.senderName || "Message"}
                                    </p>
                                    <p className="truncate opacity-90">
                                      {msg.replyTo.text || "Attachment"}
                                    </p>
                                  </div>
                                )}

                                {msg.message && (
                                  <p className="whitespace-pre-wrap break-words">
                                    {msg.message}
                                  </p>
                                )}

                                {Array.isArray(msg.attachments) &&
                                  msg.attachments.length > 0 && (
                                    <div className="mt-2 space-y-1.5">
                                      {msg.attachments.map((att) => {
                                        const previewSrc = imagePreviews[att._id];
                                        return (
                                          <div key={att._id} className="space-y-1">
                                            {att.mimeType?.startsWith("image/") &&
                                              previewSrc && (
                                                <img
                                                  src={previewSrc}
                                                  alt={att.fileName}
                                                  onClick={() =>
                                                    handleAttachmentAction(att, true)
                                                  }
                                                  className="max-h-52 rounded-xl cursor-pointer object-contain bg-black/5"
                                                />
                                              )}
                                            <button
                                              type="button"
                                              onClick={() =>
                                                handleAttachmentAction(
                                                  att,
                                                  att.mimeType === "application/pdf"
                                                )
                                              }
                                              className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium transition ${
                                                isOwn
                                                  ? "bg-white/15 hover:bg-white/25 text-white"
                                                  : "bg-gray-100 hover:bg-gray-200 text-gray-700"
                                              }`}
                                            >
                                              <FileText className="w-3.5 h-3.5 shrink-0" />
                                              <span className="max-w-[160px] truncate">
                                                {att.fileName}
                                              </span>
                                              {att.size > 0 && (
                                                <span className="opacity-70 text-[10px]">
                                                  ({formatBytes(att.size)})
                                                </span>
                                              )}
                                              <Download className="w-3 h-3 shrink-0" />
                                            </button>
                                          </div>
                                        );
                                      })}
                                    </div>
                                  )}

                                <div
                                  className={`flex items-center justify-end gap-1 mt-1 text-[10px] ${
                                    isOwn ? "text-blue-100" : "text-gray-400"
                                  }`}
                                >
                                  <span>{formatMsgTime(msg.createdAt)}</span>
                                  {isOwn && (
                                    <CheckCheck
                                      className={`w-3.5 h-3.5 ${
                                        (isSuperAdmin
                                          ? msg.readByStaff
                                          : msg.readBySuperAdmin)
                                          ? "text-sky-200"
                                          : "text-blue-200/60"
                                      }`}
                                    />
                                  )}
                                </div>
                              </div>

                              {/* Hover Actions */}
                              <div className="opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1 pb-1 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setReplyingTo(msg)}
                                  className="p-1.5 rounded-lg bg-white border border-gray-200 text-gray-500 hover:text-indigo-600 shadow-sm"
                                  title="Reply"
                                >
                                  <Reply className="w-3 h-3" />
                                </button>
                                {canDelete && (
                                  <button
                                    type="button"
                                    disabled={deletingId === msg._id}
                                    onClick={() => handleDeleteMessage(msg)}
                                    className="p-1.5 rounded-lg bg-white border border-gray-200 text-gray-400 hover:text-red-600 shadow-sm disabled:opacity-50"
                                    title="Delete"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            </div>
                          </div>
                        </div>
                      </React.Fragment>
                    );
                  })
                )}

                {typingName && (
                  <div className="flex items-center gap-2 text-xs text-indigo-600 px-2 py-1">
                    <span className="inline-flex gap-1">
                      <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce" />
                      <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce" />
                      <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce" />
                    </span>
                    <span>{typingName} is typing…</span>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>

              {/* Message Composer */}
              <form
                onSubmit={handleSend}
                className="bg-white border-t border-gray-200 px-4 py-3 space-y-2 shrink-0"
              >
                {replyingTo && (
                  <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-indigo-50 border-l-4 border-indigo-500 text-xs">
                    <div className="min-w-0">
                      <p className="font-semibold text-indigo-700">
                        Replying to {replyingTo.senderName}
                      </p>
                      <p className="text-gray-600 truncate">
                        {replyingTo.message || "Attachment"}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setReplyingTo(null)}
                      className="text-gray-400 hover:text-gray-700"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}

                {pendingFiles.length > 0 && (
                  <div className="flex flex-wrap gap-2">
                    {pendingFiles.map((file, idx) => (
                      <span
                        key={`${file.name}-${idx}`}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-medium border border-indigo-200"
                      >
                        <Paperclip className="w-3 h-3" />
                        <span className="max-w-[160px] truncate">{file.name}</span>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingFiles((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                          className="hover:text-red-600"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex items-end gap-2">
                  <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept="image/*,.pdf,.doc,.docx,.txt"
                    onChange={(e) =>
                      setPendingFiles(Array.from(e.target.files || []).slice(0, 3))
                    }
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="p-2.5 rounded-xl text-gray-500 hover:text-indigo-600 hover:bg-indigo-50 transition shrink-0"
                    title="Attach file (max 3, 10MB each)"
                  >
                    <Paperclip className="w-4 h-4" />
                  </button>

                  <button
                    type="button"
                    onClick={toggleVoice}
                    className={`p-2.5 rounded-xl transition shrink-0 ${
                      isListening
                        ? "bg-red-50 text-red-600 animate-pulse"
                        : "text-gray-500 hover:text-indigo-600 hover:bg-indigo-50"
                    }`}
                    title={isListening ? "Stop voice input" : "Voice to text"}
                  >
                    {isListening ? (
                      <MicOff className="w-4 h-4" />
                    ) : (
                      <Mic className="w-4 h-4" />
                    )}
                  </button>

                  <textarea
                    ref={textareaRef}
                    rows={1}
                    value={messageText}
                    onChange={handleTextareaChange}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        handleSend(e);
                      }
                    }}
                    placeholder={
                      isSuperAdmin
                        ? `Message ${selectedConversation?.name || "staff admin"}…`
                        : "Type a message to Super Admin…"
                    }
                    className="flex-1 resize-none rounded-xl border border-gray-200 px-3.5 py-2.5 text-sm outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-100 max-h-[120px]"
                  />

                  <button
                    type="submit"
                    disabled={!canSend}
                    className="inline-flex items-center justify-center p-2.5 sm:px-4 sm:py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-blue-600 text-white text-sm font-semibold shadow-sm hover:opacity-95 transition disabled:opacity-45 shrink-0"
                  >
                    {sending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Send className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
