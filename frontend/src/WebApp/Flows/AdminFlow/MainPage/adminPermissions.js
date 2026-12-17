export const ADMIN_ROLES = {
  SUPER: "Super Admin",
  OPERATIONS: "Operations Admin",
  SUPPORT: "Support Admin",
  FINANCE: "Finance Admin",
};

export const ALL_ADMIN_TABS = [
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
];

export const ROLE_ALLOWED_TABS = {
  [ADMIN_ROLES.SUPER]: new Set(ALL_ADMIN_TABS),
  [ADMIN_ROLES.OPERATIONS]: new Set([
    "home",
    "notifications",
    "user-management",
    "partner-accounts",
    "internship-posts",
    "certificate-approvals",
    "school-accounts",
    "bin",
    "admin-help",
  ]),
  [ADMIN_ROLES.SUPPORT]: new Set([
    "notifications",
    "admin-support",
    "support-Partner-admins",
    "support-tickets",
    "support-school-students",
    "support-school-admins",
    "feedback-list",
    "user-feedback",
    "partner-feedback",
    "school-feedback",
    "analytics",
    "admin-help",
  ]),
  [ADMIN_ROLES.FINANCE]: new Set([
    "notifications",
    "internship-payments",
    "partner-payments",
    "subscription-overview",
    "student-subscriptions",
    "partner-subscriptions",
    "school-admin-subscriptions",
    "admin-help",
  ]),
};

export const ROLE_DEFAULT_TAB = {
  [ADMIN_ROLES.SUPER]: "home",
  [ADMIN_ROLES.OPERATIONS]: "home",
  [ADMIN_ROLES.SUPPORT]: "admin-support",
  [ADMIN_ROLES.FINANCE]: "internship-payments",
};

export const resolveAdminRole = (adminInfo) => {
  if (!adminInfo) return ADMIN_ROLES.SUPPORT;
  if (adminInfo.isAdmin === true || adminInfo.role === ADMIN_ROLES.SUPER) {
    return ADMIN_ROLES.SUPER;
  }
  if (ROLE_ALLOWED_TABS[adminInfo.role]) {
    return adminInfo.role;
  }
  return ADMIN_ROLES.SUPPORT;
};

export const getDefaultTabForRole = (role) =>
  ROLE_DEFAULT_TAB[role] || "home";

export const canAccessTab = (role, tab) => {
  if (!tab) return false;
  if (role === ADMIN_ROLES.SUPER) {
    return ROLE_ALLOWED_TABS[ADMIN_ROLES.SUPER].has(tab);
  }
  const allowed = ROLE_ALLOWED_TABS[role];
  return allowed ? allowed.has(tab) : false;
};
