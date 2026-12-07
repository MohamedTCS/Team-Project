import { getStoredToken } from "../utils/auth";

const API_BASE = (import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

export function resolveAssetUrl(path) {
  if (!path) return null;
  if (
    path.startsWith("http://") ||
    path.startsWith("https://") ||
    path.startsWith("data:")
  ) {
    return path;
  }
  return `${API_BASE}${path}`;
}

export function getFriendlyStatusMessage(status, serverMessage = "") {
  const cleanServerMsg =
    typeof serverMessage === "string" ? serverMessage.trim() : "";

  switch (status) {
    case 400:
      return (
        cleanServerMsg ||
        "Please check your input and complete all required fields."
      );
    case 401:
      return (
        cleanServerMsg ||
        "Your session has expired or your credentials are incorrect. Please log in again."
      );
    case 403:
      return (
        cleanServerMsg || "You do not have permission to perform this action."
      );
    case 404:
      return cleanServerMsg || "The requested resource could not be found.";
    case 409:
      return (
        cleanServerMsg ||
        "This record already exists or conflicts with existing data."
      );
    case 422:
      return (
        cleanServerMsg ||
        "Some of the information you entered is invalid. Please review and try again."
      );
    case 429:
      return "Too many requests. Please wait a moment and try again.";
    case 500:
      return "Something went wrong on our side. Please try again in a moment.";
    case 502:
    case 503:
    case 504:
      return "The server is temporarily unavailable. Please try again shortly.";
    default:
      if (status >= 500) {
        return "The server is temporarily unavailable. Please try again shortly.";
      }
      return cleanServerMsg || "Unable to complete your request. Please try again.";
  }
}

/**
 * Sends an authenticated JSON or FormData request to the backend API.
 */
export async function apiRequest(path, options = {}) {
  const token = getStoredToken();
  const isFormData = options.body instanceof FormData;

  const headers = {
    ...(isFormData ? {} : { "Content-Type": "application/json" }),
    ...(options.headers || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new Error(
      "Unable to connect to the server. Please check your connection and try again."
    );
  }

  const data = await response.json().catch(() => null);

  if (!response.ok) {
    const details =
      Array.isArray(data?.errors) && data.errors.length > 0
        ? data.errors.join(" ")
        : "";
    const rawMessage = details || data?.message || "";
    const friendlyMessage = getFriendlyStatusMessage(
      response.status,
      response.status >= 500 ? "" : rawMessage
    );
    const error = new Error(friendlyMessage);
    error.status = response.status;
    error.fieldErrors = Array.isArray(data?.errors) ? data.errors : [];
    throw error;
  }

  return data;
}
