import { getRiskThresholds } from "../config/riskThresholds.js";
import Alert, { ACTIVE_ALERT_STATUSES } from "../models/Alert.js";
import Student from "../models/Student.js";
import { escapeRegex } from "../utils/courseAccess.js";
import { getStudentProgress } from "./progressService.js";
import { getStudentReferenceStatus } from "./quarantinedAcademicRecords.js";

function normalizeEvaluationSemester(semester) {
  if (typeof semester !== "string") return undefined;
  const trimmed = semester.trim();
  if (trimmed === "" || trimmed.toLowerCase() === "all") {
    return undefined;
  }
  return trimmed;
}

function buildAlertCopy(riskType, reasons, metrics, thresholds) {
  const details = reasons
    .map((reason) => getRiskFactorCopy(reason, metrics, thresholds)?.summary)
    .filter(Boolean);

  const summaryText = details.join("; ");

  if (riskType === "MULTIPLE_RISKS") {
    return {
      title: "Multiple Academic Risks Detected",
      message: `Student is at high academic risk (${summaryText}).`,
    };
  }
  if (riskType === "LOW_PERFORMANCE") {
    return {
      title: "Low Academic Performance",
      message: `Academic performance needs attention (${summaryText}).`,
    };
  }
  return {
    title: "Low Attendance Warning",
    message: `Attendance needs attention (${summaryText}).`,
  };
}

function getRiskFactorCopy(reason, metrics, thresholds) {
  switch (reason) {
    case "LOW_GPA":
      return {
        summary: `GPA ${metrics.gpa} is below ${thresholds.minGpa}`,
        description:
          metrics.gpa === undefined || metrics.gpa === null
            ? `No GPA value was stored; the current configured minimum is ${thresholds.minGpa}.`
            : `The assessment recorded a GPA of ${metrics.gpa}; the current configured minimum is ${thresholds.minGpa}.`,
      };
    case "LOW_AVERAGE_SCORE":
      return {
        summary: `average score ${metrics.averageScore}% is below ${thresholds.minAverageScore}%`,
        description:
          metrics.averageScore === undefined || metrics.averageScore === null
            ? `No average score was stored; the current configured minimum is ${thresholds.minAverageScore}%.`
            : `The assessment recorded an average score of ${metrics.averageScore}%; the current configured minimum is ${thresholds.minAverageScore}%.`,
      };
    case "FAILING_COURSE":
      return {
        summary: `${metrics.failingCourses} course(s) below passing score ${thresholds.passingScore}%`,
        description:
          metrics.failingCourses === undefined || metrics.failingCourses === null
            ? `The assessment identified courses below the passing score; the current configured passing score is ${thresholds.passingScore}%.`
            : `The assessment recorded ${metrics.failingCourses} course(s) below the current configured passing score of ${thresholds.passingScore}%.`,
      };
    case "LOW_ATTENDANCE":
      return {
        summary: `attendance rate ${metrics.attendanceRate}% is below ${thresholds.minAttendanceRate}%`,
        description:
          metrics.attendanceRate === undefined || metrics.attendanceRate === null
            ? `No attendance rate was stored; the current configured minimum is ${thresholds.minAttendanceRate}%.`
            : `The assessment recorded an attendance rate of ${metrics.attendanceRate}%; the current configured minimum is ${thresholds.minAttendanceRate}%.`,
      };
    default:
      return null;
  }
}

export function buildRiskFactorDetails(
  reasons = [],
  metrics = {},
  thresholds = getRiskThresholds()
) {
  return reasons.map((code) => ({
    code,
    description:
      getRiskFactorCopy(code, metrics, thresholds)?.description ||
      "No detailed system explanation is available for this factor.",
  }));
}

export function getRiskRelevantCourses(
  courses = [],
  reasons = [],
  thresholds = getRiskThresholds()
) {
  return courses.flatMap((item) => {
    if (item.enrollmentStatus === "dropped") return [];

    const grade = item.grade;
    const attendance = item.attendance;
    const factors = [];

    if (
      reasons.includes("FAILING_COURSE") &&
      typeof grade?.total === "number" &&
      grade.total < thresholds.passingScore
    ) {
      factors.push("FAILING_COURSE");
    }

    if (
      reasons.includes("LOW_AVERAGE_SCORE") &&
      typeof grade?.total === "number"
    ) {
      factors.push("LOW_AVERAGE_SCORE");
    }

    if (reasons.includes("LOW_GPA") && item.successfullyCompleted) {
      factors.push("LOW_GPA");
    }

    if (
      reasons.includes("LOW_ATTENDANCE") &&
      typeof attendance?.attendanceRate === "number" &&
      typeof attendance.totalClasses === "number" &&
      attendance.totalClasses > (attendance.excused || 0) &&
      attendance.attendanceRate < thresholds.minAttendanceRate
    ) {
      factors.push("LOW_ATTENDANCE");
    }

    if (factors.length === 0) return [];

    return [{
      id: item.course?.id ? String(item.course.id) : null,
      name: item.course?.name || null,
      code: item.course?.code || null,
      factors,
      grade: grade
        ? {
            assignments: grade.assignments,
            midterm: grade.midterm,
            final: grade.final,
            total: grade.total,
            letter: grade.grade,
          }
        : null,
      attendance: attendance
        ? {
            attendanceRate: attendance.attendanceRate,
            totalClasses: attendance.totalClasses,
            attended: attendance.attended,
            absent: attendance.absent,
          }
        : null,
    }];
  });
}

/**
 * Pure risk assessment using calculated progress data from progressService.
 */
export function assessStudentRiskFromProgress(
  progressData,
  thresholds = getRiskThresholds()
) {
  const summary = progressData?.summary;
  const courses = Array.isArray(progressData?.courses)
    ? progressData.courses
    : [];

  const failingCourses = courses.filter(
    (item) =>
      item.grade &&
      typeof item.grade.total === "number" &&
      item.grade.total < thresholds.passingScore
  ).length;

  const metrics = {
    gpa: summary?.gpa ?? 0,
    averageScore: summary?.averageScore ?? 0,
    attendanceRate: summary?.attendance?.attendanceRate ?? 0,
    failingCourses,
  };

  if (!summary || summary.totalEnrolledCourses === 0) {
    return {
      isAtRisk: false,
      riskType: null,
      severity: null,
      title: null,
      message: null,
      reasons: [],
      metrics,
    };
  }

  const reasons = [];
  let hasPerformanceRisk = false;
  let hasAttendanceRisk = false;

  if (summary.completedCourses > 0 && summary.gpa < thresholds.minGpa) {
    reasons.push("LOW_GPA");
    hasPerformanceRisk = true;
  }

  if (
    summary.gradedCourses > 0 &&
    summary.averageScore < thresholds.minAverageScore
  ) {
    reasons.push("LOW_AVERAGE_SCORE");
    hasPerformanceRisk = true;
  }

  if (failingCourses > 0) {
    reasons.push("FAILING_COURSE");
    hasPerformanceRisk = true;
  }

  const nonExcusedRecords =
    (summary.attendance?.totalClasses ?? 0) -
    (summary.attendance?.excused ?? 0);

  if (
    nonExcusedRecords > 0 &&
    summary.attendance.attendanceRate < thresholds.minAttendanceRate
  ) {
    reasons.push("LOW_ATTENDANCE");
    hasAttendanceRisk = true;
  }

  if (!hasPerformanceRisk && !hasAttendanceRisk) {
    return {
      isAtRisk: false,
      riskType: null,
      severity: null,
      title: null,
      message: null,
      reasons: [],
      metrics,
    };
  }

  let riskType;
  let severity;

  if (hasPerformanceRisk && hasAttendanceRisk) {
    riskType = "MULTIPLE_RISKS";
    severity = "danger";
  } else if (hasPerformanceRisk) {
    riskType = "LOW_PERFORMANCE";
    severity = "warning";
  } else {
    riskType = "LOW_ATTENDANCE";
    severity = "warning";
  }

  const { title, message } = buildAlertCopy(
    riskType,
    reasons,
    metrics,
    thresholds
  );

  return {
    isAtRisk: true,
    riskType,
    severity,
    title,
    message,
    reasons,
    metrics,
  };
}

async function updateActiveAlertInPlace(activeAlert, assessment, now) {
  const riskChanged = activeAlert.riskType !== assessment.riskType;
  const updateOp = {
    $set: {
      riskType: assessment.riskType,
      severity: assessment.severity,
      title: assessment.title,
      message: assessment.message,
      reasons: assessment.reasons,
      metrics: assessment.metrics,
    },
  };

  if (riskChanged) {
    updateOp.$push = {
      actions: {
        action: "risk_updated",
        note: `Risk updated to ${assessment.riskType} (${assessment.severity}).`,
        recordedAt: now,
      },
    };
  }

  return Alert.findByIdAndUpdate(activeAlert._id, updateOp, {
    new: true,
    runValidators: true,
  });
}

export async function syncStudentAlert({ studentId, semesterKey, assessment }) {
  const now = new Date();
  const semesterMatcher = new RegExp(`^${escapeRegex(semesterKey)}$`, "i");

  const activeAlert = await Alert.findOne({
    student: studentId,
    semester: semesterMatcher,
    status: { $in: ACTIVE_ALERT_STATUSES },
  });

  const suppressedDismissed = await Alert.findOne({
    student: studentId,
    semester: semesterMatcher,
    status: "dismissed",
    suppressedUntilCleared: true,
  }).sort({ updatedAt: -1 });

  if (!assessment.isAtRisk) {
    let resolvedAlert = null;
    if (activeAlert) {
      resolvedAlert = await Alert.findByIdAndUpdate(
        activeAlert._id,
        {
          $set: {
            status: "resolved",
            resolvedAt: now,
            suppressedUntilCleared: false,
          },
          $push: {
            actions: {
              action: "auto_resolved",
              note: "Risk conditions no longer met.",
              recordedAt: now,
            },
          },
        },
        { new: true, runValidators: true }
      );
    }

    if (suppressedDismissed) {
      await Alert.findByIdAndUpdate(
        suppressedDismissed._id,
        { $set: { suppressedUntilCleared: false } },
        { new: true }
      );
    }

    return {
      outcome: resolvedAlert ? "resolved" : "none",
      alert: resolvedAlert,
    };
  }

  if (activeAlert) {
    const updated = await updateActiveAlertInPlace(activeAlert, assessment, now);
    return { outcome: "updated", alert: updated };
  }

  if (suppressedDismissed) {
    return { outcome: "suppressed", alert: suppressedDismissed };
  }

  try {
    const created = await Alert.create({
      student: studentId,
      semester: semesterKey,
      riskType: assessment.riskType,
      severity: assessment.severity,
      title: assessment.title,
      message: assessment.message,
      reasons: assessment.reasons,
      metrics: assessment.metrics,
      status: "open",
      suppressedUntilCleared: false,
      actions: [
        {
          action: "created",
          note: assessment.message,
          recordedAt: now,
        },
      ],
    });
    return { outcome: "created", alert: created };
  } catch (error) {
    if (error.code === 11000) {
      const concurrentActive = await Alert.findOne({
        student: studentId,
        semester: semesterMatcher,
        status: { $in: ACTIVE_ALERT_STATUSES },
      });
      if (concurrentActive) {
        const updated = await updateActiveAlertInPlace(
          concurrentActive,
          assessment,
          now
        );
        return { outcome: "updated", alert: updated };
      }
    }
    throw error;
  }
}

export async function evaluateStudentRisk(
  studentId,
  { semester, persist = true } = {}
) {
  const thresholds = getRiskThresholds();
  const normalizedSemester = normalizeEvaluationSemester(semester);
  const progressResult = await getStudentProgress(studentId, {
    semester: normalizedSemester,
  });

  if (progressResult.error) {
    return { error: progressResult.error };
  }

  const progressData = progressResult.data;
  const semesterKey = progressData.semester;
  const assessment = assessStudentRiskFromProgress(progressData, thresholds);

  if (!persist) {
    return {
      data: {
        student: progressData.student,
        semester: semesterKey,
        assessment,
        outcome: "dry_run",
        alert: null,
      },
    };
  }

  const syncResult = await syncStudentAlert({
    studentId: progressData.student.id,
    semesterKey,
    assessment,
  });

  return {
    data: {
      student: progressData.student,
      semester: semesterKey,
      assessment,
      outcome: syncResult.outcome,
      alert: syncResult.alert,
    },
  };
}

export async function evaluateAllStudentsRisk({ semester, persist = true } = {}) {
  const thresholds = getRiskThresholds();
  const normalizedSemester = normalizeEvaluationSemester(semester) || "All";

  const activeStudents = await Student.find({ isActive: true }).sort({
    fullName: 1,
  });

  let atRiskCount = 0;
  let createdAlerts = 0;
  let updatedAlerts = 0;
  let resolvedAlerts = 0;
  let suppressedAlerts = 0;
  const results = [];

  for (const student of activeStudents) {
    const { data, error } = await evaluateStudentRisk(student._id, {
      semester: normalizedSemester === "All" ? undefined : normalizedSemester,
      persist,
    });

    if (error || !data) continue;

    if (data.assessment.isAtRisk) atRiskCount += 1;
    if (data.outcome === "created") createdAlerts += 1;
    else if (data.outcome === "updated") updatedAlerts += 1;
    else if (data.outcome === "resolved") resolvedAlerts += 1;
    else if (data.outcome === "suppressed") suppressedAlerts += 1;

    results.push({
      student: data.student,
      isAtRisk: data.assessment.isAtRisk,
      riskType: data.assessment.riskType,
      severity: data.assessment.severity,
      outcome: data.outcome,
      alertId: data.alert?._id || null,
    });
  }

  return {
    data: {
      semester: normalizedSemester,
      thresholds,
      evaluatedStudents: activeStudents.length,
      atRiskCount,
      createdAlerts,
      updatedAlerts,
      resolvedAlerts,
      suppressedAlerts,
      results,
    },
  };
}

export function summarizeAdvisorRiskAlerts(alerts, unresolvedByAlertId = new Map()) {
  const statusCounts = {
    open: 0,
    in_review: 0,
    resolved: 0,
    dismissed: 0,
  };
  const severityCounts = {
    warning: 0,
    danger: 0,
  };

  const atRiskStudentIds = new Set();
  const unresolvedAlerts = [];

  for (const alert of alerts) {
    if (statusCounts[alert.status] !== undefined) {
      statusCounts[alert.status] += 1;
    }
    const studentReference = unresolvedByAlertId.get(String(alert._id));
    if (studentReference) {
      unresolvedAlerts.push({
        alertId: String(alert._id),
        studentReferenceId: studentReference.id,
        status: studentReference.status,
        active: ACTIVE_ALERT_STATUSES.includes(alert.status),
      });
    }
    if (ACTIVE_ALERT_STATUSES.includes(alert.status)) {
      if (severityCounts[alert.severity] !== undefined) {
        severityCounts[alert.severity] += 1;
      }
      if (alert.student?._id) {
        atRiskStudentIds.add(String(alert.student._id));
      }
    }
  }

  return {
    studentsAtRisk: atRiskStudentIds.size,
    unresolvedAlerts: {
      total: unresolvedAlerts.length,
      active: unresolvedAlerts.filter((alert) => alert.active).length,
      records: unresolvedAlerts,
    },
    totalAlerts: alerts.length,
    statusCounts,
    severityCounts,
  };
}

export async function getAdvisorRiskSummary({ semester } = {}) {
  const filter = {};
  let semesterLabel = "All";
  if (typeof semester === "string" && semester.trim() !== "") {
    semesterLabel = semester.trim();
    filter.semester = new RegExp(`^${escapeRegex(semesterLabel)}$`, "i");
  }

  const alerts = await Alert.find(filter)
    .populate("student", "fullName email studentId department academicLevel")
    .populate("assignedAdvisor", "fullName email role");
  const unresolvedEntries = await Promise.all(
    alerts.map(async (alert) => [
      String(alert._id),
      await getStudentReferenceStatus("alerts", alert),
    ])
  );
  const unresolvedByAlertId = new Map(
    unresolvedEntries.filter(([, reference]) => reference)
  );

  return {
    data: {
      semester: semesterLabel,
      ...summarizeAdvisorRiskAlerts(alerts, unresolvedByAlertId),
    },
  };
}
