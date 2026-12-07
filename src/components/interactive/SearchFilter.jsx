import { useState, useMemo } from "react";
import "./SearchFilter.css";

const FALLBACK_COURSES = [
  {
    id: 1,
    name: "Programming",
    code: "CS101",
    category: "Computer Science",
    instructor: "Ahmed Mohamed",
  },
  {
    id: 2,
    name: "Database",
    code: "CS202",
    category: "Computer Science",
    instructor: "Mohamed Ali",
  },
  {
    id: 3,
    name: "Data Structures",
    code: "CS203",
    category: "Computer Science",
    instructor: "Omar Hassan",
  },
  {
    id: 4,
    name: "Linear Algebra",
    code: "MA201",
    category: "Mathematics",
    instructor: "Sara Ahmed",
  },
  {
    id: 5,
    name: "Calculus",
    code: "MA202",
    category: "Mathematics",
    instructor: "Mona Ali",
  },
];

function SearchFilter({ courses: propCourses, onViewDetails, initialSearch = "" }) {
  const [search, setSearch] = useState(initialSearch);
  const [selectedCategory, setSelectedCategory] = useState("All");

  const courses = Array.isArray(propCourses) ? propCourses : FALLBACK_COURSES;

  const categories = useMemo(() => {
    const set = new Set();
    for (const c of courses) {
      const cat = c.category || c.department;
      if (cat) set.add(cat);
    }
    return ["All", ...Array.from(set)];
  }, [courses]);

  const filteredCourses = courses.filter((course) => {
    const q = search.toLowerCase();
    const matchesSearch =
      String(course.name || "").toLowerCase().includes(q) ||
      String(course.code || "").toLowerCase().includes(q) ||
      String(course.instructor || "").toLowerCase().includes(q);

    const courseCat = course.category || course.department || "";
    const matchesCategory =
      selectedCategory === "All" || courseCat === selectedCategory;

    return matchesSearch && matchesCategory;
  });

  return (
    <div className="search-filter-container">
      <div className="search-filter-header">
        <h1>Search and Filter Courses</h1>
        <p>Find courses by name, code, or category</p>
      </div>

      <div className="search-filter-controls">
        <input
          type="text"
          placeholder="Search courses..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        <select
          value={selectedCategory}
          onChange={(e) => setSelectedCategory(e.target.value)}
        >
          {categories.map((cat) => (
            <option key={cat} value={cat}>
              {cat === "All" ? "All Categories" : cat}
            </option>
          ))}
        </select>
      </div>

      <p className="search-results-count">
        Results Found: {filteredCourses.length}
      </p>

      <div className="search-courses-grid">
        {filteredCourses.length > 0 ? (
          filteredCourses.map((course) => (
            <div className="search-course-card" key={course.id}>
              <div className="search-card-top">
                <span className="search-course-code">{course.code}</span>
                {(course.category || course.department) && (
                  <span className="search-course-category">
                    {course.category || course.department}
                  </span>
                )}
              </div>

              <h3>{course.name}</h3>

              <p>
                <strong>Code:</strong> {course.code}
              </p>

              <p>
                <strong>Instructor:</strong> {course.instructor}
              </p>

              {onViewDetails && (
                <button
                  type="button"
                  className="search-details-btn"
                  onClick={() => onViewDetails(course)}
                >
                  View Details
                </button>
              )}
            </div>
          ))
        ) : (
          <div className="search-no-results">
            No courses found.
          </div>
        )}
      </div>
    </div>
  );
}

export default SearchFilter;
