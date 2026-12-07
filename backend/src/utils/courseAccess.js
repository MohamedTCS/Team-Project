import Course from "../models/Course.js";

export function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function isCourseTaughtByUser(course, user) {
  if (!course || !user) return false;
  if (course.instructorId) {
    return String(course.instructorId) === String(user._id);
  }
  if (typeof user.fullName === "string" && user.fullName.trim() !== "") {
    return (
      String(course.instructor || "").trim().toLowerCase() ===
      user.fullName.trim().toLowerCase()
    );
  }
  return false;
}

export async function getInstructorCourseIds(user) {
  const conditions = [{ instructorId: user._id }];
  if (typeof user.fullName === "string" && user.fullName.trim() !== "") {
    conditions.push({
      instructorId: { $in: [null, undefined] },
      instructor: new RegExp(`^${escapeRegex(user.fullName.trim())}$`, "i"),
    });
  }

  const courses = await Course.find({ $or: conditions });
  return courses.map((course) => course._id);
}
