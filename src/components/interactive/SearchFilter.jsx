import React, { useState } from "react";
import "./SearchFilter.css";

function SearchFilter() {
  const [search, setSearch] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("All");

  const courses = [
    {
      id: 1,
      name: "Programming",
      code: "CS101",
      category: "Computer Science",
      instructor: "Ahmed Mohamed"
    },
    {
      id: 2,
      name: "Database",
      code: "CS202",
      category: "Computer Science",
      instructor: "Mohamed Ali"
    },
    {
      id: 3,
      name: "Data Structures",
      code: "CS203",
      category: "Computer Science",
      instructor: "Omar Hassan"
    },
    {
      id: 4,
      name: "Linear Algebra",
      code: "MA201",
      category: "Mathematics",
      instructor: "Sara Ahmed"
    },
    {
      id: 5,
      name: "Calculus",
      code: "MA202",
      category: "Mathematics",
      instructor: "Mona Ali"
    }
  ];

  const filteredCourses = courses.filter((course) => {
    const matchesSearch =
      course.name.toLowerCase().includes(search.toLowerCase()) ||
      course.code.toLowerCase().includes(search.toLowerCase()) ||
      course.instructor.toLowerCase().includes(search.toLowerCase());

    const matchesCategory =
      selectedCategory === "All" ||
      course.category === selectedCategory;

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
          <option value="All">All Categories</option>
          <option value="Computer Science">Computer Science</option>
          <option value="Mathematics">Mathematics</option>
        </select>
      </div>

      <p className="search-results-count">
        Results Found: {filteredCourses.length}
      </p>

      <div className="search-courses-grid">
        {filteredCourses.length > 0 ? (
          filteredCourses.map((course) => (
            <div className="search-course-card" key={course.id}>
              <h3>{course.name}</h3>

              <p>
                <strong>Code:</strong> {course.code}
              </p>

              <p>
                <strong>Instructor:</strong> {course.instructor}
              </p>

              <span className="search-course-category">
                {course.category}
              </span>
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