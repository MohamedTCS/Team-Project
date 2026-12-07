import { useState, useEffect } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import SearchFilter from "../components/interactive/SearchFilter";
import DisplayRecord from "../components/crud/DisplayRecord";
import AdvisingPlan from "../components/interactive/AdvisingPlan";
import { apiRequest } from "../services/api";
import "./CoursesList.css";

function CoursesList() {
  const [searchParams] = useSearchParams();
  const initialSearch = searchParams.get("search") || "";
  const [activeTab, setActiveTab] = useState("search");
  const [courses, setCourses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const navigate = useNavigate();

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
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || "Failed to load courses from backend.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleViewDetails = (course) => {
    navigate(`/courses/${course.id}`);
  };

  return (
    <div className="courses-page">
      <div className="courses-page-container">
        <div className="courses-header">
          <h1>Courses List</h1>
          <p>Search, browse, and select courses for your advising plan</p>
        </div>

        <div className="courses-tabs ui-tabs ui-tabs-centered">
          <button
            type="button"
            className={`ui-tab-btn ${activeTab === "search" ? "active" : ""}`}
            onClick={() => setActiveTab("search")}
          >
            Search & Filter
          </button>

          <button
            type="button"
            className={`ui-tab-btn ${activeTab === "table" ? "active" : ""}`}
            onClick={() => setActiveTab("table")}
          >
            Courses Table
          </button>

          <button
            type="button"
            className={`ui-tab-btn ${activeTab === "plan" ? "active" : ""}`}
            onClick={() => setActiveTab("plan")}
          >
            Advising Plan (Course Selection)
          </button>
        </div>

        {loading && <div className="ui-loading-banner">Loading courses...</div>}

        {error && <div className="ui-feedback-error">{error}</div>}

        {!loading && !error && (
          <>
            {activeTab === "search" && (
              <SearchFilter
                key={initialSearch}
                courses={courses}
                onViewDetails={handleViewDetails}
                initialSearch={initialSearch}
              />
            )}

            {activeTab === "table" && (
              <DisplayRecord courses={courses} onViewDetails={handleViewDetails} />
            )}

            {activeTab === "plan" && <AdvisingPlan courses={courses} />}
          </>
        )}
      </div>
    </div>
  );
}

export default CoursesList;
