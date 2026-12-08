function knownStudentId(record) {
  if (!record || record.studentReference) return null;
  const student = record.student;
  const id =
    student && typeof student === "object"
      ? student.id || student._id
      : student;
  return id ? String(id) : null;
}

export function countUniqueKnownStudents(records) {
  return new Set(
    (Array.isArray(records) ? records : [])
      .map(knownStudentId)
      .filter(Boolean)
  ).size;
}

export function countUnresolvedStudentReferences(records) {
  return (Array.isArray(records) ? records : []).filter(
    (record) => record?.studentReference
  ).length;
}
