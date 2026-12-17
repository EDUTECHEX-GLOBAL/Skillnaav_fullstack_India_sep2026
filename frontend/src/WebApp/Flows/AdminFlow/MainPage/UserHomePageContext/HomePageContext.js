import React, { createContext, useEffect, useState, useContext, useCallback } from 'react';
import { useLocation, useNavigate } from "react-router-dom";
import axios from "../../../../../api/axiosInstance";
import {
  resolveAdminRole,
  getDefaultTabForRole,
  canAccessTab as canRoleAccessTab,
} from "../adminPermissions";

const UserHomePageContext = createContext();
const DEFAULT_TAB = "home";
const ADMIN_SELECTED_TAB_KEY = "adminSelectedTab";
const ADMIN_BASE_PATH = "/admin-main-page";

const readStoredAdminInfo = () => {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem("adminInfo");
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};
const VALID_TABS = new Set([
  "home",
  "user-management",
  "school-accounts",
  "analytics",
  "settings-platform",
  "settings-roles",
  "settings-security",
  "bin",
  "partner-accounts",
  "internship-posts",
  "certificate-approvals",
  "internship-payments",
  "partner-payments",
  "feedback-list",
  "user-feedback",
  "partner-feedback",
  "school-feedback",
  "subscription-overview",
  "student-subscriptions",
  "partner-subscriptions",
  "school-admin-subscriptions",
  "admin-support",
  "support-Partner-admins",
  "support-tickets",
  "support-school-students",
  "support-school-admins",
  "admin-help",
  "notifications",
]);

const TAB_ROUTE_SEGMENTS = {
  home: "dashboard",
  "user-management": "user-management",
  "school-accounts": "school-accounts",
  analytics: "analytics",
  "settings-platform": "settings/platform",
  "settings-roles": "settings/roles",
  "settings-security": "settings/security",
  bin: "bin",
  "partner-accounts": "partner-accounts",
  "internship-posts": "internship-posts",
  "certificate-approvals": "certificate-approvals",
  "internship-payments": "internship-payments",
  "partner-payments": "partner-payments",
  "feedback-list": "feedback-list",
  "user-feedback": "user-feedback",
  "partner-feedback": "partner-feedback",
  "school-feedback": "school-feedback",
  "subscription-overview": "subscriptions",
  "student-subscriptions": "subscriptions/students",
  "partner-subscriptions": "subscriptions/partners",
  "school-admin-subscriptions": "subscriptions/schools",
  "admin-support": "support/all",
  "support-Partner-admins": "support/partners",
  "support-tickets": "support/students",
  "support-school-students": "support/school-students",
  "support-school-admins": "support/school-admins",
  "admin-help": "help",
  notifications: "notifications",
};

const normalizePath = (path = "") => {
  const cleanedPath = path.replace(/\/+$/, "");
  return cleanedPath || "/";
};

const TAB_PATHS = Object.fromEntries(
  Object.entries(TAB_ROUTE_SEGMENTS).map(([tab, segment]) => [
    tab,
    `${ADMIN_BASE_PATH}/${segment}`,
  ])
);

const getTabFromPathname = (pathname = "") => {
  const normalizedPath = normalizePath(pathname);

  if (normalizedPath === ADMIN_BASE_PATH) {
    return DEFAULT_TAB;
  }

  const matchedTab = Object.entries(TAB_PATHS).find(([, path]) => path === normalizedPath);
  return matchedTab ? matchedTab[0] : null;
};

export const TabProvider = ({ children }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const [adminInfo, setAdminInfo] = useState(() => readStoredAdminInfo());
  const adminRole = resolveAdminRole(adminInfo);
  const roleDefaultTab = getDefaultTabForRole(adminRole);

  const [selectedTab, setSelectedTab] = useState(() => {
    if (typeof window === "undefined") return roleDefaultTab;

    const tabFromPath = getTabFromPathname(window.location.pathname);
    if (tabFromPath && canRoleAccessTab(adminRole, tabFromPath)) {
      return tabFromPath;
    }

    const savedTab = window.sessionStorage.getItem(ADMIN_SELECTED_TAB_KEY);
    if (VALID_TABS.has(savedTab) && canRoleAccessTab(adminRole, savedTab)) {
      return savedTab;
    }

    return roleDefaultTab;
  });
  const [savedJobs, setSavedJobs] = useState([]);
  const [applications, setApplications] = useState([]);

  // Keep admin role & sliding session token synced with backend /api/admin/me
  useEffect(() => {
    if (typeof window === "undefined") return;
    let isMounted = true;

    const syncAdminSession = async () => {
      const token = window.localStorage.getItem("adminToken");
      if (!token || token === "null" || token === "undefined") {
        window.localStorage.removeItem("adminToken");
        window.localStorage.removeItem("adminInfo");
        window.sessionStorage.removeItem(ADMIN_SELECTED_TAB_KEY);
        if (isMounted) navigate("/admin/login", { replace: true });
        return;
      }

      try {
        const { data } = await axios.get("/api/admin/me", {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!isMounted || !data) return;

        if (data.token) {
          window.localStorage.setItem("adminToken", data.token);
        }
        const nextInfo = {
          id: data.id,
          name: data.name,
          email: data.email,
          isAdmin: Boolean(data.isAdmin),
          role: data.role || (data.isAdmin ? "Super Admin" : "Support Admin"),
          pic: data.pic,
        };
        window.localStorage.setItem("adminInfo", JSON.stringify(nextInfo));
        setAdminInfo(nextInfo);
      } catch (err) {
        const status = err?.response?.status;
        if (status === 401 || err?.response?.data?.code === "ADMIN_ACCOUNT_INACTIVE") {
          window.localStorage.removeItem("adminToken");
          window.localStorage.removeItem("adminInfo");
          window.sessionStorage.removeItem(ADMIN_SELECTED_TAB_KEY);
          if (isMounted) navigate("/admin/login", { replace: true });
        }
      }
    };

    syncAdminSession();
    const keepAliveTimer = window.setInterval(syncAdminSession, 10 * 60 * 1000);

    return () => {
      isMounted = false;
      window.clearInterval(keepAliveTimer);
    };
  }, [navigate]);

  const canAccessTab = useCallback(
    (tab) => canRoleAccessTab(adminRole, tab),
    [adminRole]
  );

  const handleSelectTab = useCallback(
    (tab) => {
      if (!VALID_TABS.has(tab)) return;
      const targetTab = canRoleAccessTab(adminRole, tab) ? tab : roleDefaultTab;

      setSelectedTab(targetTab);

      const currentPath = normalizePath(location.pathname);
      const nextPath = TAB_PATHS[targetTab] || ADMIN_BASE_PATH;

      if (currentPath !== nextPath) {
        navigate(nextPath);
      }
    },
    [adminRole, roleDefaultTab, location.pathname, navigate]
  );

  useEffect(() => {
    if (typeof window === "undefined" || !VALID_TABS.has(selectedTab)) return;
    if (!canRoleAccessTab(adminRole, selectedTab)) return;

    window.sessionStorage.setItem(ADMIN_SELECTED_TAB_KEY, selectedTab);
  }, [selectedTab, adminRole]);

  useEffect(() => {
    const currentPath = normalizePath(location.pathname);

    if (!currentPath.startsWith(ADMIN_BASE_PATH)) return;

    const tabFromPath = getTabFromPathname(currentPath);

    // Base path (/admin-main-page) or disallowed route redirects to role's landing tab
    if (currentPath === ADMIN_BASE_PATH && roleDefaultTab !== DEFAULT_TAB) {
      setSelectedTab(roleDefaultTab);
      navigate(TAB_PATHS[roleDefaultTab] || ADMIN_BASE_PATH, { replace: true });
      return;
    }

    if (tabFromPath && canRoleAccessTab(adminRole, tabFromPath)) {
      setSelectedTab((currentTab) => (currentTab === tabFromPath ? currentTab : tabFromPath));
      return;
    }

    setSelectedTab(roleDefaultTab);
    const fallbackPath = TAB_PATHS[roleDefaultTab] || ADMIN_BASE_PATH;
    if (currentPath !== fallbackPath) {
      navigate(fallbackPath, { replace: true });
    }
  }, [location.pathname, navigate, adminRole, roleDefaultTab]);

  const saveJob = (job) => {
    setSavedJobs((prevJobs) => {
      const existingJobIndex = prevJobs.findIndex(savedJob => savedJob.jobTitle === job.jobTitle);
      if (existingJobIndex !== -1) {
        const updatedJobs = [...prevJobs];
        updatedJobs[existingJobIndex] = job;
        return updatedJobs;
      }
      return [...prevJobs, job];
    });
  };

  const removeJob = (job) => {
    setSavedJobs((prevJobs) => prevJobs.filter((j) => j.jobTitle !== job.jobTitle));
  };

  const applyJob = (job) => {
    setApplications((prevJobs) => {
      const existingJobIndex = prevJobs.findIndex(appJob => appJob.jobTitle === job.jobTitle);
      if (existingJobIndex !== -1) {
        return prevJobs;
      }
      return [...prevJobs, job];
    });
  };

  return (
    <UserHomePageContext.Provider
      value={{
        selectedTab,
        handleSelectTab,
        savedJobs,
        saveJob,
        removeJob,
        applications,
        applyJob,
        adminInfo,
        adminRole,
        canAccessTab,
      }}
    >
      {children}
    </UserHomePageContext.Provider>
  );
};

export const useTabContext = () => useContext(UserHomePageContext);
