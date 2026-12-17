import React, { useState, useEffect, useRef, useCallback } from "react";
import { Skeleton } from "antd";
import { useNavigate, useSearchParams } from "react-router-dom";
import Navbar from "./Navbar";
import Sidebar from "./Sidebar";
import BodyContent from "./BodyContent";
import { TabProvider, useTabContext } from "./UserHomePageContext/HomePageContext";
import axios from "../../../../api/axiosInstance";

import Chatbot from "../../../../components/Chatbot";
import UserTextChatbot from "../../../../components/UserTextChatbot";
import UserAgeGateConsent from "../SignUpLogin/UserProfileBuilding/UserAgeGateConsent";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faChevronLeft, faChevronRight } from "@fortawesome/free-solid-svg-icons";
import PendingApprovalCard from './PendingApprovalCard';
import { redirectToLoginAfterLogout } from "../../../../utils/domain";

const UserMainPageContent = () => {
  const { handleSelectTab, selectedTab } = useTabContext();

  const [userInfo, setUserInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isApproved, setIsApproved] = useState(false);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);           // mobile
  const [isDesktopSidebarOpen, setIsDesktopSidebarOpen] = useState(true); // desktop
  const [showUpgradePopup, setShowUpgradePopup] = useState(false);

  const [showTextChat, setShowTextChat] = useState(false);
  const [showReverifyModal, setShowReverifyModal] = useState(false);
  const [reverifySaving, setReverifySaving] = useState(false);
  const [popupDismissed, setPopupDismissed] = useState(false);
  const popupTimerRef = useRef(null);

  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialSearchParamsRef = useRef(searchParams);
  const handleSelectTabRef = useRef(handleSelectTab);
  useEffect(() => {
    handleSelectTabRef.current = handleSelectTab;
  }, [handleSelectTab]);

  useEffect(() => {
    const handleResize = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      if (mobile) setIsSidebarOpen(false);
    };
    const openTextChat = () => setShowTextChat(true);

    window.addEventListener("resize", handleResize);
    window.addEventListener("open-text-chat", openTextChat);
    return () => {
      window.removeEventListener("resize", handleResize);
      window.removeEventListener("open-text-chat", openTextChat);
    };
  }, []);

  useEffect(() => {
    const fetchUserInfo = async () => {
      try {
        const incomingToken =
          initialSearchParamsRef.current.get("authToken") ||
          initialSearchParamsRef.current.get("token");
        const incomingSession =
          initialSearchParamsRef.current.get("authSession") ||
          initialSearchParamsRef.current.get("sessionId");
        const incomingStudentData =
          initialSearchParamsRef.current.get("studentData");

        if (incomingToken) {
          localStorage.setItem("userToken", incomingToken);
          sessionStorage.setItem("userToken", incomingToken);
          if (incomingSession) {
            localStorage.setItem("sessionId", incomingSession);
          }
          if (incomingStudentData) {
            try {
              localStorage.setItem("studentInfo", incomingStudentData);
            } catch (_) {}
          }
          // Clean sensitive auth query parameters from browser address bar
          const newSearchParams = new URLSearchParams(window.location.search);
          newSearchParams.delete("authToken");
          newSearchParams.delete("token");
          newSearchParams.delete("authSession");
          newSearchParams.delete("sessionId");
          newSearchParams.delete("studentData");
          const cleanQuery = newSearchParams.toString();
          const cleanUrl = `${window.location.pathname}${cleanQuery ? `?${cleanQuery}` : ""}`;
          window.history.replaceState({}, document.title, cleanUrl);
        }

        let token = incomingToken || localStorage.getItem("userToken");
        if (!token) {
          token = sessionStorage.getItem("userToken");
          if (token) localStorage.setItem("userToken", token);
          if (!token) {
            redirectToLoginAfterLogout(navigate);
            return;
          }
        }

        const [profileRes, consentRes] = await Promise.all([
          axios.get("/api/users/profile", {
            headers: { Authorization: `Bearer ${token}` },
          }),
          axios.get("/api/user-age-gate-consent", {
            headers: { Authorization: `Bearer ${token}` },
          }),
        ]);

        setUserInfo(profileRes.data);

        // Keep localStorage synced so Navbar (and other components) see fresh data like planType
        const existingUserInfo = JSON.parse(localStorage.getItem("studentInfo") || localStorage.getItem("userInfo") || "{}");
        const updatedUserInfo = { ...existingUserInfo, ...profileRes.data };
        localStorage.setItem("studentInfo", JSON.stringify(updatedUserInfo));
        localStorage.setItem("userInfo", JSON.stringify(updatedUserInfo));
        window.dispatchEvent(new Event("userInfoUpdated"));

        const isSchoolAdminStudent = !!(
          profileRes.data.schoolAdmin ||
          profileRes.data.schoolAdminId ||
          profileRes.data.isB2B
        );

        const reverifyRequested =
          !!consentRes.data?.data?.reverificationRequested &&
          !profileRes.data.adminApproved;

        // School admin students are enrolled directly by their institution and go directly to the homepage
        if (isSchoolAdminStudent) {
          setIsApproved(true);
          setShowReverifyModal(false);
        } else {
          setIsApproved(reverifyRequested ? false : !!profileRes.data.adminApproved);
          setShowReverifyModal(reverifyRequested);
        }

        const openTab = initialSearchParamsRef.current.get("openTab");
        if (openTab) {
          handleSelectTabRef.current(openTab);
        }
      } catch (error) {
        console.error("Failed to fetch user info:", error);
        localStorage.removeItem("userToken");
        localStorage.removeItem("studentInfo");
        localStorage.removeItem("userInfo");
        localStorage.removeItem("sessionId");
        redirectToLoginAfterLogout(navigate);
      } finally {
        setLoading(false);
      }
    };
    fetchUserInfo();
  }, [navigate]);

  // Refresh approval status automatically while awaiting admin approval
  const refreshApprovalStatus = useCallback(async () => {
    try {
      const token = localStorage.getItem("userToken") || sessionStorage.getItem("userToken");
      if (!token) return;
      const [profileRes, consentRes] = await Promise.all([
        axios.get("/api/users/profile", {
          headers: { Authorization: `Bearer ${token}` },
        }),
        axios.get("/api/user-age-gate-consent", {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);
      setUserInfo(profileRes.data);
      const isSchoolAdminStudent = !!(
        profileRes.data.schoolAdmin ||
        profileRes.data.schoolAdminId ||
        profileRes.data.isB2B
      );
      if (isSchoolAdminStudent) {
        setIsApproved(true);
        setShowReverifyModal(false);
        return;
      }
      const reverifyRequested =
        !!consentRes.data?.data?.reverificationRequested &&
        !profileRes.data.adminApproved;
      setIsApproved(reverifyRequested ? false : !!profileRes.data.adminApproved);
      setShowReverifyModal(reverifyRequested);
    } catch (_) {}
  }, []);

  useEffect(() => {
    if (loading || isApproved) return;
    const onFocus = () => refreshApprovalStatus();
    window.addEventListener("focus", onFocus);
    const interval = setInterval(refreshApprovalStatus, 15000);
    return () => {
      window.removeEventListener("focus", onFocus);
      clearInterval(interval);
    };
  }, [loading, isApproved, refreshApprovalStatus]);

  useEffect(() => {
    if (!userInfo || userInfo.isPremium || (userInfo.planType && userInfo.planType !== "Free") || userInfo.isB2B || userInfo.schoolAdmin || popupDismissed) return;
    const initialDelay = setTimeout(() => {
      setShowUpgradePopup(true);
      popupTimerRef.current = setTimeout(() => setShowUpgradePopup(false), 10000);
    }, 60000);
    return () => {
      clearTimeout(initialDelay);
      clearTimeout(popupTimerRef.current);
    };
  }, [userInfo, popupDismissed]);

  const handleDismissPopup = () => {
    setShowUpgradePopup(false);
    setPopupDismissed(true);
    clearTimeout(popupTimerRef.current);
  };

  const handleToggleSidebar = () => setIsSidebarOpen((prev) => !prev);
  const handleCloseSidebar = () => setIsSidebarOpen(false);

  const handleReverifyComplete = async (payload) => {
    try {
      let token = localStorage.getItem("userToken") || sessionStorage.getItem("userToken");
      if (!token) { navigate("/user/login"); return; }
      setReverifySaving(true);
      const fd = new FormData();
      fd.append("ageCategory", "OVER_18");
      fd.append("ageGateCompleted", "true");
      fd.append("ageVerificationPhoto", payload.ageVerificationPhoto);
      await axios.post("/api/user-age-gate-consent", fd, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setShowReverifyModal(false);
      setIsApproved(false);
    } catch (err) {
      console.error("Reverification upload failed:", err);
    } finally {
      setReverifySaving(false);
    }
  };

  if (loading) {
    return <div className="p-6"><Skeleton active /></div>;
  }

  return (
    <>
      <div className="flex flex-col h-screen w-full max-w-full overflow-x-hidden font-poppins bg-gray-50">
        {/* Navbar */}
        <Navbar
          onToggleSidebar={handleToggleSidebar}
          isSidebarOpen={isSidebarOpen}
          onCloseSidebar={handleCloseSidebar}
        />

        {/* Layout: Sidebar + Content */}
        <div className="flex flex-1 min-w-0 overflow-hidden relative">

          {/* Sidebar */}
          <Sidebar
            isOpen={isSidebarOpen}
            isMobile={isMobile}
            onClose={handleCloseSidebar}
            isDesktopOpen={isDesktopSidebarOpen}
          />

          {/* Desktop chevron toggle button at sidebar boundary */}
          {selectedTab !== "assessment" && (
            <button
              onClick={() => setIsDesktopSidebarOpen((prev) => !prev)}
              className="hidden md:flex items-center justify-center absolute top-4 z-50
    w-6 h-6 rounded-full bg-white border border-gray-300 shadow-md
    hover:bg-purple-50 hover:border-purple-400 transition-all duration-200"
              style={{ left: isDesktopSidebarOpen ? "244px" : "52px" }}
            >
              <FontAwesomeIcon
                icon={isDesktopSidebarOpen ? faChevronLeft : faChevronRight}
                className="text-purple-600 text-xs"
              />
            </button>
          )}

          {/* Main content */}
         <main
  id="main-scroll-container"
  className={`flex-1 min-w-0 p-3 sm:p-4 relative ${
    !isApproved ? 'overflow-hidden' : 'overflow-y-auto overflow-x-hidden'
  }`}
>
            {/* Blur + block when not approved */}
            {!isApproved && (
              <div
                className="absolute inset-0 z-40 flex items-center justify-center p-3 sm:p-6 overflow-y-auto"
                style={{ backdropFilter: 'blur(6px)', backgroundColor: 'rgba(255,255,255,0.55)' }}
              >
                <PendingApprovalCard userInfo={userInfo} />
              </div>
            )}

            {/* Always render content underneath so blur shows something */}
            <div
  className={!isApproved ? 'pointer-events-none select-none overflow-hidden h-full w-full min-w-0' : 'h-full w-full min-w-0'}
  style={!isApproved ? { position: 'fixed', width: '100%' } : {}}
>
  <BodyContent />
</div>
          </main>
        </div>
      </div>

      {/* Upgrade popup */}
      {showUpgradePopup && (
        <div className="fixed bottom-6 right-4 left-4 sm:left-auto sm:right-6 z-50 bg-white border border-purple-300 shadow-xl rounded-xl p-4 max-w-xs sm:w-auto mx-auto sm:mx-0">
          <button
            onClick={handleDismissPopup}
            className="absolute top-2 right-3 text-gray-400 hover:text-gray-600 text-lg font-bold"
          >
            ×
          </button>
          <p className="text-sm text-gray-700 font-medium">
            Upgrade to Premium to apply for unlimited jobs, get priority listings, and exclusive opportunities.
          </p>
          <button
            onClick={() => {
              handleDismissPopup();
              handleSelectTab("premium");
            }}
            className="mt-3 w-full bg-purple-600 hover:bg-purple-700 text-white text-sm py-2 rounded-lg"
          >
            Upgrade Now
          </button>
        </div>
      )}

      {/* Reverify Modal */}
      <UserAgeGateConsent
        open={showReverifyModal}
        mode="REVERIFY_OVER18"
        userEmail={userInfo?.email || ""}
        onComplete={handleReverifyComplete}
        saving={reverifySaving}
      />

      {/* Chatbot widget */}
      {selectedTab !== "assessment" && (
        <>
          <Chatbot isTextChatOpen={showTextChat} />
          {showTextChat && <UserTextChatbot onClose={() => setShowTextChat(false)} />}
        </>
      )}
    </>
  );
};

const UserMainPage = () => (
  <TabProvider>
    <UserMainPageContent />
  </TabProvider>
);

export default UserMainPage;
