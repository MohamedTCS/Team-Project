import { evaluateStudentRisk } from "./riskService.js";

export async function evaluateGradeRisk(
  grade,
  evaluateRisk = evaluateStudentRisk
) {
  const student = grade?.student;
  const studentId =
    student?._id && typeof student.fullName === "string" && student.fullName
      ? String(student._id)
      : null;

  if (!studentId) {
    return {
      status: "skipped",
      reason: "unresolved_student_reference",
    };
  }

  let result;
  try {
    result = await evaluateRisk(studentId, { semester: grade.semester });
  } catch (error) {
    return {
      status: "failed",
      message:
        error instanceof Error && error.message
          ? error.message
          : "Academic risk evaluation failed.",
    };
  }

  if (result?.error) {
    if (
      result.error.code === "STUDENT_REFERENCE_UNRESOLVED" ||
      result.error.status === 404
    ) {
      return {
        status: "skipped",
        reason: "unresolved_student_reference",
      };
    }

    return {
      status: "failed",
      message: result.error.message || "Academic risk evaluation failed.",
    };
  }

  if (!result?.data) {
    return {
      status: "failed",
      message: "Academic risk evaluation returned no result.",
    };
  }

  return {
    status: "completed",
    outcome: result.data.outcome,
    alertId: result.data.alert?._id
      ? String(result.data.alert._id)
      : null,
    riskType: result.data.assessment?.riskType || null,
  };
}
