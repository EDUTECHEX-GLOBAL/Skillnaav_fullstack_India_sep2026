import React, { useEffect, useState, useCallback } from "react";
import axios from "../../../../api/axiosInstance";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faBell,
  faCheckCircle,
  faGraduationCap,
  faComments,
  faTrash,
  faSyncAlt,
  faArrowRight,
  faEllipsisV,
  faEnvelopeOpen,
  faEnvelope,
  faLifeRing,
} from "@fortawesome/free-solid-svg-icons";
import { useNavigate } from "react-router-dom";
import { io as ioClient } from "socket.io-client";
import { useTabContext } from "./UserHomePageContext/HomePageContext";

const AdminNotifications = () => {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filterTab, setFilterTab] = useState("all"); // "all" | "unread"
  const [openMenuId, setOpenMenuId] = useState(null);
  const navigate = useNavigate();
  const { handleSelectTab, canAccessTab } = useTabContext();
  const canViewInternshipFeed = canAccessTab("internship-posts");

  const fetchNotifications = useCallback(async ({ silent = false } = {}) => {
    try {
      if (!silent) {
        setLoading(true);
      }
      setError("");

      const [chatRes, doubtRes, helpRes, inAppRes] = await Promise.all([
        axios
          .get("/api/chats/unread/admin")
          .catch(() => ({ data: { totalUnread: 0, conversations: [] } })),
        axios
          .get("/api/internship-queries/admin/unread-summary")
          .catch(async () => {
            try {
              const countRes = await axios.get("/api/internship-queries/admin/counts");
              const countsObj = countRes.data?.counts || {};
              const totalUnread =
                countRes.data?.totalUnread ??
                Object.values(countsObj).reduce((s, n) => s + (Number(n) || 0), 0);
              const fallbackQueries = Object.entries(countsObj)
                .filter(([_, unread]) => Number(unread) > 0)
                .map(([intId, unread]) => ({
                  _id: intId,
                  internshipId: intId,
                  unreadCountForAdmin: Number(unread),
                  studentName: "Student Query",
                  jobTitle: "Internship",
                  lastMessage: "New student doubt query",
                  lastMessageAt: new Date().toISOString(),
                }));
              return { data: { totalUnread, queries: fallbackQueries } };
            } catch (_) {
              return { data: { totalUnread: 0, queries: [] } };
            }
          }),
        axios
          .get("/api/admin/help/chat/unread-summary")
          .catch(() => ({ data: { totalUnread: 0, items: [] } })),
        axios
          .get("/api/notifications/admin")
          .catch(() => ({ data: { notifications: [] } })),
      ]);

      const doubtData = doubtRes.data || {};
      let queriesList = Array.isArray(doubtData.queries) ? doubtData.queries : [];

      if (queriesList.length === 0) {
        try {
          const countRes = await axios.get("/api/internship-queries/admin/counts");
          const countsObj = countRes.data?.counts || {};
          const cTotal =
            countRes.data?.totalUnread ??
            Object.values(countsObj).reduce((s, n) => s + (Number(n) || 0), 0);
          if (cTotal > 0) {
            queriesList = Object.entries(countsObj)
              .filter(([_, unread]) => Number(unread) > 0)
              .map(([intId, unread]) => ({
                _id: intId,
                internshipId: intId,
                unreadCountForAdmin: Number(unread),
                studentName: "Student Query",
                jobTitle: "Internship",
                lastMessage: "New student doubt query",
                lastMessageAt: new Date().toISOString(),
              }));
          }
        } catch (_) {}
      }

      const list = [];

      // 1. Doubts & 2. Chat review (Operations & Super Admin only)
      if (canViewInternshipFeed) {
        queriesList.forEach((q) => {
          const isUnread = (Number(q.unreadCountForAdmin) || 0) > 0;
          list.push({
            _id: `doubt-${q._id || q.internshipId}`,
            kind: "doubt",
            title: `${q.lastSenderRole === "partner" ? "Partner Reply" : "Student Doubt"} • ${q.jobTitle || "Internship"}`,
            message: q.studentName
              ? `${q.studentName}: "${q.lastMessage || "Question asked"}"`
              : `"${q.lastMessage || "Question asked"}"`,
            isRead: !isUnread,
            unreadCount: q.unreadCountForAdmin || 0,
            createdAt: q.lastMessageAt || new Date().toISOString(),
            raw: q,
          });
        });

        (chatRes.data?.conversations || []).forEach((c) => {
          const isUnread = (Number(c.unreadCount) || 0) > 0;
          list.push({
            _id: `chat-${c.internshipId}`,
            kind: "chat",
            title: `Partner Chat • ${c.internship?.jobTitle || "Internship"}`,
            message: c.latestMessage?.message || c.latestMessage?.fileName || "New message from Partner",
            isRead: !isUnread,
            unreadCount: c.unreadCount || 0,
            createdAt: c.latestAt || new Date().toISOString(),
            raw: c,
          });
        });
      }

      // 3. Internal Help Chat Messages
      (helpRes.data?.items || []).forEach((h) => {
        const isUnread = (Number(h.unreadCount) || 0) > 0;
        if (!isUnread) return;
        list.push({
          _id: `help-${h.staffAdminId || h._id}`,
          kind: "help",
          title: `Help Message • ${h.senderName} (${h.senderRole})`,
          message: h.lastMessage || "New help message",
          isRead: false,
          unreadCount: h.unreadCount || 1,
          createdAt: h.lastMessageAt || new Date().toISOString(),
          raw: h,
        });
      });

      // 4. In-App Notifications
      (inAppRes.data?.notifications || []).forEach((n) => {
        list.push({
          _id: n._id,
          kind: "system",
          title: n.title || "Admin Notification",
          message: n.message || "",
          link: n.link || null,
          isRead: Boolean(n.isRead || n.read),
          unreadCount: n.isRead ? 0 : 1,
          createdAt: n.createdAt || new Date().toISOString(),
          raw: n,
        });
      });

      list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      setNotifications(list);
    } catch (err) {
      console.error("Error fetching admin notifications:", err);
      setError("Failed to load notifications.");
    } finally {
      setLoading(false);
    }
  }, [canViewInternshipFeed]);

  useEffect(() => {
    fetchNotifications();
    const handleExternalSync = () => fetchNotifications({ silent: true });
    window.addEventListener("adminQueriesRead", handleExternalSync);
    window.addEventListener("adminHelpUpdated", handleExternalSync);
    window.addEventListener("adminNotificationsUpdated", handleExternalSync);

    const SOCKET_URL = process.env.REACT_APP_SOCKET_URL || "http://localhost:5000";
    const socket = ioClient(SOCKET_URL, { withCredentials: true });
    socket.on("connect", () => socket.emit("joinAdminRoom"));
    socket.on("admin_help_updated", handleExternalSync);
    socket.on("chatUnreadUpdated", handleExternalSync);
    socket.on("internshipQueryMessage", handleExternalSync);

    const interval = setInterval(() => fetchNotifications({ silent: true }), 15000);
    return () => {
      window.removeEventListener("adminQueriesRead", handleExternalSync);
      window.removeEventListener("adminHelpUpdated", handleExternalSync);
      window.removeEventListener("adminNotificationsUpdated", handleExternalSync);
      socket.off("admin_help_updated", handleExternalSync);
      socket.off("chatUnreadUpdated", handleExternalSync);
      socket.off("internshipQueryMessage", handleExternalSync);
      socket.disconnect();
      clearInterval(interval);
    };
  }, [fetchNotifications]);

  // Close menus on outside click
  useEffect(() => {
    if (!openMenuId) return;
    const handleDocClick = () => setOpenMenuId(null);
    document.addEventListener("click", handleDocClick);
    return () => document.removeEventListener("click", handleDocClick);
  }, [openMenuId]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const displayedNotifications =
    filterTab === "unread"
      ? notifications.filter((n) => !n.isRead)
      : notifications;

  const persistNotificationRead = useCallback(async (item) => {
    if (!item) return;
    try {
      if (item.kind === "chat") {
        const internshipId = item.raw?.internshipId || String(item._id).replace(/^chat-/, "");
        if (internshipId) {
          await axios.patch("/api/chats/read", {
            internshipId,
            readerId: "admin",
          });
        }
      } else if (item.kind === "help") {
        const staffId =
          item.raw?.staffAdminId || String(item._id).replace(/^help-/, "");
        if (staffId) {
          await axios.patch(`/api/admin/help/chat/read/${staffId}`);
          window.dispatchEvent(new Event("adminHelpUpdated"));
        }
      } else if (item.kind === "doubt") {
        await axios.patch("/api/internship-queries/admin/read", {
          internshipId: item.raw?.internshipId,
          queryId: item.raw?._id,
        });
      } else if (item._id) {
        await axios.put(`/api/notifications/read/${item._id}`);
      }
      window.dispatchEvent(new Event("adminNotificationsUpdated"));
    } catch (_) {}
  }, []);

  const markOneRead = useCallback(
    async (item) => {
      const targetId = typeof item === "string" ? item : item?._id;
      if (!targetId) return;

      const isMessageItem =
        (typeof item === "object" &&
          item !== null &&
          (item.kind === "chat" || item.kind === "doubt" || item.kind === "help" || item.link?.includes("openDoubt"))) ||
        String(targetId).startsWith("doubt-") ||
        String(targetId).startsWith("chat-") ||
        String(targetId).startsWith("help-");

      setNotifications((prev) =>
        isMessageItem
          ? prev.filter((n) => n._id !== targetId)
          : prev.map((n) => (n._id === targetId ? { ...n, isRead: true, unreadCount: 0 } : n))
      );

      if (typeof item === "object" && item !== null) {
        await persistNotificationRead(item);
      } else if (!String(targetId).startsWith("doubt-") && !String(targetId).startsWith("chat-")) {
        await axios.put(`/api/notifications/read/${targetId}`).catch(() => {});
        window.dispatchEvent(new Event("adminNotificationsUpdated"));
      }
    },
    [persistNotificationRead]
  );

  const markOneUnread = useCallback((id) => {
    setNotifications((prev) =>
      prev.map((n) => (n._id === id ? { ...n, isRead: false, unreadCount: 1 } : n))
    );
    if (!String(id).startsWith("doubt-") && !String(id).startsWith("chat-")) {
      axios
        .put(`/api/notifications/unread/${id}`)
        .then(() => window.dispatchEvent(new Event("adminNotificationsUpdated")))
        .catch(() => {});
    }
  }, []);

  const markAllRead = async () => {
    setNotifications((prev) =>
      prev
        .filter((n) => n.kind !== "chat" && n.kind !== "doubt" && n.kind !== "help" && !n.link?.includes("openDoubt"))
        .map((n) => ({ ...n, isRead: true, unreadCount: 0 }))
    );
    await Promise.allSettled([
      axios.put("/api/notifications/read-all", { userId: "admin" }),
      axios.patch("/api/chats/read-all/admin"),
      axios.patch("/api/internship-queries/admin/read", {}),
      axios.patch("/api/admin/help/chat/read-all"),
    ]);
    window.dispatchEvent(new Event("adminNotificationsUpdated"));
    window.dispatchEvent(new Event("adminHelpUpdated"));
  };

  const clearRead = async () => {
    setNotifications((prev) => prev.filter((n) => !n.isRead));
    await axios
      .delete("/api/notifications/clear-read", {
        data: { userId: "admin" },
      })
      .catch(() => {});
    window.dispatchEvent(new Event("adminNotificationsUpdated"));
  };

  const handleDelete = async (item, e) => {
    e?.stopPropagation();
    setNotifications((prev) => prev.filter((n) => n._id !== item._id));
    if (item.kind === "chat" || item.kind === "doubt" || item.kind === "help") {
      await persistNotificationRead(item);
    } else if (item._id) {
      await axios.delete(`/api/notifications/${item._id}`).catch(() => {});
      window.dispatchEvent(new Event("adminNotificationsUpdated"));
    }
  };

  const handleNotificationClick = (item) => {
    if (!item.isRead) {
      markOneRead(item);
    }

    if (item.kind === "doubt") {
      if (!canViewInternshipFeed) return;
      const internshipId = item.raw?.internshipId || item.raw?._id;
      if (internshipId) {
        sessionStorage.setItem("adminOpenDoubtsInternshipId", internshipId);
        handleSelectTab("internship-posts");
        navigate("/admin-main-page/internship-posts");
        window.dispatchEvent(
          new CustomEvent("adminOpenInternshipDoubts", { detail: { internshipId } })
        );
      }
    } else if (item.kind === "chat") {
      if (!canViewInternshipFeed) return;
      const internshipId = item.raw?.internshipId || item.raw?.internship?._id;
      if (internshipId) {
        sessionStorage.setItem("adminOpenChatInternshipId", internshipId);
        handleSelectTab("internship-posts");
        navigate("/admin-main-page/internship-posts");
        window.dispatchEvent(
          new CustomEvent("adminOpenInternshipChat", { detail: { internshipId } })
        );
      }
    } else if (item.kind === "help") {
      const staffId =
        item.raw?.staffAdminId || String(item._id).replace(/^help-/, "");
      if (staffId) {
        sessionStorage.setItem("adminOpenHelpStaffId", staffId);
      }
      handleSelectTab("admin-help");
      navigate("/admin-main-page/help");
      window.dispatchEvent(
        new CustomEvent("adminOpenHelpChat", { detail: { staffAdminId: staffId } })
      );
    } else if (item.link) {
      if (item.link.startsWith("http")) {
        window.open(item.link, "_blank", "noopener,noreferrer");
      } else {
        navigate(item.link);
      }
    }
  };

  const formatTime = (value) => {
    if (!value) return "";
    try {
      const d = new Date(value);
      return d.toLocaleString([], {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch (_) {
      return "";
    }
  };

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-6 lg:p-8 font-poppins">
      {/* Header matching UserFlow / PartnerFlow */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-gray-200">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-indigo-100 text-indigo-700 flex items-center justify-center flex-shrink-0 shadow-xs">
            <FontAwesomeIcon icon={faBell} className="text-lg" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight">
                Notifications
              </h1>
              {unreadCount > 0 && (
                <span className="text-xs font-semibold bg-indigo-600 text-white px-2.5 py-0.5 rounded-full shadow-xs">
                  {unreadCount} New
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
              Recent student doubts, partner chats, and system updates
            </p>
          </div>
        </div>

        {/* Filter Tabs & Actions */}
        <div className="flex items-center flex-wrap gap-2.5">
          <div className="flex items-center bg-gray-100 p-1 rounded-xl text-xs sm:text-sm font-medium">
            <button
              onClick={() => setFilterTab("all")}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                filterTab === "all"
                  ? "bg-white text-indigo-700 shadow-xs font-semibold"
                  : "text-gray-600 hover:text-gray-900"
              }`}
            >
              All ({notifications.length})
            </button>
            <button
              onClick={() => setFilterTab("unread")}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                filterTab === "unread"
                  ? "bg-white text-indigo-700 shadow-xs font-semibold"
                  : "text-gray-600 hover:text-gray-900"
              }`}
            >
              Unread ({unreadCount})
            </button>
          </div>

          {unreadCount > 0 && (
            <button
              onClick={markAllRead}
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium bg-white text-gray-700 hover:bg-gray-50 border border-gray-200 hover:border-gray-300 px-3 py-1.5 rounded-xl shadow-xs transition active:scale-95 whitespace-nowrap cursor-pointer"
            >
              <FontAwesomeIcon icon={faSyncAlt} className="text-gray-500 text-xs" />
              <span>Mark all read</span>
            </button>
          )}

          {notifications.some((n) => n.isRead) && (
            <button
              onClick={clearRead}
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium bg-red-50 text-red-600 hover:bg-red-100 border border-red-200 px-3 py-1.5 rounded-xl shadow-xs transition active:scale-95 whitespace-nowrap cursor-pointer"
              title="Clear all read notifications"
            >
              <span>Clear read</span>
            </button>
          )}
        </div>
      </div>

      {/* Main List & States */}
      {loading ? (
        <div className="flex items-center gap-2 text-gray-500 text-sm mt-12 justify-center">
          <div className="w-5 h-5 border-2 border-indigo-600 border-t-transparent rounded-full animate-spin" />
          <span>Loading notifications...</span>
        </div>
      ) : error ? (
        <div className="p-4 bg-red-50 text-red-700 rounded-xl text-sm border border-red-200">
          {error}
        </div>
      ) : displayedNotifications.length === 0 ? (
        <div className="text-center py-20 bg-white rounded-2xl border border-gray-100 shadow-xs">
          <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-3">
            <FontAwesomeIcon icon={faCheckCircle} className="text-2xl" />
          </div>
          <h3 className="text-base font-semibold text-gray-800">All caught up!</h3>
          <p className="text-gray-500 text-xs sm:text-sm mt-1">
            {filterTab === "unread"
              ? "No unread notifications at the moment."
              : "No notifications to display."}
          </p>
        </div>
      ) : (
        <ul className="space-y-3.5 sm:space-y-4">
          {displayedNotifications.map((item) => (
            <li
              key={item._id}
              onClick={() => handleNotificationClick(item)}
              className={`p-4 sm:p-5 rounded-2xl transition-all duration-150 border cursor-pointer flex flex-col gap-2 relative ${
                item.isRead
                  ? "bg-white border-gray-200 hover:border-gray-300 hover:shadow-xs"
                  : "bg-gradient-to-r from-indigo-50/70 via-slate-50/30 to-indigo-50/70 border-indigo-200 hover:border-indigo-300 hover:shadow-sm"
              }`}
            >
              <div className="flex items-start gap-3 w-full">
                {/* Icon */}
                <div className="shrink-0 mt-0.5">
                  {item.isRead ? (
                    <div className="w-9 h-9 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center text-sm">
                      <FontAwesomeIcon icon={faCheckCircle} />
                    </div>
                  ) : (
                    <div className="w-9 h-9 rounded-full bg-indigo-100 text-indigo-700 flex items-center justify-center text-sm shadow-xs animate-pulse">
                      <FontAwesomeIcon
                        icon={
                          item.kind === "doubt"
                            ? faGraduationCap
                            : item.kind === "chat"
                            ? faComments
                            : item.kind === "help"
                            ? faLifeRing
                            : faBell
                        }
                      />
                    </div>
                  )}
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap min-w-0">
                      <h3
                        className={`text-sm sm:text-base leading-snug break-words ${
                          item.isRead
                            ? "text-gray-800 font-semibold"
                            : "text-gray-900 font-bold"
                        }`}
                      >
                        {item.title}
                      </h3>
                      {!item.isRead && (
                        <span className="text-[10px] font-semibold uppercase tracking-wider bg-indigo-600 text-white px-2 py-0.5 rounded-full flex-shrink-0 shadow-xs">
                          New
                        </span>
                      )}
                    </div>

                    {/* Ellipsis Action Menu */}
                    <div className="relative shrink-0">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMenuId((prev) => (prev === item._id ? null : item._id));
                        }}
                        className="p-1.5 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-lg transition"
                        title="Options"
                      >
                        <FontAwesomeIcon icon={faEllipsisV} className="text-xs" />
                      </button>

                      {openMenuId === item._id && (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="absolute right-0 top-8 bg-white border border-gray-200 rounded-xl shadow-lg z-20 py-1.5 w-40 text-xs font-medium text-gray-700 animate-fadeIn"
                        >
                          {item.isRead ? (
                            item.kind === "system" && (
                              <button
                                onClick={() => {
                                  markOneUnread(item._id);
                                  setOpenMenuId(null);
                                }}
                                className="w-full px-3 py-2 text-left hover:bg-gray-50 flex items-center gap-2"
                              >
                                <FontAwesomeIcon icon={faEnvelope} className="text-gray-400" />
                                Mark as unread
                              </button>
                            )
                          ) : (
                            <button
                              onClick={() => {
                                markOneRead(item);
                                setOpenMenuId(null);
                              }}
                              className="w-full px-3 py-2 text-left hover:bg-gray-50 flex items-center gap-2"
                            >
                              <FontAwesomeIcon icon={faEnvelopeOpen} className="text-gray-400" />
                              Mark as read
                            </button>
                          )}
                          <button
                            onClick={(e) => {
                              handleDelete(item, e);
                              setOpenMenuId(null);
                            }}
                            className="w-full px-3 py-2 text-left hover:bg-red-50 text-red-600 flex items-center gap-2"
                          >
                            <FontAwesomeIcon icon={faTrash} />
                            Delete
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {item.message && (
                    <p className="text-xs sm:text-sm text-gray-600 mt-1 leading-relaxed break-words">
                      {item.message}
                    </p>
                  )}

                  <div className="flex items-center justify-between gap-2 mt-2 pt-1">
                    <span className="text-[11px] text-gray-400 font-medium">
                      {formatTime(item.createdAt)}
                    </span>

                    {item.kind === "doubt" && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800">
                        View Doubt Query
                        <FontAwesomeIcon icon={faArrowRight} className="text-[10px]" />
                      </span>
                    )}

                    {item.kind === "chat" && (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 hover:text-indigo-800">
                        Open Chat
                        <FontAwesomeIcon icon={faArrowRight} className="text-[10px]" />
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default AdminNotifications;
