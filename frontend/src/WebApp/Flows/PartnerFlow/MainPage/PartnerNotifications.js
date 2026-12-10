import React, { useEffect, useState, useCallback } from "react";
import axios from "../../../../api/axiosInstance";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faBell,
  faCheckCircle,
  faGraduationCap,
  faTrash,
  faSyncAlt,
  faArrowRight,
} from "@fortawesome/free-solid-svg-icons";
import { useNavigate } from "react-router-dom";
import { useTabContext } from "./UserHomePageContext/HomePageContext";

const PartnerNotifications = () => {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filterTab, setFilterTab] = useState("all"); // "all" | "unread"
  const navigate = useNavigate();
  const { handleSelectTab } = useTabContext();

  const getPartnerId = useCallback(() => {
    const direct =
      localStorage.getItem("partnerId") ||
      localStorage.getItem("partner_id") ||
      sessionStorage.getItem("partnerId");
    if (direct) return direct;

    for (const key of ["partnerInfo", "userInfo", "partnerData", "partner", "user"]) {
      try {
        const parsed = JSON.parse(localStorage.getItem(key) || sessionStorage.getItem(key) || "null");
        const id = parsed?._id || parsed?.id || parsed?.partnerId;
        if (id) return id;
      } catch (_) {}
    }
    return null;
  }, []);

  const fetchNotifications = useCallback(async () => {
    let partnerId = getPartnerId();
    if (!partnerId) {
      try {
        const token = localStorage.getItem("token");
        if (token) {
          const profRes = await axios.get("/api/partners/profile", {
            headers: { Authorization: `Bearer ${token}` },
          });
          const prof = profRes.data?.user || profRes.data;
          if (prof?._id) {
            partnerId = prof._id;
            localStorage.setItem("partnerId", prof._id);
          }
        }
      } catch (_) {}
    }

    if (!partnerId) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      const [chatRes, countRes, inAppRes] = await Promise.all([
        axios
          .get(`/api/chats/unread/partner/${partnerId}`)
          .catch(() => ({ data: { totalUnread: 0, conversations: [] } })),
        axios
          .get(`/api/internship-queries/partner/${partnerId}/counts`)
          .catch(() => ({ data: { counts: {}, totalUnread: 0, queries: [] } })),
        axios
          .get(`/api/notifications/${partnerId}`)
          .catch(() => ({ data: { notifications: [] } })),
      ]);

      const countData = countRes.data || {};
      const countsObj = countData.counts || {};
      const calculatedTotal = Object.values(countsObj).reduce(
        (sum, n) => sum + (Number(n) || 0),
        0
      );
      let doubtsTotal =
        countData.totalUnread !== undefined && countData.totalUnread !== null
          ? Number(countData.totalUnread)
          : calculatedTotal;

      let queriesList = Array.isArray(countData.queries) ? countData.queries : [];

      if (queriesList.length === 0 && doubtsTotal > 0) {
        try {
          const summaryRes = await axios.get(`/api/internship-queries/partner/${partnerId}/unread-summary`);
          if (Array.isArray(summaryRes.data?.queries) && summaryRes.data.queries.length > 0) {
            queriesList = summaryRes.data.queries;
          }
        } catch (_) {}
      }

      if (queriesList.length === 0 && doubtsTotal > 0) {
        queriesList = Object.entries(countsObj)
          .filter(([_, unread]) => Number(unread) > 0)
          .map(([intId, unread]) => ({
            _id: intId,
            internshipId: intId,
            unreadCountForPartner: Number(unread),
            studentName: "Student Query",
            jobTitle: "Internship",
            lastMessage: "You have unread doubts from student(s).",
            lastMessageAt: new Date().toISOString(),
          }));
      }

      const list = [];

      // 1. Doubts
      queriesList.forEach((q) => {
        const isUnread = (Number(q.unreadCountForPartner) || 0) > 0;
        list.push({
          _id: `doubt-${q._id || q.internshipId}`,
          kind: "doubt",
          title: `Student Doubt • ${q.jobTitle || "Internship"}`,
          message: q.studentName
            ? `${q.studentName}: "${q.lastMessage || "Asked a question"}"`
            : `"${q.lastMessage || "Asked a question"}"`,
          isRead: !isUnread,
          unreadCount: q.unreadCountForPartner || 0,
          createdAt: q.lastMessageAt || new Date().toISOString(),
          raw: q,
        });
      });

      // 2. Chat reviews
      (chatRes.data?.conversations || []).forEach((c) => {
        const isUnread = (Number(c.unreadCount) || 0) > 0;
        list.push({
          _id: `chat-${c.internshipId}`,
          kind: "chat",
          title: `Admin Review Chat • ${c.internship?.jobTitle || "Internship"}`,
          message: c.latestMessage?.message || c.latestMessage?.fileName || "New message from Admin",
          isRead: !isUnread,
          unreadCount: c.unreadCount || 0,
          createdAt: c.latestAt || new Date().toISOString(),
          raw: c,
        });
      });

      // 3. In-App Notifications
      (inAppRes.data?.notifications || []).forEach((notif) => {
        const isAlreadyRead = Boolean(notif.isRead || notif.read);
        if (notif.link && notif.link.includes("openDoubt")) {
          if (isAlreadyRead) return;
          const match = notif.link.match(/openDoubt=([a-f0-9]{24})/i);
          const intId = match ? match[1] : null;
          if (intId && list.some((x) => x.raw?.internshipId === intId)) {
            return;
          }
        }
        list.push({
          _id: `inapp-${notif._id}`,
          kind: "inapp",
          title: notif.title || "Notification",
          message: notif.message,
          isRead: isAlreadyRead,
          unreadCount: isAlreadyRead ? 0 : 1,
          createdAt: notif.createdAt,
          link: notif.link,
          raw: notif,
        });
      });

      list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
      setNotifications(list);
    } catch (err) {
      console.error("fetchPartnerNotifications error:", err);
      setError("Failed to fetch notifications");
    } finally {
      setLoading(false);
    }
  }, [getPartnerId]);

  useEffect(() => {
    fetchNotifications();
    const handleExternalSync = () => fetchNotifications();
    window.addEventListener("partnerQueriesRead", handleExternalSync);
    return () => {
      window.removeEventListener("partnerQueriesRead", handleExternalSync);
    };
  }, [fetchNotifications]);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  const persistPartnerNotificationRead = useCallback(
    async (item) => {
      if (!item) return;
      const partnerId = getPartnerId();
      try {
        if (item.kind === "chat") {
          const internshipId = item.raw?.internshipId || String(item._id).replace(/^chat-/, "");
          if (internshipId && partnerId) {
            await axios.patch("/api/chats/read", {
              internshipId,
              readerId: partnerId,
            });
          }
        } else if (item.kind === "doubt" && partnerId) {
          await axios.patch(`/api/internship-queries/partner/${partnerId}/read`, {
            internshipId: item.raw?.internshipId,
            queryId: item.raw?._id,
          });
        } else if (item.kind === "inapp" && item.raw?._id) {
          await axios.put(`/api/notifications/read/${item.raw._id}`);
        }
        window.dispatchEvent(new Event("partnerNotificationsUpdated"));
      } catch (_) {}
    },
    [getPartnerId]
  );

  const markAllRead = async () => {
    const partnerId = getPartnerId();
    setNotifications((prev) =>
      prev
        .filter((n) => n.kind !== "chat" && n.kind !== "doubt" && !n.link?.includes("openDoubt"))
        .map((n) => ({ ...n, isRead: true, unreadCount: 0 }))
    );
    if (partnerId) {
      await Promise.allSettled([
        axios.put("/api/notifications/read-all", { partnerId }),
        axios.patch(`/api/chats/read-all/partner/${partnerId}`),
        axios.patch(`/api/internship-queries/partner/${partnerId}/read`, {}),
      ]);
      window.dispatchEvent(new Event("partnerNotificationsUpdated"));
    }
  };

  const clearRead = async () => {
    const partnerId = getPartnerId();
    setNotifications((prev) => prev.filter((n) => !n.isRead));
    if (partnerId) {
      await axios
        .delete("/api/notifications/clear-read", { data: { partnerId } })
        .catch(() => {});
      window.dispatchEvent(new Event("partnerNotificationsUpdated"));
    }
  };

  const handleDeleteItem = async (item, e) => {
    e?.stopPropagation();
    setNotifications((prev) => prev.filter((n) => n._id !== item._id));
    if (item.kind === "inapp" && item.raw?._id) {
      await axios.delete(`/api/notifications/${item.raw._id}`).catch(() => {});
      window.dispatchEvent(new Event("partnerNotificationsUpdated"));
    } else if (item.kind === "chat" || item.kind === "doubt") {
      await persistPartnerNotificationRead(item);
    }
  };

  const handleNotificationClick = (item) => {
    const isMessageItem =
      item.kind === "chat" || item.kind === "doubt" || Boolean(item.link?.includes("openDoubt"));

    if (isMessageItem) {
      setNotifications((prev) => prev.filter((n) => n._id !== item._id));
      persistPartnerNotificationRead(item);
    } else if (!item.isRead) {
      setNotifications((prev) =>
        prev.map((n) => (n._id === item._id ? { ...n, isRead: true, unreadCount: 0 } : n))
      );
      persistPartnerNotificationRead(item);
    }

    if (item.kind === "doubt") {
      const internshipId = item.raw?.internshipId;
      if (internshipId) {
        sessionStorage.setItem("partnerOpenDoubtsInternshipId", internshipId);
        handleSelectTab("applications");
        navigate("/partner-main-page/applications");
        window.dispatchEvent(
          new CustomEvent("partnerOpenInternshipDoubts", { detail: { internshipId } })
        );
      }
    } else if (item.kind === "chat") {
      const internshipId = item.raw?.internshipId;
      if (internshipId) {
        sessionStorage.setItem("partnerOpenChatInternshipId", internshipId);
        handleSelectTab("messages");
        navigate("/partner-main-page/messages");
        window.dispatchEvent(
          new CustomEvent("partnerOpenInternshipChat", { detail: { internshipId } })
        );
      }
    } else if (item.link) {
      if (item.link.includes("openDoubt")) {
        const match = item.link.match(/openDoubt=([a-f0-9]{24})/i);
        const intId = match ? match[1] : null;
        if (intId) {
          sessionStorage.setItem("partnerOpenDoubtsInternshipId", intId);
          handleSelectTab("applications");
          navigate("/partner-main-page/applications");
          window.dispatchEvent(
            new CustomEvent("partnerOpenInternshipDoubts", { detail: { internshipId: intId } })
          );
          return;
        }
      }
      navigate(item.link);
    }
  };

  const displayedNotifications =
    filterTab === "unread"
      ? notifications.filter((n) => !n.isRead)
      : notifications;

  return (
    <div className="p-2 sm:p-4 md:p-6 min-h-screen font-poppins bg-gradient-to-br from-white via-slate-100 to-slate-200 max-w-4xl mx-auto">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5 flex-wrap">
            <div className="w-8 h-8 sm:w-9 sm:h-9 rounded-xl bg-teal-100 text-teal-700 flex items-center justify-center flex-shrink-0">
              <FontAwesomeIcon icon={faBell} className="text-base" />
            </div>
            <h1 className="text-xl sm:text-2xl font-bold text-gray-900 tracking-tight">
              Notifications
            </h1>
            {unreadCount > 0 && (
              <span className="inline-flex items-center text-xs font-semibold bg-teal-600 text-white px-2.5 py-0.5 rounded-full shadow-xs flex-shrink-0">
                {unreadCount} New
              </span>
            )}
          </div>
          <p className="text-xs sm:text-sm text-gray-500 mt-1 pl-0.5">
            Recent student doubts, admin reviews, and updates
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          {/* All / Unread Filter Tabs */}
          <div className="flex items-center bg-gray-200/80 p-1 rounded-xl text-xs font-semibold">
            <button
              onClick={() => setFilterTab("all")}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                filterTab === "all"
                  ? "bg-white text-teal-700 shadow-xs"
                  : "text-gray-600 hover:text-gray-900"
              }`}
            >
              All ({notifications.length})
            </button>
            <button
              onClick={() => setFilterTab("unread")}
              className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer ${
                filterTab === "unread"
                  ? "bg-white text-teal-700 shadow-xs"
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
              aria-label="Mark all as read"
            >
              <FontAwesomeIcon icon={faSyncAlt} className="text-xs text-gray-500" />
              <span>Mark all read</span>
            </button>
          )}

          {notifications.some((n) => n.isRead) && (
            <button
              onClick={clearRead}
              className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-medium bg-red-50 text-red-600 hover:bg-red-100 border border-red-200 px-3 py-1.5 rounded-xl shadow-xs transition active:scale-95 whitespace-nowrap cursor-pointer"
              title="Clear all read notifications"
            >
              <FontAwesomeIcon icon={faTrash} className="text-xs" />
              <span>Clear read</span>
            </button>
          )}
        </div>
      </div>

      {/* States */}
      {loading ? (
        <div className="flex items-center gap-2 text-gray-500 text-sm mt-10 justify-center">
          <div className="w-4 h-4 border-2 border-teal-600 border-t-transparent rounded-full animate-spin" />
          Loading notifications...
        </div>
      ) : error ? (
        <div className="text-red-500 font-medium text-sm text-center py-8">{error}</div>
      ) : displayedNotifications.length === 0 ? (
        <div className="text-center py-16 bg-white rounded-2xl border border-gray-200 shadow-xs">
          <FontAwesomeIcon icon={faCheckCircle} className="text-4xl text-emerald-400 mx-auto mb-3" />
          <p className="text-gray-500 text-sm font-medium">
            {filterTab === "unread"
              ? "You're all caught up — no unread notifications."
              : "You're all caught up — no notifications."}
          </p>
        </div>
      ) : (
        <ul className="space-y-3 sm:space-y-3.5">
          {displayedNotifications.map((notification) => (
            <li
              key={notification._id}
              onClick={() => handleNotificationClick(notification)}
              className={`p-4 sm:p-5 rounded-2xl shadow-xs flex flex-col transition-all duration-150 border cursor-pointer ${
                notification.isRead
                  ? "bg-white border-gray-200 hover:border-gray-300 hover:shadow-sm"
                  : "bg-gradient-to-r from-teal-50/70 via-emerald-50/30 to-teal-50/70 border-teal-300 hover:border-teal-400 hover:shadow-sm"
              }`}
            >
              <div className="flex items-start gap-3.5 w-full">
                {/* Status Icon */}
                <div className="flex-shrink-0 mt-0.5">
                  {notification.isRead ? (
                    <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center text-sm">
                      <FontAwesomeIcon icon={faCheckCircle} />
                    </div>
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-teal-100 text-teal-700 flex items-center justify-center text-sm shadow-xs animate-pulse">
                      <FontAwesomeIcon icon={notification.kind === "doubt" ? faGraduationCap : faBell} />
                    </div>
                  )}
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap min-w-0">
                      <h3
                        className={`text-sm sm:text-base font-semibold leading-snug break-words ${
                          notification.isRead ? "text-gray-800" : "text-gray-900 font-bold"
                        }`}
                      >
                        {notification.title}
                      </h3>
                      {!notification.isRead && (
                        <span className="text-[10px] font-semibold uppercase tracking-wider bg-teal-600 text-white px-2 py-0.5 rounded-full flex-shrink-0 shadow-xs">
                          New
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={(e) => handleDeleteItem(notification, e)}
                      className="p-1.5 -mr-1 -mt-1 rounded-lg text-gray-400 hover:text-red-500 hover:bg-red-50 transition-colors flex-shrink-0"
                      title="Remove notification"
                    >
                      <FontAwesomeIcon icon={faTrash} className="text-xs" />
                    </button>
                  </div>

                  <p
                    className={`text-xs sm:text-sm mt-1.5 leading-relaxed break-words ${
                      notification.isRead ? "text-gray-600" : "text-gray-800 font-medium"
                    }`}
                  >
                    {notification.message}
                  </p>

                  <div className="mt-2.5 flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-[11px] text-gray-400">
                      {new Date(notification.createdAt).toLocaleString()}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs text-teal-700 font-semibold hover:underline">
                      View details <FontAwesomeIcon icon={faArrowRight} className="text-[10px]" />
                    </span>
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

export default PartnerNotifications;
