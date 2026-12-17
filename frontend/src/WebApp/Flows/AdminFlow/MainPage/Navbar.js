import React, { useState, useRef, useEffect, useCallback } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import {
  faBars,
  faUser,
  faSignOutAlt,
  faBell,
} from "@fortawesome/free-solid-svg-icons";
import { useNavigate } from "react-router-dom";
import logo from "../../../../assets/Edutech-logo.png";
import axios from "../../../../api/axiosInstance";
import { io as ioClient } from "socket.io-client";
import { useTabContext } from "./UserHomePageContext/HomePageContext";

export default function Navbar({ onToggleSidebar, showMenuToggle }) {
  const [open, setOpen] = useState(false);
  const [unreadSummary, setUnreadSummary] = useState({ totalUnread: 0, conversations: [] });
  const [unreadDoubts, setUnreadDoubts] = useState({ totalUnread: 0, queries: [] });
  const [helpNotifications, setHelpNotifications] = useState([]);
  const [inAppNotifications, setInAppNotifications] = useState([]);
  const ref = useRef();
  const notificationsRef = useRef();
  const nav = useNavigate();
  const { handleSelectTab, adminInfo, adminRole, canAccessTab } = useTabContext();

  useEffect(() => {
    const handler = (e) => {
      if (!ref.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const fetchAllNotifications = useCallback(async () => {
    try {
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
      let doubtsTotal = Number(doubtData.totalUnread) || 0;
      let queriesList = Array.isArray(doubtData.queries) ? doubtData.queries : [];

      if (doubtsTotal === 0 && queriesList.length === 0) {
        try {
          const countRes = await axios.get("/api/internship-queries/admin/counts");
          const countsObj = countRes.data?.counts || {};
          const cTotal =
            countRes.data?.totalUnread ??
            Object.values(countsObj).reduce((s, n) => s + (Number(n) || 0), 0);
          if (cTotal > 0) {
            doubtsTotal = cTotal;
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

      setUnreadSummary({
        totalUnread: chatRes.data?.totalUnread || 0,
        conversations: chatRes.data?.conversations || [],
      });
      setUnreadDoubts({
        totalUnread: doubtsTotal,
        queries: queriesList,
      });
      setHelpNotifications(Array.isArray(helpRes.data?.items) ? helpRes.data.items : []);
      setInAppNotifications(Array.isArray(inAppRes.data?.notifications) ? inAppRes.data.notifications : []);
    } catch (err) {
      console.error("fetchAllNotifications error:", err);
    }
  }, []);

  useEffect(() => {
    fetchAllNotifications();

    const SOCKET_URL = process.env.REACT_APP_SOCKET_URL || "http://localhost:5000";
    const socket = ioClient(SOCKET_URL, { withCredentials: true });

    const joinAdminRoom = () => socket.emit("joinAdminRoom");
    const handleChatUpdated = (payload) => {
      setUnreadSummary({
        totalUnread: payload?.totalUnread || 0,
        conversations: payload?.conversations || [],
      });
    };
    const handleDoubtUpdate = () => {
      fetchAllNotifications();
    };

    socket.on("connect", joinAdminRoom);
    socket.on("chatUnreadUpdated", handleChatUpdated);
    socket.on("internshipQueryMessage", handleDoubtUpdate);
    socket.on("adminDoubtNotification", handleDoubtUpdate);
    socket.on("admin_help_updated", handleDoubtUpdate);

    const handleWindowQueriesRead = () => fetchAllNotifications();
    window.addEventListener("adminQueriesRead", handleWindowQueriesRead);
    window.addEventListener("adminNotificationsUpdated", handleWindowQueriesRead);
    window.addEventListener("adminHelpUpdated", handleWindowQueriesRead);

    return () => {
      socket.off("connect", joinAdminRoom);
      socket.off("chatUnreadUpdated", handleChatUpdated);
      socket.off("internshipQueryMessage", handleDoubtUpdate);
      socket.off("adminDoubtNotification", handleDoubtUpdate);
      socket.off("admin_help_updated", handleDoubtUpdate);
      window.removeEventListener("adminQueriesRead", handleWindowQueriesRead);
      window.removeEventListener("adminNotificationsUpdated", handleWindowQueriesRead);
      window.removeEventListener("adminHelpUpdated", handleWindowQueriesRead);
      socket.disconnect();
    };
  }, [fetchAllNotifications]);

  const unifiedNotifications = (() => {
    const list = [];
    const canViewInternshipFeed = canAccessTab("internship-posts");

    // 1. Doubts
    if (canViewInternshipFeed) {
      (unreadDoubts.queries || []).forEach((item) => {
        const isUnread = (Number(item.unreadCountForAdmin) || 0) > 0;
        list.push({
          _id: `doubt-${item._id || item.internshipId}`,
          kind: "doubt",
          title: `${item.lastSenderRole === "partner" ? "Partner Reply" : "Student Doubt"} • ${item.jobTitle || "Internship"}`,
          message: item.studentName
            ? `${item.studentName}: "${item.lastMessage || "Question asked"}"`
            : `"${item.lastMessage || "Question asked"}"`,
          isRead: !isUnread,
          unreadCount: item.unreadCountForAdmin || 0,
          createdAt: item.lastMessageAt || new Date().toISOString(),
          raw: item,
        });
      });

      // 2. Chat
      (unreadSummary.conversations || []).forEach((item) => {
        const isUnread = (Number(item.unreadCount) || 0) > 0;
        list.push({
          _id: `chat-${item.internshipId}`,
          kind: "chat",
          title: `Partner Chat • ${item.internship?.jobTitle || "Internship"}`,
          message: item.latestMessage?.message || item.latestMessage?.fileName || "New message from Partner",
          isRead: !isUnread,
          unreadCount: item.unreadCount || 0,
          createdAt: item.latestAt || new Date().toISOString(),
          raw: item,
        });
      });
    }

    // 3. Internal Help Chat Messages
    (helpNotifications || []).forEach((item) => {
      const isUnread = (Number(item.unreadCount) || 0) > 0;
      if (!isUnread) return;
      list.push({
        _id: `help-${item.staffAdminId || item._id}`,
        kind: "help",
        title: `Help Message • ${item.senderName} (${item.senderRole})`,
        message: item.lastMessage || "New help message",
        isRead: false,
        unreadCount: item.unreadCount || 1,
        createdAt: item.lastMessageAt || new Date().toISOString(),
        raw: item,
      });
    });

    // 4. System / In-App Notifications
    (inAppNotifications || []).forEach((item) => {
      list.push({
        _id: item._id,
        kind: "system",
        title: item.title || "Admin Notification",
        message: item.message || "",
        isRead: Boolean(item.isRead || item.read),
        unreadCount: item.isRead || item.read ? 0 : 1,
        createdAt: item.createdAt || new Date().toISOString(),
        raw: item,
      });
    });

    list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    return list;
  })();

  const totalAllUnread = unifiedNotifications.filter((n) => !n.isRead).length;

  return (
    <header className="bg-white font-poppins text-gray-800 h-[72px] px-3 sm:px-6 border-b border-gray-300 sticky top-0 z-50 flex justify-between items-center gap-2 box-border flex-shrink-0">
      {/* Left */}
      <div className="flex items-center gap-2 sm:gap-3 pl-0 sm:pl-2 min-w-0 flex-shrink">
        {/* Mobile Hamburger only */}
        <button
          onClick={onToggleSidebar}
          className={`${showMenuToggle ? "flex" : "hidden"} w-10 h-10 rounded-full border border-gray-200 bg-white text-teal-600 hover:bg-teal-50 transition items-center justify-center shadow-sm shrink-0`}
        >
          <FontAwesomeIcon icon={faBars} className="text-lg" />
        </button>

        {/* Logo */}
        <img
          src={logo}
          alt="Edutechex Logo"
          className="h-[42px] sm:h-[46px] w-auto max-w-[160px] sm:max-w-[190px] object-contain ml-0.5 sm:ml-2"
        />
      </div>

      {/* Right */}
      <div className="flex items-center gap-3">
        <div className="relative" ref={notificationsRef}>
          <button
            onClick={() => {
              setOpen(false);
              handleSelectTab("notifications");
              nav("/admin-main-page/notifications");
            }}
            className="relative w-10 h-10 rounded-full bg-gray-100 hover:bg-gray-200 transition flex items-center justify-center cursor-pointer"
            aria-label="Open notifications"
          >
            <FontAwesomeIcon icon={faBell} className="text-gray-700 text-lg" />
            {totalAllUnread > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-red-600 text-white text-[11px] font-bold flex items-center justify-center border-2 border-white">
                {totalAllUnread > 99 ? "99+" : totalAllUnread}
              </span>
            )}
          </button>
        </div>

        <div className="relative" ref={ref}>
          <button
            onClick={() => setOpen((v) => !v)}
            className="w-10 h-10 rounded-full bg-gray-100 hover:bg-gray-200 transition flex items-center justify-center cursor-pointer"
          >
            <FontAwesomeIcon icon={faUser} className="text-gray-700 text-lg" />
          </button>

          {open && (
            <div className="absolute right-0 mt-3 w-56 bg-white border border-gray-200 rounded-2xl shadow-xl overflow-hidden z-50">
              <div className="px-4 py-3 border-b border-gray-100 bg-gray-50/70">
                <p className="text-sm font-semibold text-gray-800 truncate">
                  {adminInfo?.name || "Administrator"}
                </p>
                {adminInfo?.email && (
                  <p className="text-xs text-gray-500 truncate">{adminInfo.email}</p>
                )}
                <span className="inline-block mt-1.5 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700">
                  {adminRole}
                </span>
              </div>
              <button
                onClick={() => {
                  localStorage.removeItem("userInfo");
                  localStorage.removeItem("adminInfo");
                  localStorage.removeItem("adminToken");
                  sessionStorage.removeItem("adminSelectedTab");
                  nav("/admin/login");
                }}
                className="w-full flex items-center px-4 py-3 text-sm text-red-600 hover:bg-red-50 transition cursor-pointer"
              >
                <FontAwesomeIcon icon={faSignOutAlt} className="mr-3" />
                Logout
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
