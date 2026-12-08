function getId(value) {
  const id = value?.id ?? value?._id ?? value;
  return id === null || id === undefined ? "" : String(id);
}

export function getCourseId(record) {
  return getId(record?.course);
}

function getEnrollmentId(record) {
  return getId(record?.enrollment);
}

function getDateKey(value) {
  if (!value) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

export function getCourseEnrollments(enrollments = [], courseId) {
  if (!courseId) return [];
  return enrollments.filter(
    (enrollment) =>
      getCourseId(enrollment) === String(courseId) &&
      enrollment.status !== "dropped" &&
      !enrollment.studentReference
  );
}

export function getActiveCourseEnrollments(enrollments = [], courseId) {
  return getCourseEnrollments(enrollments, courseId).filter(
    (enrollment) => enrollment.status === "enrolled"
  );
}

export function getUngradedCourseEnrollments(
  enrollments = [],
  grades = [],
  courseId
) {
  const gradedEnrollmentIds = new Set(
    grades.map(getEnrollmentId).filter(Boolean)
  );

  return getCourseEnrollments(enrollments, courseId).filter(
    (enrollment) => !gradedEnrollmentIds.has(String(enrollment.id))
  );
}

export function getUnrecordedCourseEnrollments(
  enrollments = [],
  attendanceRecords = [],
  courseId,
  date
) {
  const recordedEnrollmentIds = new Set(
    attendanceRecords
      .filter(
        (record) =>
          getCourseId(record) === String(courseId) &&
          getDateKey(record.date) === getDateKey(date)
      )
      .map(getEnrollmentId)
      .filter(Boolean)
  );

  return getActiveCourseEnrollments(enrollments, courseId).filter(
    (enrollment) => !recordedEnrollmentIds.has(String(enrollment.id))
  );
}

export function hasAttendanceForEnrollmentOnDate(
  attendanceRecords = [],
  enrollmentId,
  date
) {
  return attendanceRecords.some(
    (record) =>
      getEnrollmentId(record) === String(enrollmentId) &&
      getDateKey(record.date) === getDateKey(date)
  );
}
