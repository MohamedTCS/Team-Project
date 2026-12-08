import Course from "../models/Course.js";
import { ROLE } from "../constants/roles.js";

export function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function isCourseTaughtByUser(course, user) {
  return Boolean(
    course?.instructorId &&
      user?.role === ROLE.INSTRUCTOR &&
      user?._id &&
      String(course.instructorId) === String(user._id)
  );
}

export async function getInstructorCourseIds(user) {
  if (user?.role !== ROLE.INSTRUCTOR || !user?._id) return [];
  const courses = await Course.find({ instructorId: user._id });
  return courses.map((course) => course._id);
}
