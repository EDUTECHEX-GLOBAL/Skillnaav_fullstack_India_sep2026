import axios from "../../../../api/axiosInstance";

const SCHOOL_ADMIN_STORAGE_KEYS = [
  "schoolAdminProfile",
  "schoolAdminInfo",
  "schoolProfile",
];

/**
 * Synchronously resolve the logged-in School Admin's ID and display name
 * from School Admin storage keys only (never student `userInfo`).
 */
export const getStoredSchoolAdminIdentity = () => {
  const directId =
    localStorage.getItem("schoolAdminId") ||
    sessionStorage.getItem("schoolAdminId");

  let resolvedId = directId || null;
  let resolvedName = "";

  for (const key of SCHOOL_ADMIN_STORAGE_KEYS) {
    try {
      const raw = localStorage.getItem(key) || sessionStorage.getItem(key);
      if (!raw) continue;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") continue;

      if (!resolvedId) {
        resolvedId = parsed._id || parsed.id || parsed.schoolAdminId || null;
      }
      if (!resolvedName) {
        resolvedName =
          parsed.schoolName ||
          parsed.name ||
          parsed?.profile?.contactPerson ||
          "";
      }
    } catch {
      // Ignore malformed storage entries
    }
  }

  return {
    schoolAdminId: resolvedId,
    schoolAdminName: resolvedName || "School Admin",
  };
};

/**
 * Resolve School Admin ID from storage, falling back to /api/school-admin/profile
 * when `schoolAdminToken` is present.
 */
export const resolveSchoolAdminIdAsync = async () => {
  const { schoolAdminId } = getStoredSchoolAdminIdentity();
  if (schoolAdminId) return schoolAdminId;

  try {
    const token =
      localStorage.getItem("schoolAdminToken") ||
      sessionStorage.getItem("schoolAdminToken");
    if (!token) return null;

    const { data } = await axios.get("/api/school-admin/profile", {
      headers: { Authorization: `Bearer ${token}` },
    });
    const id = data?._id || data?.schoolAdmin?._id || data?.user?._id;
    if (id) {
      localStorage.setItem("schoolAdminId", id);
      return id;
    }
  } catch {
    // Ignore failed profile fallback
  }

  return null;
};
