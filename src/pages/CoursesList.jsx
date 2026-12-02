import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import SearchFilter from "../components/interactive/SearchFilter";
import DisplayRecord from "../components/crud/DisplayRecord";
import AdvisingPlan from "../components/interactive/AdvisingPlan";
import { apiRequest } from "../services/api";
import "./CoursesList.css";

function CoursesList() {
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
      <div className="courses-header">
        <h1>Courses List</h1>
        <p>Search, browse, and select courses for your advising plan</p>
      </div>

      <div
        className="courses-tabs"
        style={{
          display: "flex",
          justifyContent: "center",
          gap: "12px",
          flexWrap: "wrap",
          marginBottom: "24px",
        }}
      >
        <button
          type="button"
          onClick={() => setActiveTab("search")}
          style={{
            padding: "10px 18px",
            borderRadius: "8px",
            border: "1px solid #1d4ed8",
            background: activeTab === "search" ? "#1d4ed8" : "#ffffff",
            color: activeTab === "search" ? "#ffffff" : "#1d4ed8",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Search & Filter
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("table")}
          style={{
            padding: "10px 18px",
            borderRadius: "8px",
            border: "1px solid #1d4ed8",
            background: activeTab === "table" ? "#1d4ed8" : "#ffffff",
            color: activeTab === "table" ? "#ffffff" : "#1d4ed8",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Courses Table
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("plan")}
          style={{
            padding: "10px 18px",
            borderRadius: "8px",
            border: "1px solid #1d4ed8",
            background: activeTab === "plan" ? "#1d4ed8" : "#ffffff",
            color: activeTab === "plan" ? "#ffffff" : "#1d4ed8",
            fontWeight: 600,
            cursor: "pointer",
          }}
        >
          Advising Plan (Course Selection)
        </button>
      </div>

      {loading && <p style={{ textAlign: "center" }}>Loading courses...</p>}

      {error && (
        <div
          style={{
            maxWidth: "800px",
            margin: "0 auto 20px",
            padding: "12px 16px",
            borderRadius: "8px",
            background: "#fee2e2",
            color: "#991b1b",
            textAlign: "center",
          }}
        >
          {error}
        </div>
      )}

      {!loading && !error && (
        <>
          {activeTab === "search" && (
            <SearchFilter courses={courses} onViewDetails={handleViewDetails} />
          )}

          {activeTab === "table" && (
            <DisplayRecord courses={courses} onViewDetails={handleViewDetails} />
          )}

          {activeTab === "plan" && <AdvisingPlan courses={courses} />}
        </>
      )}
    </div>
  );
}

export default CoursesList;
