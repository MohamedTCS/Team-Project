const ACTIVE_STATUSES = new Set(["open", "in_review"]);

function getStudentId(alert) {
  const student = alert?.student;
  const value =
    alert?.studentReference?.id ??
    student?.id ??
    student?._id ??
    (typeof student === "string" ? student : null) ??
    alert?.id ??
    "unknown";
  return String(value);
}

function getNotificationKey(alert) {
  return [
    getStudentId(alert),
    String(alert?.riskType || alert?.title || "alert").trim().toLowerCase(),
    String(alert?.semester || "all").trim().toLowerCase(),
  ].join(":");
}

function getAlertTimestamp(alert) {
  const timestamp = Date.parse(alert?.updatedAt || alert?.createdAt || "");
  return Number.isFinite(timestamp) ? timestamp : 0;
}

export function getActiveAlertNotifications(alerts = []) {
  const latestByKey = new Map();

  for (const alert of alerts) {
    if (alert?.status && !ACTIVE_STATUSES.has(alert.status)) continue;

    const key = getNotificationKey(alert);
    const current = latestByKey.get(key);
    if (!current || getAlertTimestamp(alert) > getAlertTimestamp(current)) {
      latestByKey.set(key, alert);
    }
  }

  return Array.from(latestByKey.values()).sort(
    (left, right) => getAlertTimestamp(right) - getAlertTimestamp(left)
  );
}
