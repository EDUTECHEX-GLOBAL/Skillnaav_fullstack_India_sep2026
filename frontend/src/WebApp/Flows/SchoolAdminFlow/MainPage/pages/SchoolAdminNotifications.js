import React, { useEffect, useState, useCallback } from "react";
import axios from "../../../../../api/axiosInstance";
import { io as ioClient } from "socket.io-client";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faBell,
  faCheckCircle,
  faGraduationCap,
  faTrash,
  faSyncAlt,
  faArrowRight,
  faEllipsisV,
  faEnvelopeOpen,
  faEnvelope,
  faSchool,
} from "@fortawesome/free-solid-svg-icons";
import { useNavigate } from "react-router-dom";
import { resolveSchoolAdminIdAsync } from "../../utils/schoolAdminIdentity";

const SchoolAdminNotifications = () => {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filterTab, setFilterTab] = useState("all"); // "all" | "unread"
  const [openMenuId, setOpenMenuId] = useState(null);
  const navigate = useNavigate();

  const fetchNotifications = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const schoolAdminId = await resolveSchoolAdminIdAsync();
      if (!schoolAdminId) {
        setNotifications([]);
        return;
      }

      const [inAppRes, countRes] = await Promise.all([
        axios
          .get(`/api/notifications/${schoolAdminId}`)
          .catch(() => ({ data: { success: true, notifications: [] } })),
        axios
          .get(`/api/internship-queries/school-admin/${schoolAdminId}/counts`)
          .catch(() => ({ data: { counts: {}, totalUnread: 0, queries: [] } })),
      ]);

      const countData = countRes.data || {};
      let queriesList = Array.isArray(countData.queries) ? countData.queries : [];
      const countsObj = countData.counts || {};
      const totalUnread = Number(countData.totalUnread) || 0;

      if (queriesList.length === 0 && totalUnread > 0) {
        try {
          const summaryRes = await axios.get(
            `/api/internship-queries/school-admin/${schoolAdminId}/unread-summary`
          );
          if (Array.isArray(summaryRes.data?.queries) && summaryRes.data.queries.length > 0) {
            queriesList = summaryRes.data.queries;
          }
        } catch (_) {}
      }

      if (queriesList.length === 0 && totalUnread > 0) {
        queriesList = Object.entries(countsObj)
          .filter(([, unread]) => Number(unread) > 0)
          .map(([intId, unread]) => ({
            _id: intId,
            internshipId: intId,
            unreadCountForSchoolAdmin: Number(unread),
            studentName: "School Student",
            jobTitle: "Internship",
            lastMessage: "You have unread doubt messages from your student.",
            lastMessageAt: new Date().toISOString(),
          }));
      }

      const list = [];

      // 1. Live unread student doubts for this school admin
      queriesList.forEach((q) => {
        const unread = Number(q.unreadCountForSchoolAdmin) || 0;
        const intId = q.internshipId ? String(q.internshipId) : "";
        list.push({
          _id: `doubt-${q._id || intId}`,
          kind: "doubt",
          title:
            q.lastSenderRole === "partner"
              ? `Partner Reply • ${q.jobTitle || "Internship"}`
              : q.lastSenderRole === "admin"
              ? `Admin Support Reply • ${q.jobTitle || "Internship"}`
              : `Student Doubt • ${q.jobTitle || "Internship"}`,
          message: q.studentName
            ? `${q.studentName}: "${q.lastMessage || "Asked a question"}"`
            : `"${q.lastMessage || "Asked a question"}"`,
          isRead: unread === 0,
          type: "school",
          link: intId ? `/schooladmin/dashboard/internships?openDoubt=${intId}` : "",
          createdAt: q.lastMessageAt || new Date().toISOString(),
          raw: q,
        });
      });

      // 2. Stored in-app notifications (deduplicated against active doubt items)
      const activeDoubtIds = new Set(
        queriesList
          .filter((q) => q.internshipId)
          .map((q) => String(q.internshipId))
      );

      (inAppRes.data?.notifications || []).forEach((n) => {
        const isAlreadyRead = Boolean(n.isRead || n.read);
        if (n.link && n.link.includes("openDoubt")) {
          if (isAlreadyRead) return;
          const match = n.link.match(/openDoubt=([a-f0-9]{24})/i);
          const intId = match ? match[1] : null;
          if (intId && activeDoubtIds.has(intId)) {
            return;
          }
        }
        list.push({
          ...n,
          kind: "inapp",
          isRead: isAlreadyRead,
        });
      });

      list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      setNotifications(list);
    } catch (err) {
      console.error("Error fetching school admin notifications:", err);
      setError("Failed to load notifications.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchNotifications();
    const interval = setInterval(fetchNotifications, 15000);
    const SOCKET_URL = process.env.REACT_APP_SOCKET_URL || "http://localhost:5000";
    const socket = ioClient(SOCKET_URL, { withCredentials: true });
    let active = true;

    const handleConnect = async () => {
      const schoolAdminId = await resolveSchoolAdminIdAsync();
      if (active && schoolAdminId) socket.emit("joinSchoolAdminRoom", schoolAdminId);
    };
    const handleRefresh = () => fetchNotifications();

    socket.on("connect", handleConnect);
    socket.on("schoolAdminDoubtNotification", handleRefresh);
    socket.on("internshipQueryMessage", handleRefresh);
    window.addEventListener("schoolAdminQueriesRead", handleRefresh);

    return () => {
      active = false;
      clearInterval(interval);
      socket.off("connect", handleConnect);
      socket.off("schoolAdminDoubtNotification", handleRefresh);
      socket.off("internshipQueryMessage", handleRefresh);
      window.removeEventListener("schoolAdminQueriesRead", handleRefresh);
      socket.disconnect();
    };
  }, [fetchNotifications]);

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

  const markOneRead = useCallback(async (id, link = "") => {
    const isMessageAlert = String(id).startsWith("doubt-") || Boolean(link && link.includes("openDoubt"));
    setNotifications((prev) =>
      isMessageAlert
        ? prev.filter((n) => n._id !== id)
        : prev.map((n) => (n._id === id ? { ...n, isRead: true } : n))
    );
    if (!id || String(id).startsWith("doubt-")) {
      return;
    }
    try {
      await axios.put(`/api/notifications/read/${id}`);
      window.dispatchEvent(new CustomEvent("schoolAdminNotificationsUpdated"));
    } catch (_) {}
  }, []);

  const markOneUnread = useCallback((id) => {
    setNotifications((prev) =>
      prev.map((n) => (n._id === id ? { ...n, isRead: false } : n))
    );
  }, []);

  const markAllRead = async () => {
    setNotifications((prev) =>
      prev
        .filter((n) => !String(n._id).startsWith("doubt-") && !n.link?.includes("openDoubt"))
        .map((n) => ({ ...n, isRead: true }))
    );
    try {
      const schoolAdminId = await resolveSchoolAdminIdAsync();
      await axios.put("/api/notifications/read-all", {
        schoolAdminId,
        userId: schoolAdminId,
      });
      window.dispatchEvent(new CustomEvent("schoolAdminNotificationsUpdated"));
    } catch (_) {}
  };

  const clearRead = async () => {
    try {
      const schoolAdminId = await resolveSchoolAdminIdAsync();
      await axios.delete("/api/notifications/clear-read", {
        data: { schoolAdminId, userId: schoolAdminId },
      });
      window.dispatchEvent(new CustomEvent("schoolAdminNotificationsUpdated"));
    } catch (_) {}
    setNotifications((prev) => prev.filter((n) => !n.isRead));
  };

  const handleDelete = async (item, e) => {
    e?.stopPropagation();
    if (String(item._id).startsWith("doubt-")) {
      setNotifications((prev) => prev.filter((n) => n._id !== item._id));
      return;
    }
    try {
      await axios.delete(`/api/notifications/${item._id}`);
      setNotifications((prev) => prev.filter((n) => n._id !== item._id));
      window.dispatchEvent(new CustomEvent("schoolAdminNotificationsUpdated"));
    } catch (_) {}
  };

  const handleNotificationClick = (item) => {
    if (!item.isRead || String(item._id).startsWith("doubt-") || item.link?.includes("openDoubt")) {
      markOneRead(item._id, item.link);
    }

    if (item.link) {
      if (item.link.startsWith("http")) {
        window.open(item.link, "_blank", "noopener,noreferrer");
      } else {
        try {
          const urlObj = new URL(item.link, window.location.origin);
          const openDoubt = urlObj.searchParams.get("openDoubt");
          if (openDoubt) {
            sessionStorage.setItem("schoolAdminOpenDoubtsInternshipId", openDoubt);
            setTimeout(() => {
              window.dispatchEvent(
                new CustomEvent("schoolAdminOpenInternshipDoubts", {
                  detail: { internshipId: openDoubt },
                })
              );
            }, 150);
          }
        } catch (_) {}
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
    <div className="flex-1 overflow-y-auto bg-gray-50 p-4 sm:p-6 lg:p-8 font-poppins">
      <div className="max-w-4xl mx-auto">
        {/* Header matching User Flow Notifications style */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6 pb-4 border-b border-gray-200">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-teal-100 text-teal-700 flex items-center justify-center flex-shrink-0 shadow-xs">
              <FontAwesomeIcon icon={faBell} className="text-lg" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight">
                  Notifications
                </h1>
                {unreadCount > 0 && (
                  <span className="text-xs font-semibold bg-teal-600 text-white px-2.5 py-0.5 rounded-full shadow-xs">
                    {unreadCount} New
                  </span>
                )}
              </div>
              <p className="text-xs sm:text-sm text-gray-500 mt-0.5">
                School updates, student internship progress, and platform announcements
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
                    ? "bg-white text-teal-700 shadow-xs font-semibold"
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                All ({notifications.length})
              </button>
              <button
                onClick={() => setFilterTab("unread")}
                className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                  filterTab === "unread"
                    ? "bg-white text-teal-700 shadow-xs font-semibold"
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

        {/* States & List */}
        {loading ? (
          <div className="flex items-center gap-2 text-gray-500 text-sm mt-12 justify-center">
            <div className="w-5 h-5 border-2 border-teal-600 border-t-transparent rounded-full animate-spin" />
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
                    : "bg-gradient-to-r from-teal-50/70 via-slate-50/30 to-teal-50/70 border-teal-200 hover:border-teal-300 hover:shadow-sm"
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
                      <div className="w-9 h-9 rounded-full bg-teal-100 text-teal-700 flex items-center justify-center text-sm shadow-xs animate-pulse">
                        <FontAwesomeIcon
                          icon={
                            item.type === "certificate"
                              ? faGraduationCap
                              : item.type === "school"
                              ? faSchool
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
                          <span className="text-[10px] font-semibold uppercase tracking-wider bg-teal-600 text-white px-2 py-0.5 rounded-full flex-shrink-0 shadow-xs">
                            New
                          </span>
                        )}
                      </div>

                      {/* Options menu */}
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
                            ) : (
                              <button
                                onClick={() => {
                                  markOneRead(item._id);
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

                      {item.link && (
                        <span className="inline-flex items-center gap-1 text-xs font-semibold text-teal-600 hover:text-teal-800">
                          View Details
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
    </div>
  );
};

export default SchoolAdminNotifications;
