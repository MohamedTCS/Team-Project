import mongoose from "mongoose";
import { ROLE } from "../constants/roles.js";
import Alert, {
  ACTIVE_ALERT_STATUSES,
  ALERT_SEVERITIES,
  ALERT_STATUSES,
  RISK_TYPES,
} from "../models/Alert.js";
import Advisor from "../models/Advisor.js";
import Notification from "../models/Notification.js";
import {
  buildRiskFactorDetails,
  evaluateAllStudentsRisk,
  evaluateStudentRisk,
  getRiskRelevantCourses,
  getAdvisorRiskSummary,
} from "../services/riskService.js";
import { getStudentProgress } from "../services/progressService.js";
import {
  getQuarantinedAcademicRecord,
  getStudentReferenceStatus,
  quarantinedWriteConflict,
} from "../services/quarantinedAcademicRecords.js";
import { escapeRegex } from "../utils/courseAccess.js";

const STUDENT_SELECT = "fullName email studentId department academicLevel";
const ADVISOR_SELECT = "fullName email role";

const IMMUTABLE_ALERT_FIELDS = [
  "student",
  "semester",
  "riskType",
  "severity",
  "reasons",
  "metrics",
  "suppressedUntilCleared",
  "reviewedBy",
  "reviewedAt",
  "resolvedAt",
];

function getId(value) {
  if (!value) return undefined;
  return value._id ? String(value._id) : String(value);
}

function formatUserRef(userDoc) {
  if (!userDoc || typeof userDoc !== "object" || !userDoc.fullName) {
    return userDoc;
  }
  return {
    id: userDoc._id,
    fullName: userDoc.fullName,
    email: userDoc.email,
    role: userDoc.role,
    studentId: userDoc.studentId,
    department: userDoc.department,
    academicLevel: userDoc.academicLevel,
  };
}

export async function formatAlertResponse(alertDoc, db) {
  return {
    id: alertDoc._id,
    student: formatUserRef(alertDoc.student),
    studentReference: await getStudentReferenceStatus("alerts", alertDoc, db),
    semester: alertDoc.semester,
    riskType: alertDoc.riskType,
    severity: alertDoc.severity,
    title: alertDoc.title,
    message: alertDoc.message,
    reasons: alertDoc.reasons,
    metrics: alertDoc.metrics,
    status: alertDoc.status,
    suppressedUntilCleared: alertDoc.suppressedUntilCleared,
    assignedAdvisor: formatUserRef(alertDoc.assignedAdvisor),
    advisorNotes: alertDoc.advisorNotes,
    actions: Array.isArray(alertDoc.actions)
      ? alertDoc.actions.map((entry) => ({
          action: entry.action,
          note: entry.note,
          recordedBy: formatUserRef(entry.recordedBy),
          recordedAt: entry.recordedAt,
        }))
      : [],
    reviewedBy: formatUserRef(alertDoc.reviewedBy),
    reviewedAt: alertDoc.reviewedAt,
    resolvedAt: alertDoc.resolvedAt,
    createdAt: alertDoc.createdAt,
    updatedAt: alertDoc.updatedAt,
  };
}

async function formatAlertDetailsResponse(alertDoc) {
  const alert = await formatAlertResponse(alertDoc);
  const reasons = Array.isArray(alert.reasons) ? alert.reasons : [];
  let progressData = null;

  if (alert.student?.id && !alert.studentReference) {
    const semester =
      typeof alert.semester === "string" &&
      alert.semester.trim().toLowerCase() !== "all"
        ? alert.semester.trim()
        : undefined;
    const progressResult = await getStudentProgress(String(alert.student.id), {
      semester,
    });
    progressData = progressResult?.data || null;
  }

  return {
    ...alert,
    riskFactorDetails: buildRiskFactorDetails(reasons, alert.metrics || {}),
    courseDetailsAvailable: Boolean(progressData),
    affectedCourses: progressData
      ? getRiskRelevantCourses(progressData.courses || [], reasons)
      : [],
  };
}

export async function evaluateAlerts(req, res, next) {
  try {
    const body = req.body || {};
    const query = req.query || {};

    const studentId = body.studentId ?? query.studentId;
    const semester = body.semester ?? query.semester;

    if (semester !== undefined && typeof semester !== "string") {
      return res.status(400).json({
        status: "error",
        message: "semester must be a string.",
      });
    }

    if (studentId !== undefined && String(studentId).trim() !== "") {
      if (!mongoose.isValidObjectId(String(studentId))) {
        return res.status(400).json({
          status: "error",
          message: "Invalid studentId.",
        });
      }

      const result = await evaluateStudentRisk(String(studentId), { semester });
      if (result.error) {
        return res.status(result.error.status).json({
          status: "error",
          message: result.error.message,
        });
      }

      return res.status(200).json({
        status: "success",
        message: "Student risk evaluation completed.",
        ...result.data,
        alert: result.data.alert
          ? await formatAlertResponse(result.data.alert)
          : null,
      });
    }

    const result = await evaluateAllStudentsRisk({ semester });

    return res.status(200).json({
      status: "success",
      message: "Academic risk evaluation completed.",
      ...result.data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getAlerts(req, res, next) {
  try {
    const {
      studentId,
      semester,
      status,
      severity,
      riskType,
      assignedAdvisor,
    } = req.query || {};

    const filter = {};

    if (typeof semester === "string" && semester.trim() !== "") {
      filter.semester = new RegExp(`^${escapeRegex(semester.trim())}$`, "i");
    }

    if (status !== undefined && String(status).trim() !== "") {
      const normalizedStatus = String(status).trim();
      if (!ALERT_STATUSES.includes(normalizedStatus)) {
        return res.status(400).json({
          status: "error",
          message: `status must be one of: ${ALERT_STATUSES.join(", ")}.`,
        });
      }
      filter.status = normalizedStatus;
    }

    if (severity !== undefined && String(severity).trim() !== "") {
      const normalizedSeverity = String(severity).trim();
      if (!ALERT_SEVERITIES.includes(normalizedSeverity)) {
        return res.status(400).json({
          status: "error",
          message: `severity must be one of: ${ALERT_SEVERITIES.join(", ")}.`,
        });
      }
      filter.severity = normalizedSeverity;
    }

    if (riskType !== undefined && String(riskType).trim() !== "") {
      const normalizedType = String(riskType).trim();
      if (!RISK_TYPES.includes(normalizedType)) {
        return res.status(400).json({
          status: "error",
          message: `riskType must be one of: ${RISK_TYPES.join(", ")}.`,
        });
      }
      filter.riskType = normalizedType;
    }

    if (req.user.role === ROLE.STUDENT) {
      if (
        studentId !== undefined &&
        String(studentId).trim() !== "" &&
        String(studentId).trim() !== String(req.user._id)
      ) {
        return res.status(403).json({
          status: "error",
          message: "Students can only view their own alerts.",
        });
      }
      filter.student = req.user._id;
    } else {
      if (studentId !== undefined && String(studentId).trim() !== "") {
        if (!mongoose.isValidObjectId(String(studentId))) {
          return res.status(400).json({
            status: "error",
            message: "Invalid studentId filter.",
          });
        }
        filter.student = String(studentId);
      }

      if (
        assignedAdvisor !== undefined &&
        String(assignedAdvisor).trim() !== ""
      ) {
        if (!mongoose.isValidObjectId(String(assignedAdvisor))) {
          return res.status(400).json({
            status: "error",
            message: "Invalid assignedAdvisor filter.",
          });
        }
        filter.assignedAdvisor = String(assignedAdvisor);
      }
    }

    const alerts = await Alert.find(filter)
      .populate("student", STUDENT_SELECT)
      .populate("assignedAdvisor", ADVISOR_SELECT)
      .populate("reviewedBy", ADVISOR_SELECT)
      .populate("actions.recordedBy", ADVISOR_SELECT)
      .sort({ createdAt: -1 });

    return res.status(200).json({
      status: "success",
      count: alerts.length,
      alerts: await Promise.all(
        alerts.map((alert) => formatAlertResponse(alert))
      ),
    });
  } catch (error) {
    return next(error);
  }
}

export async function getAlertsSummary(req, res, next) {
  try {
    const result = await getAdvisorRiskSummary({
      semester: req.query?.semester,
    });

    return res.status(200).json({
      status: "success",
      ...result.data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getAlertById(req, res, next) {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        status: "error",
        message: "Invalid alert ID.",
      });
    }

    const alert = await Alert.findById(id)
      .populate("student", STUDENT_SELECT)
      .populate("assignedAdvisor", ADVISOR_SELECT)
      .populate("reviewedBy", ADVISOR_SELECT)
      .populate("actions.recordedBy", ADVISOR_SELECT);

    if (!alert) {
      return res.status(404).json({
        status: "error",
        message: "Alert not found.",
      });
    }

    if (
      req.user.role === ROLE.STUDENT &&
      getId(alert.student) !== String(req.user._id)
    ) {
      return res.status(403).json({
        status: "error",
        message: "Access denied. Students can only view their own alerts.",
      });
    }

    return res.status(200).json({
      status: "success",
      alert: await formatAlertDetailsResponse(alert),
    });
  } catch (error) {
    return next(error);
  }
}

export async function updateAlert(req, res, next) {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        status: "error",
        message: "Invalid alert ID.",
      });
    }

    const body = req.body || {};

    const attemptedImmutable = IMMUTABLE_ALERT_FIELDS.filter(
      (field) => body[field] !== undefined
    );
    if (attemptedImmutable.length > 0) {
      return res.status(400).json({
        status: "error",
        message: `Immutable fields cannot be modified: ${attemptedImmutable.join(", ")}.`,
      });
    }

    const hasStatus = body.status !== undefined;
    const hasAssignedAdvisor = body.assignedAdvisor !== undefined;
    const hasNotes = body.advisorNotes !== undefined;
    const hasAction = body.action !== undefined;

    if (!hasStatus && !hasAssignedAdvisor && !hasNotes && !hasAction) {
      return res.status(400).json({
        status: "error",
        message:
          "Provide at least one field to update: status, assignedAdvisor, advisorNotes, or action.",
      });
    }

    const existingAlert = await Alert.findById(id);
    if (!existingAlert) {
      return res.status(404).json({
        status: "error",
        message: "Alert not found.",
      });
    }

    const quarantine = await getQuarantinedAcademicRecord(
      "alerts",
      existingAlert
    );
    const quarantineConflict = quarantinedWriteConflict("alert", quarantine);
    if (quarantineConflict) {
      return res
        .status(quarantineConflict.statusCode)
        .json(quarantineConflict.body);
    }

    const now = new Date();
    const setUpdate = {
      reviewedBy: req.user._id,
      reviewedAt: now,
    };
    const unsetUpdate = {};
    const actionsToPush = [];

    if (hasStatus) {
      if (
        typeof body.status !== "string" ||
        !ALERT_STATUSES.includes(body.status)
      ) {
        return res.status(400).json({
          status: "error",
          message: `status must be one of: ${ALERT_STATUSES.join(", ")}.`,
        });
      }

      if (
        ACTIVE_ALERT_STATUSES.includes(body.status) &&
        !ACTIVE_ALERT_STATUSES.includes(existingAlert.status)
      ) {
        const conflictingActive = await Alert.exists({
          _id: { $ne: existingAlert._id },
          student: existingAlert.student,
          semester: new RegExp(
            `^${escapeRegex(String(existingAlert.semester || "").trim())}$`,
            "i"
          ),
          status: { $in: ACTIVE_ALERT_STATUSES },
        });

        if (conflictingActive) {
          return res.status(409).json({
            status: "error",
            message:
              "An active alert already exists for this student and semester.",
          });
        }
      }

      setUpdate.status = body.status;

      if (body.status === "dismissed") {
        setUpdate.suppressedUntilCleared = true;
        setUpdate.resolvedAt = now;
      } else if (body.status === "resolved") {
        setUpdate.suppressedUntilCleared = false;
        setUpdate.resolvedAt = now;
      } else {
        setUpdate.suppressedUntilCleared = false;
        unsetUpdate.resolvedAt = "";
      }

      if (!hasAction) {
        actionsToPush.push({
          action: `status_${body.status}`,
          note:
            typeof body.note === "string" && body.note.trim() !== ""
              ? body.note.trim()
              : `Status changed to ${body.status}.`,
          recordedBy: req.user._id,
          recordedAt: now,
        });
      }
    }

    if (hasAssignedAdvisor) {
      if (body.assignedAdvisor === null || body.assignedAdvisor === "") {
        unsetUpdate.assignedAdvisor = "";
      } else {
        if (
          typeof body.assignedAdvisor !== "string" ||
          !mongoose.isValidObjectId(body.assignedAdvisor)
        ) {
          return res.status(400).json({
            status: "error",
            message: "assignedAdvisor must be a valid MongoDB ObjectId.",
          });
        }

        const advisorUser = await Advisor.findById(body.assignedAdvisor);
        if (!advisorUser) {
          return res.status(404).json({
            status: "error",
            message: "Assigned advisor not found.",
          });
        }
        if (!advisorUser.isActive) {
          return res.status(400).json({
            status: "error",
            message: "assignedAdvisor must be an active Advisor account.",
          });
        }

        setUpdate.assignedAdvisor = advisorUser._id;

        if (!hasAction) {
          actionsToPush.push({
            action: "assigned",
            note: `Assigned to advisor ${advisorUser.fullName}.`,
            recordedBy: req.user._id,
            recordedAt: now,
          });
        }
      }
    }

    if (hasNotes) {
      if (typeof body.advisorNotes !== "string") {
        return res.status(400).json({
          status: "error",
          message: "advisorNotes must be a string.",
        });
      }
      if (body.advisorNotes.trim() === "") {
        unsetUpdate.advisorNotes = "";
      } else {
        setUpdate.advisorNotes = body.advisorNotes.trim();
      }
    }

    if (hasAction) {
      if (typeof body.action !== "string" || body.action.trim() === "") {
        return res.status(400).json({
          status: "error",
          message: "action must be a non-empty string.",
        });
      }
      if (body.note !== undefined && typeof body.note !== "string") {
        return res.status(400).json({
          status: "error",
          message: "note must be a string.",
        });
      }

      actionsToPush.push({
        action: body.action.trim(),
        note:
          typeof body.note === "string" && body.note.trim() !== ""
            ? body.note.trim()
            : undefined,
        recordedBy: req.user._id,
        recordedAt: now,
      });
    }

    const updateQuery = { $set: setUpdate };
    if (Object.keys(unsetUpdate).length > 0) {
      updateQuery.$unset = unsetUpdate;
    }
    if (actionsToPush.length > 0) {
      updateQuery.$push = { actions: { $each: actionsToPush } };
    }

    const updated = await Alert.findByIdAndUpdate(id, updateQuery, {
      new: true,
      runValidators: true,
    })
      .populate("student", STUDENT_SELECT)
      .populate("assignedAdvisor", ADVISOR_SELECT)
      .populate("reviewedBy", ADVISOR_SELECT)
      .populate("actions.recordedBy", ADVISOR_SELECT);

    let notification = null;
    if (
      hasStatus &&
      (body.status === "resolved" || body.status === "dismissed") &&
      existingAlert.status !== body.status
    ) {
      const recipientId = getId(updated?.student);
      if (recipientId && mongoose.isValidObjectId(recipientId)) {
        const isResolved = body.status === "resolved";
        const advisorName = req.user?.fullName || "your academic advisor";
        const noteSuffix = updated.advisorNotes
          ? ` Advisor notes: ${updated.advisorNotes}`
          : "";
        notification = await Notification.create({
          recipient: recipientId,
          type: isResolved ? "alert_resolved" : "alert_dismissed",
          title: isResolved
            ? "Academic Alert Resolved"
            : "Academic Alert Dismissed",
          message: `Your academic alert "${updated.title}" for ${updated.semester} has been ${body.status} by ${advisorName}.${noteSuffix}`,
          alert: updated._id,
          semester: updated.semester,
          createdBy: req.user._id,
        });
      }
    }

    return res.status(200).json({
      status: "success",
      message: "Alert updated successfully.",
      alert: await formatAlertResponse(updated),
      ...(notification ? { notification } : {}),
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(409).json({
        status: "error",
        message:
          "An active alert already exists for this student and semester.",
      });
    }
    return next(error);
  }
}
