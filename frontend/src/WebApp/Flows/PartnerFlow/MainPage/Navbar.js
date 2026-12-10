// frontend/src/WebApp/Flows/PartnerFlow/MainPage/Navbar.jsx
import React, { useState, useRef, useEffect, useCallback } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faSignOutAlt, faBars, faBell, faUser } from "@fortawesome/free-solid-svg-icons";
import logo from "../../../../assets/Edutech-logo.png";
import defaultCompanyLogo from "../../../../assets/default-company-logo.png";

import { useTabContext } from "./UserHomePageContext/HomePageContext";
import { useNavigate } from "react-router-dom";
import axios from "../../../../api/axiosInstance";
import { io as ioClient } from "socket.io-client";

// Feedback
import { useFeedback } from "../../../../context/FeedbackContext";
import { partnerFlowQuestions } from "../../../../components/FeedbackModal/questionSets";

const Navbar = ({ onToggleSidebar, isSidebarOpen, onCloseSidebar }) => {
  const { handleSelectTab } = useTabContext();
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [unreadSummary, setUnreadSummary] = useState({ totalUnread: 0, conversations: [] });
  const [unreadDoubts, setUnreadDoubts] = useState({ totalUnread: 0, queries: [] });
  const [inAppNotifications, setInAppNotifications] = useState([]);
  const [userInfo, setUserInfo] = useState({ name: "", email: "", planType: "", profileImage: "" });
  const dropdownRef = useRef(null);
  const navigate = useNavigate();

  const { openFeedback } = useFeedback();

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

  const fetchUnreadSummary = useCallback(async (explicitPartnerId) => {
    let partnerId = explicitPartnerId || getPartnerId();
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

    if (!partnerId) return;

    try {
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

      // If queries array is empty but there are unread doubts in countsObj:
      if (queriesList.length === 0 && doubtsTotal > 0) {
        try {
          const summaryRes = await axios.get(`/api/internship-queries/partner/${partnerId}/unread-summary`);
          if (Array.isArray(summaryRes.data?.queries) && summaryRes.data.queries.length > 0) {
            queriesList = summaryRes.data.queries;
            doubtsTotal = Number(summaryRes.data.totalUnread) || doubtsTotal;
          }
        } catch (_) {}
      }

      // If queriesList is still empty but doubtsTotal > 0, generate fallback items so user can click to open doubts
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

      setUnreadSummary({
        totalUnread: chatRes.data?.totalUnread || 0,
        conversations: chatRes.data?.conversations || [],
      });
      setUnreadDoubts({
        totalUnread: doubtsTotal,
        queries: queriesList,
      });
      if (inAppRes.data?.notifications) {
        setInAppNotifications(inAppRes.data.notifications);
      }
    } catch (err) {
      console.error("fetchPartnerUnreadSummary:", err);
    }
  }, [getPartnerId]);

  // Read from localStorage on mount
  useEffect(() => {
    try {
      const storedUserInfo = (JSON.parse(localStorage.getItem("partnerInfo")) || JSON.parse(localStorage.getItem("userInfo")));
      if (storedUserInfo) {
        setUserInfo(storedUserInfo);
      }
    } catch (err) {
      console.warn("Failed reading userInfo from localStorage", err);
    }
  }, []);

  // Fetch premium status from backend and sync localStorage & state
  const fetchPremiumStatus = useCallback(async () => {
    try {
      // Login saves the token under the key "token" (plain string, no JSON).
      const token = localStorage.getItem("token");
      if (!token) return;

      const { data } = await axios.get("/api/partners/profile", {
        headers: { Authorization: `Bearer ${token}` },
      });

      // Accept flexible backend shape: { user: {...} } or the profile object directly
      const resp = data?.user ? data.user : data;
      if (!resp) return;

      if (resp._id) {
        localStorage.setItem("partnerId", resp._id);
      }

      const existingInfo = JSON.parse(localStorage.getItem("partnerInfo")) || JSON.parse(localStorage.getItem("userInfo")) || {};
      const updatedUser = {
        ...existingInfo,
        _id:               resp._id          || existingInfo._id,
        isPremium:         resp.isPremium,
        planType:          resp.planType,
        premiumExpiration: resp.premiumExpiration,
        name:              resp.name         ?? undefined,
        email:             resp.email        ?? undefined,
        profileImage:      resp.profileImage ?? undefined,
      };

      // Remove undefined keys so they don't accidentally overwrite existing values
      Object.keys(updatedUser).forEach((k) => updatedUser[k] === undefined && delete updatedUser[k]);

      localStorage.setItem("partnerInfo", JSON.stringify(updatedUser));
      setUserInfo((prev) => ({ ...prev, ...updatedUser }));

      // Fetch unread summary immediately with the verified partner ID
      if (resp._id) {
        fetchUnreadSummary(resp._id);
      }
    } catch (error) {
      console.error("Failed to fetch premium status:", error);
      if (error?.response?.status === 401) {
        localStorage.removeItem("token");
        localStorage.removeItem("partnerToken");
        localStorage.removeItem("sessionId");
        localStorage.removeItem("userInfo");
        localStorage.removeItem("partnerInfo");
        localStorage.removeItem("adminApproved");
        localStorage.removeItem("partnerId");
        localStorage.removeItem("loginTime");
        sessionStorage.removeItem("partnerSelectedTab");
        navigate("/partner/login");
      }
    }
  }, [navigate, fetchUnreadSummary]);

  // Sync on mount, on tab focus, on localStorage change, and on custom partnerUpdated events
  useEffect(() => {
    fetchPremiumStatus();
    fetchUnreadSummary();

    const onFocus = () => {
      fetchPremiumStatus();
      fetchUnreadSummary();
    };
    window.addEventListener("focus", onFocus);

    const onStorage = (e) => {
      if (e.key === "userInfo") {
        try {
          const newVal = JSON.parse(e.newValue);
          if (newVal) setUserInfo(newVal);
        } catch (_) {}
      }
    };
    window.addEventListener("storage", onStorage);

    // Dispatched by PartnerPremiumPage (onApprove success) and by socket handler below
    const onPartnerUpdatedEvent = (e) => {
      try {
        const updated = e?.detail;
        if (updated) setUserInfo((prev) => ({ ...prev, ...updated }));
      } catch (_) {}
    };
    window.addEventListener("partnerUpdated", onPartnerUpdatedEvent);

    return () => {
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("storage", onStorage);
      window.removeEventListener("partnerUpdated", onPartnerUpdatedEvent);
    };
  }, [fetchPremiumStatus, fetchUnreadSummary]);

  // Real-time partner update listener (Socket.IO)
  useEffect(() => {
    const partnerId = getPartnerId();
    if (!partnerId) return;

    const SOCKET_URL = process.env.REACT_APP_SOCKET_URL || "http://localhost:5000";
    const socket = ioClient(SOCKET_URL, { withCredentials: true });

    const handleConnect = () => {
      socket.emit("joinPartnerRoom", { partnerId });
    };

    const onPartnerUpdated = (payload) => {
      try {
        if (!payload || payload.partnerId !== partnerId) return;

        const existing = (() => {
          try { return (JSON.parse(localStorage.getItem("partnerInfo")) || JSON.parse(localStorage.getItem("userInfo"))) || {}; } catch { return {}; }
        })();
        const updated = {
          ...existing,
          isPremium:         payload.isPremium,
          planType:          payload.planType,
          premiumExpiration: payload.premiumExpiration,
        };

        localStorage.setItem("partnerInfo", JSON.stringify(updated));
        setUserInfo(updated);
        window.dispatchEvent(new CustomEvent("partnerUpdated", { detail: updated }));
      } catch (err) {
        console.error("Error handling partner:updated payload", err);
      }
    };

    const onUnreadUpdated = (payload) => {
      setUnreadSummary({
        totalUnread: payload?.totalUnread || 0,
        conversations: payload?.conversations || [],
      });
    };

    const onDoubtUpdate = () => {
      fetchUnreadSummary();
    };

    socket.on("connect", handleConnect);
    socket.on("partner:updated", onPartnerUpdated);
    socket.on("chatUnreadUpdated", onUnreadUpdated);
    socket.on("internshipQueryMessage", onDoubtUpdate);

    const onQueriesRead = () => fetchUnreadSummary();
    window.addEventListener("partnerQueriesRead", onQueriesRead);
    window.addEventListener("partnerNotificationsUpdated", onQueriesRead);

    // Guaranteed fallback polling every 10 seconds
    const pollTimer = setInterval(() => {
      fetchUnreadSummary();
    }, 10000);

    return () => {
      socket.off("connect", handleConnect);
      socket.off("partner:updated", onPartnerUpdated);
      socket.off("chatUnreadUpdated", onUnreadUpdated);
      socket.off("internshipQueryMessage", onDoubtUpdate);
      window.removeEventListener("partnerQueriesRead", onQueriesRead);
      window.removeEventListener("partnerNotificationsUpdated", onQueriesRead);
      clearInterval(pollTimer);
      socket.disconnect();
    };
  }, [getPartnerId, fetchUnreadSummary]);

  const unifiedNotifications = (() => {
    const list = [];

    // 1. Doubts
    (unreadDoubts.queries || []).forEach((item) => {
      const isUnread = (Number(item.unreadCountForPartner) || 0) > 0;
      list.push({
        _id: `doubt-${item._id || item.internshipId}`,
        kind: "doubt",
        title: `Student Doubt • ${item.jobTitle || "Internship"}`,
        message: item.studentName
          ? `${item.studentName}: "${item.lastMessage || "Asked a question"}"`
          : `"${item.lastMessage || "Asked a question"}"`,
        isRead: !isUnread,
        unreadCount: item.unreadCountForPartner || 0,
        createdAt: item.lastMessageAt || new Date().toISOString(),
        raw: item,
      });
    });

    // 2. Chat review
    (unreadSummary.conversations || []).forEach((item) => {
      const isUnread = (Number(item.unreadCount) || 0) > 0;
      list.push({
        _id: `chat-${item.internshipId}`,
        kind: "chat",
        title: `Admin Review Chat • ${item.internship?.jobTitle || "Internship"}`,
        message: item.latestMessage?.message || item.latestMessage?.fileName || "New message from Admin",
        isRead: !isUnread,
        unreadCount: item.unreadCount || 0,
        createdAt: item.latestAt || new Date().toISOString(),
        raw: item,
      });
    });

    // 3. In-App Notifications
    (inAppNotifications || []).forEach((item) => {
      const isAlreadyRead = Boolean(item.isRead || item.read);
      if (item.link && item.link.includes("openDoubt")) {
        if (isAlreadyRead) return;
        const match = item.link.match(/openDoubt=([a-f0-9]{24})/i);
        const intId = match ? match[1] : null;
        if (intId && list.some((x) => x.raw?.internshipId === intId)) {
          return;
        }
      }
      list.push({
        _id: `inapp-${item._id}`,
        kind: "inapp",
        title: item.title || "Notification",
        message: item.message,
        isRead: isAlreadyRead,
        unreadCount: isAlreadyRead ? 0 : 1,
        createdAt: item.createdAt,
        link: item.link,
        raw: item,
      });
    });

    list.sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0));
    return list;
  })();

  const totalUnreadCount =
    unifiedNotifications.filter((n) => !n.isRead).length ||
    (unreadSummary.totalUnread + unreadDoubts.totalUnread);

  const handleUserClick = (e) => {
    e?.stopPropagation();
    if (onCloseSidebar) onCloseSidebar();
    setIsDropdownOpen((prev) => !prev);
  };

  // Actual logout clears session and navigates away
  const performLogout = async () => {
    const sessionId = localStorage.getItem("sessionId");
    // Read token from the correct key "token" (plain string)
    const token = localStorage.getItem("token");

    if (sessionId && token) {
      try {
        await axios.post(
          "/api/sessions/logout",
          { sessionId },
          { headers: { Authorization: `Bearer ${token}` } },
        );
      } catch (err) {
        console.warn("Logout session API failed:", err?.response?.data || err?.message || err);
        // Continue with client-side logout regardless
      }
    }

    try {
      // Remove "token" (the key Login actually writes), not the non-existent "userToken"
      localStorage.removeItem("token");
      localStorage.removeItem("sessionId");
      localStorage.removeItem("userInfo");
      localStorage.removeItem("adminApproved");
      localStorage.removeItem("partnerId");
      localStorage.removeItem("loginTime");
      sessionStorage.removeItem("partnerSelectedTab");
    } catch (err) {
      console.warn("LocalStorage cleanup error:", err);
    }

    navigate("/partner/login");
  };

  // When logout is clicked: gate behind feedback modal if required
  const handleLogoutTrigger = async () => {
    const loginTime = Number(localStorage.getItem("loginTime"));
    const oneMinutePassed = !isNaN(loginTime) && (Date.now() - loginTime >= 60000);

    if (!oneMinutePassed) {
      return performLogout();
    }

    const sessionUser = (() => {
      try { return (JSON.parse(localStorage.getItem("partnerInfo")) || JSON.parse(localStorage.getItem("userInfo"))); } catch { return null; }
    })();
    const userId = sessionUser?._id;

    if (!userId) {
      openFeedback({
        flow: "partner",
        questions: partnerFlowQuestions,
        triggerInfo: { type: "logout", page: window.location.pathname },
        user: null,
        postSubmitCallback: () => performLogout(),
      });
      return;
    }

    try {
      const resp = await axios.get("/api/feedback/check", {
        params: { userId, flow: "partner" },
      });
      if (resp.data?.alreadySubmitted) {
        performLogout();
        return;
      }
    } catch (err) {
      console.warn("Feedback check failed, opening modal anyway");
    }

    openFeedback({
      flow: "partner",
      questions: partnerFlowQuestions,
      triggerInfo: { type: "logout", page: window.location.pathname },
      user: sessionUser,
      postSubmitCallback: () => performLogout(),
    });
  };

  // Close dropdowns when mobile sidebar opens
  useEffect(() => {
    if (isSidebarOpen) {
      setIsDropdownOpen(false);
    }
  }, [isSidebarOpen]);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("touchstart", handleClickOutside);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("touchstart", handleClickOutside);
    };
  }, []);

  const isPremiumExpired = userInfo.isPremium && userInfo.planType !== "Freemium" && userInfo.premiumExpiration && new Date(userInfo.premiumExpiration) <= new Date();
  const displayPlan = isPremiumExpired ? "Expired" : (userInfo.planType || "Loading");

  return (
    <header className="bg-white font-poppins text-gray-800 h-[72px] px-3 sm:px-6 border-b border-gray-300 sticky top-0 z-50 flex justify-between items-center gap-2 box-border flex-shrink-0">
      {/* Left: Logo + hamburger */}
      <div className="flex items-center gap-2 sm:gap-3 pl-0 sm:pl-2 min-w-0 flex-shrink">
        <button
          onClick={() => {
            setIsDropdownOpen(false);
            if (onToggleSidebar) onToggleSidebar();
          }}
          className="lg:hidden w-10 h-10 rounded-full border border-gray-200 bg-white text-teal-600 hover:bg-teal-50 transition flex items-center justify-center shadow-sm shrink-0"
          aria-label="Toggle navigation menu"
        >
          <FontAwesomeIcon icon={faBars} className="text-lg" />
        </button>
        <img
          src={logo}
          alt="Edutechex Logo"
          className="h-[42px] sm:h-[46px] w-auto max-w-[150px] sm:max-w-[190px] object-contain ml-0.5 sm:ml-2"
        />
      </div>

      {/* Right: User info + dropdown */}
      <div className="relative flex items-center gap-2 sm:gap-3 ml-auto shrink-0">
        {userInfo.name && (
          <div className="order-2 hidden md:flex flex-col items-end max-w-[130px] lg:max-w-[200px] min-h-[40px] justify-center">
            <span className="text-gray-800 text-sm font-medium truncate w-full text-right" title={userInfo.name}>
              {userInfo.name}
            </span>
            <span
              className={`mt-0.5 px-2 py-0.5 text-xs font-medium rounded-full transition-opacity duration-200 truncate
                ${displayPlan ? "opacity-100" : "opacity-0"}
                ${
                  isPremiumExpired                ? "bg-red-100 text-red-700"       :
                  displayPlan === "Freemium"      ? "bg-gray-200 text-gray-700"     :
                  displayPlan === "Premium Basic" ? "bg-purple-200 text-purple-800" :
                  displayPlan === "Premium Plus"  ? "bg-orange-200 text-orange-800" :
                                                    "bg-gray-100 text-gray-500"
                }`}
            >
              {displayPlan}
            </span>
          </div>
        )}

        {/* Unread message notifications */}
        <div className="relative order-1">
          <button
            onClick={() => {
              setIsDropdownOpen(false);
              if (onCloseSidebar) onCloseSidebar();
              handleSelectTab("notifications");
              navigate("/partner-main-page/notifications");
            }}
            className="relative focus:outline-none w-10 h-10 flex items-center justify-center rounded-full bg-gray-100 hover:bg-gray-200 transition shrink-0 cursor-pointer"
            aria-label="Open notifications"
          >
            <FontAwesomeIcon icon={faBell} className="text-gray-700 text-lg" />
            {totalUnreadCount > 0 && (
              <span className="absolute -top-1 -right-1 min-w-[20px] h-5 px-1 rounded-full bg-red-600 text-white text-[11px] font-bold flex items-center justify-center border-2 border-white shadow-xs">
                {totalUnreadCount > 99 ? "99+" : totalUnreadCount}
              </span>
            )}
          </button>
        </div>

        {/* Profile image / fallback icon */}
        <button onClick={handleUserClick} className="order-3 focus:outline-none w-10 h-10 flex items-center justify-center rounded-full bg-gray-100 hover:bg-gray-200 transition shrink-0 overflow-hidden">
          {userInfo.profileImage ? (
            <img
              src={userInfo.profileImage}
              alt="Profile"
              className="w-full h-full rounded-full object-cover"
            />
          ) : (
            <FontAwesomeIcon icon={faUser} className="text-gray-700 text-lg" />
          )}
        </button>

        {/* Dropdown */}
        {isDropdownOpen && (
          <div ref={dropdownRef} className="absolute right-0 top-full mt-2 bg-white shadow-xl rounded-2xl border border-gray-200 z-50 w-[calc(100vw-24px)] sm:w-auto sm:min-w-[19rem] max-w-sm overflow-hidden">
            {/* Profile header */}
            <div className="px-4 py-3 border-b rounded-t-xl bg-white">
              <div className="flex items-center gap-3 text-black">
                <div className="h-12 w-12 rounded-full overflow-hidden border border-gray-300">
                  <img
                    src={userInfo.profileImage || defaultCompanyLogo}
                    alt="User"
                    className="h-full w-full object-cover"
                  />
                </div>
                <span className="block text-sm font-medium whitespace-nowrap" title={userInfo.email}>
                  {userInfo.email}
                </span>
              </div>
            </div>

            {/* Logout */}
            <button
              onClick={handleLogoutTrigger}
              className="w-full flex items-center gap-2 px-4 py-3 text-sm text-red-600 hover:bg-red-50 transition rounded-b-xl"
            >
              <div className="flex-shrink-0 w-6 h-6 flex items-center justify-center">
                <FontAwesomeIcon icon={faSignOutAlt} className="w-5 h-5" />
              </div>
              <span>Logout</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
};

export default Navbar;
