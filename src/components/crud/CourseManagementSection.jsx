import { useState, useEffect } from "react";
import DisplayRecord from "./DisplayRecord";
import CreateRecord from "./CreateRecord";
import UpdateRecord from "./UpdateRecord";
import DeleteRecord from "./DeleteRecord";
import { apiRequest } from "../../services/api";
import { getStoredUser, normalizeRole } from "../../utils/auth";

/**
 * Instructor-only course management backed by the Instructor-scoped course API.
 */
function CourseManagementSection({ onRefresh }) {
  const [activeAction, setActiveAction] = useState("list");
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusError, setStatusError] = useState("");

  const userRole = normalizeRole(getStoredUser()?.role);
  const canDelete = userRole === "Instructor";

  useEffect(() => {
    let active = true;
    apiRequest("/api/courses")
      .then((data) => {
        if (!active) return;
        const normalized = (data?.courses || []).map((c) => ({
          ...c,
          hours: c.creditHours ?? c.hours ?? 3,
        }));
        setCourses(normalized);
        setStatusError("");
      })
      .catch((err) => {
        if (!active) return;
        setStatusError(err.message || "Failed to load courses.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleCreateCourse = async (newCourse) => {
    setStatusError("");
    const data = await apiRequest("/api/courses", {
      method: "POST",
      body: JSON.stringify({
        name: newCourse.name,
        code: newCourse.code,
        instructor: newCourse.instructor,
        creditHours: Number(newCourse.hours),
      }),
    });
    if (data?.course) {
      const saved = { ...data.course, hours: data.course.creditHours };
      setCourses((prev) => [saved, ...prev]);
    }
    if (onRefresh) await onRefresh();
  };

  const handleUpdateCourse = async (updatedCourse) => {
    setStatusError("");
    const data = await apiRequest(`/api/courses/${updatedCourse.id}`, {
      method: "PUT",
      body: JSON.stringify({
        name: updatedCourse.name,
        code: updatedCourse.code,
        instructor: updatedCourse.instructor,
        creditHours: Number(updatedCourse.hours),
      }),
    });
    if (data?.course) {
      const saved = { ...data.course, hours: data.course.creditHours };
      setCourses((prev) =>
        prev.map((course) =>
          String(course.id) === String(saved.id) ? saved : course
        )
      );
    }
    if (onRefresh) await onRefresh();
  };

  const handleDeleteCourse = async (courseId) => {
    setStatusError("");
    try {
      await apiRequest(`/api/courses/${courseId}`, {
        method: "DELETE",
      });
      setCourses((prev) => prev.filter((course) => course.id !== courseId));
      if (onRefresh) await onRefresh();
    } catch (err) {
      setStatusError(err.message || "Unable to delete course. Please try again.");
    }
  };

  const tabs = [
    { key: "list", label: "All Courses" },
    { key: "create", label: "Create Course" },
    { key: "update", label: "Update Course" },
    ...(canDelete ? [{ key: "delete", label: "Delete Course" }] : []),
  ];

  return (
    <div className="course-management-section">
      <div className="ui-tabs">
        {tabs.map((tab) => (
          <button
            key={tab.key}
            type="button"
            onClick={() => setActiveAction(tab.key)}
            className={`ui-tab-btn ${activeAction === tab.key ? "active" : ""}`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {statusError && <div className="ui-feedback-error">{statusError}</div>}

      {loading ? (
        <div className="ui-loading-banner">Loading courses...</div>
      ) : (
        <>
          {activeAction === "list" && <DisplayRecord courses={courses} />}
          {activeAction === "create" && (
            <CreateRecord onCreateCourse={handleCreateCourse} />
          )}
          {activeAction === "update" && (
            <UpdateRecord courses={courses} onUpdateCourse={handleUpdateCourse} />
          )}
          {activeAction === "delete" && canDelete && (
            <DeleteRecord courses={courses} onDeleteCourse={handleDeleteCourse} />
          )}
        </>
      )}
    </div>
  );
}

export default CourseManagementSection;
