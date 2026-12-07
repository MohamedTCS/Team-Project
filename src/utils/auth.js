const USER_STORAGE_KEY = "loggedInUser";
const TOKEN_STORAGE_KEY = "authToken";
export const AUTH_CHANGE_EVENT = "authStateChanged";

/**
 * Normalizes role strings to canonical backend values: Student, Instructor, Advisor.
 */
export function normalizeRole(role) {
  if (typeof role !== "string") return "";
  const lower = role.trim().toLowerCase();
  if (lower === "student") return "Student";
  if (lower === "instructor") return "Instructor";
  if (lower === "advisor") return "Advisor";
  if (lower === "admin") return "Admin";
  return role.trim();
}

export function getDashboardPath(role) {
  const normalized = normalizeRole(role);
  if (normalized === "Student") return "/student-dashboard";
  if (normalized === "Instructor") return "/instructor-dashboard";
  if (normalized === "Advisor") return "/advisor-dashboard";
  if (normalized === "Admin") return "/admin-dashboard";
  return "/profile";
}

export function getStoredToken() {
  return localStorage.getItem(TOKEN_STORAGE_KEY) || "";
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(USER_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return {
      ...parsed,
      role: normalizeRole(parsed.role),
    };
  } catch {
    return null;
  }
}

export function setAuthSession(user, token) {
  if (user) {
    const normalizedUser = {
      ...user,
      role: normalizeRole(user.role),
    };
    localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(normalizedUser));
  }
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  }
  window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
}

export function clearAuthSession() {
  localStorage.removeItem(USER_STORAGE_KEY);
  localStorage.removeItem(TOKEN_STORAGE_KEY);
  window.dispatchEvent(new Event(AUTH_CHANGE_EVENT));
}
