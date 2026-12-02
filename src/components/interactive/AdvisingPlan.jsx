import { useState, useEffect } from "react";
import { apiRequest } from "../../services/api";
import { getStoredUser, normalizeRole } from "../../utils/auth";
import "./AdvisingPlan.css";

function AdvisingPlan({ courses: propCourses }) {
  const user = getStoredUser();
  const role = normalizeRole(user?.role);
  const isStudent = role === "Student";

  const [fetchedCourses, setFetchedCourses] = useState([]);
  const [plan, setPlan] = useState([]);
  const [loading, setLoading] = useState(isStudent);
  const [busyCourseId, setBusyCourseId] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const availableCourses =
    propCourses && propCourses.length > 0
      ? propCourses.map((course) => ({
          ...course,
          credits: course.credits ?? course.creditHours ?? course.hours ?? 3,
        }))
      : fetchedCourses;

  const normalizePlanCourses = (coursesList = []) =>
    coursesList.map((course) => ({
      ...course,
      credits: course.creditHours ?? course.credits ?? course.hours ?? 3,
    }));

  useEffect(() => {
    if (!isStudent) return;
    let active = true;
    const requests = [apiRequest("/api/advising-plan")];
    if (!propCourses || propCourses.length === 0) {
      requests.push(apiRequest("/api/courses"));
    }

    Promise.all(requests)
      .then(([planData, coursesData]) => {
        if (!active) return;
        setPlan(normalizePlanCourses(planData?.plan?.courses || []));
        if (coursesData?.courses) {
          setFetchedCourses(
            coursesData.courses.map((c) => ({
              ...c,
              credits: c.creditHours ?? c.hours ?? 3,
            }))
          );
        }
        setError("");
      })
      .catch((err) => {
        if (active) {
          setError(err.message || "Failed to load advising plan.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isStudent, propCourses]);

  const addCourse = async (course) => {
    setError("");
    setSuccess("");

    if (plan.some((item) => String(item.id) === String(course.id))) {
      setError("This course is already in your advising plan.");
      return;
    }

    setBusyCourseId(course.id);
    try {
      const data = await apiRequest("/api/advising-plan/courses", {
        method: "POST",
        body: JSON.stringify({ courseId: course.id }),
      });
      setPlan(normalizePlanCourses(data?.plan?.courses || []));
      setSuccess(`"${course.name}" added to your advising plan.`);
    } catch (err) {
      setError(err.message || "Failed to add course to advising plan.");
    } finally {
      setBusyCourseId(null);
    }
  };

  const removeCourse = async (courseId) => {
    setError("");
    setSuccess("");
    setBusyCourseId(courseId);
    try {
      const data = await apiRequest(`/api/advising-plan/courses/${courseId}`, {
        method: "DELETE",
      });
      setPlan(normalizePlanCourses(data?.plan?.courses || []));
      setSuccess("Course removed from your advising plan.");
    } catch (err) {
      setError(err.message || "Failed to remove course from advising plan.");
    } finally {
      setBusyCourseId(null);
    }
  };

  const totalCredits = plan.reduce(
    (total, course) => total + Number(course.credits || 0),
    0
  );

  if (!isStudent) {
    return (
      <div className="advising-container">
        <h2>Academic Advising Plan</h2>
        <p className="advising-description">
          Personal advising plans are available exclusively to Student accounts.
        </p>
      </div>
    );
  }

  return (
    <div className="advising-container">
      <h2>Academic Advising Plan</h2>
      <p className="advising-description">
        Select courses and organize your semester plan.
      </p>

      {loading && <p style={{ textAlign: "center" }}>Loading advising plan...</p>}

      {error && (
        <div
          style={{
            marginBottom: "16px",
            padding: "10px 14px",
            borderRadius: "8px",
            background: "#fee2e2",
            color: "#991b1b",
          }}
        >
          {error}
        </div>
      )}

      {success && (
        <div
          style={{
            marginBottom: "16px",
            padding: "10px 14px",
            borderRadius: "8px",
            background: "#dcfce7",
            color: "#166534",
          }}
        >
          {success}
        </div>
      )}

      {!loading && (
        <>
          <section className="available-courses">
            <h3>Available Courses</h3>

            {availableCourses.length === 0 ? (
              <p className="empty-plan">No courses available to select.</p>
            ) : (
              <div className="advising-courses-grid">
                {availableCourses.map((course) => {
                  const isAdded = plan.some(
                    (item) => String(item.id) === String(course.id)
                  );
                  return (
                    <div className="advising-course-card" key={course.id}>
                      <h4>{course.name}</h4>

                      <p>
                        <strong>Code:</strong> {course.code}
                      </p>

                      <p>
                        <strong>Instructor:</strong> {course.instructor}
                      </p>

                      <p>
                        <strong>Credits:</strong> {course.credits}
                      </p>

                      <button
                        type="button"
                        onClick={() => addCourse(course)}
                        disabled={isAdded || busyCourseId === course.id}
                      >
                        {busyCourseId === course.id
                          ? "Adding..."
                          : isAdded
                          ? "Added"
                          : "Add to Plan"}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className="selected-plan">
            <h3>My Advising Plan</h3>

            {plan.length === 0 ? (
              <p className="empty-plan">
                No courses added yet. Choose courses above.
              </p>
            ) : (
              <div className="plan-list">
                {plan.map((course) => (
                  <div className="plan-item" key={course.id}>
                    <div>
                      <h4>{course.name}</h4>
                      <p>
                        {course.code} | {course.credits} Credit Hours
                      </p>
                    </div>

                    <button
                      type="button"
                      className="remove-course"
                      onClick={() => removeCourse(course.id)}
                      disabled={busyCourseId === course.id}
                    >
                      {busyCourseId === course.id ? "Removing..." : "Remove"}
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="plan-summary">
              <div>
                <span>Total Courses</span>
                <strong>{plan.length}</strong>
              </div>

              <div>
                <span>Total Credit Hours</span>
                <strong>{totalCredits}</strong>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

export default AdvisingPlan;
