import { useState, useEffect } from "react";
import { apiRequest } from "../../services/api";
import { getStoredUser, normalizeRole } from "../../utils/auth";
import "./ReviewsRating.css";

function ReviewsRatings({ courseId }) {
  const currentUser = getStoredUser();
  const role = normalizeRole(currentUser?.role);
  const isStudent = role === "Student";
  const isAdvisor = role === "Advisor";

  const [reviews, setReviews] = useState([]);
  const [averageRating, setAverageRating] = useState(0);
  const [loading, setLoading] = useState(Boolean(courseId));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");
  const [editingReviewId, setEditingReviewId] = useState(null);

  const recomputeSummary = (list) => {
    if (list.length === 0) {
      setAverageRating(0);
    } else {
      const avg =
        list.reduce((total, r) => total + Number(r.rating || 0), 0) /
        list.length;
      setAverageRating(Number(avg.toFixed(1)));
    }
  };

  useEffect(() => {
    if (!courseId) return;
    let active = true;
    apiRequest(`/api/courses/${courseId}/reviews`)
      .then((data) => {
        if (!active) return;
        const list = data?.reviews || [];
        setReviews(list);
        setAverageRating(data?.averageRating ?? 0);
        setError("");
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || "Failed to load course reviews.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [courseId]);

  const myReview = isStudent
    ? reviews.find(
        (r) => String(r.student?.id || r.student) === String(currentUser?.id)
      )
    : null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");

    if (!courseId) {
      setError("Course ID is missing.");
      return;
    }

    if (rating < 1 || rating > 5) {
      setError("Please select a star rating between 1 and 5.");
      return;
    }

    const trimmedComment = comment.trim();
    if (trimmedComment.length < 3) {
      setError("Review comment must be at least 3 characters.");
      return;
    }

    setSubmitting(true);
    try {
      if (editingReviewId) {
        const data = await apiRequest(`/api/reviews/${editingReviewId}`, {
          method: "PATCH",
          body: JSON.stringify({ rating, comment: trimmedComment }),
        });
        const updatedList = reviews.map((r) =>
          String(r.id) === String(editingReviewId) ? data.review : r
        );
        setReviews(updatedList);
        recomputeSummary(updatedList);
        setEditingReviewId(null);
        setRating(0);
        setComment("");
        setSuccess("Review updated successfully.");
      } else {
        const data = await apiRequest(`/api/courses/${courseId}/reviews`, {
          method: "POST",
          body: JSON.stringify({ rating, comment: trimmedComment }),
        });
        const updatedList = [data.review, ...reviews];
        setReviews(updatedList);
        recomputeSummary(updatedList);
        setRating(0);
        setComment("");
        setSuccess("Review submitted successfully.");
      }
    } catch (err) {
      setError(err.message || "Failed to save review.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleStartEdit = (review) => {
    setEditingReviewId(review.id);
    setRating(review.rating);
    setComment(review.comment);
    setError("");
    setSuccess("");
  };

  const handleCancelEdit = () => {
    setEditingReviewId(null);
    setRating(0);
    setComment("");
    setError("");
  };

  const handleDelete = async (reviewId) => {
    setError("");
    setSuccess("");
    setSubmitting(true);
    try {
      await apiRequest(`/api/reviews/${reviewId}`, { method: "DELETE" });
      const updatedList = reviews.filter(
        (r) => String(r.id) !== String(reviewId)
      );
      setReviews(updatedList);
      recomputeSummary(updatedList);
      if (String(editingReviewId) === String(reviewId)) {
        handleCancelEdit();
      }
      setSuccess("Review deleted successfully.");
    } catch (err) {
      setError(err.message || "Failed to delete review.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="reviews-container">
      <h2>Reviews & Ratings</h2>

      {error && (
        <div
          style={{
            marginBottom: "14px",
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
            marginBottom: "14px",
            padding: "10px 14px",
            borderRadius: "8px",
            background: "#dcfce7",
            color: "#166534",
          }}
        >
          {success}
        </div>
      )}

      <div className="rating-summary">
        <h3>{averageRating} / 5</h3>
        <p>Average Rating</p>
        <span>{reviews.length} Reviews</span>
      </div>

      {isStudent && (!myReview || editingReviewId) && (
        <form className="review-form" onSubmit={handleSubmit}>
          <h3>{editingReviewId ? "Edit Your Review" : "Write Your Review"}</h3>

          <div className="rating-stars">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                type="button"
                key={star}
                className={star <= rating ? "star active" : "star"}
                onClick={() => setRating(star)}
                aria-label={`Rate ${star} out of 5`}
                disabled={submitting}
              >
                ★
              </button>
            ))}
          </div>

          <textarea
            placeholder="Write your review (at least 3 characters)..."
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            rows="4"
            disabled={submitting}
          />

          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            <button
              type="submit"
              className="submit-review"
              disabled={submitting}
            >
              {submitting
                ? "Saving..."
                : editingReviewId
                ? "Update Review"
                : "Submit Review"}
            </button>

            {editingReviewId && (
              <button
                type="button"
                onClick={handleCancelEdit}
                disabled={submitting}
                style={{
                  padding: "10px 18px",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                  background: "#fff",
                  cursor: "pointer",
                }}
              >
                Cancel
              </button>
            )}
          </div>
        </form>
      )}

      <div className="reviews-list">
        <h3>Student Reviews</h3>

        {loading ? (
          <p>Loading reviews...</p>
        ) : reviews.length === 0 ? (
          <p>No reviews yet for this course.</p>
        ) : (
          reviews.map((review) => {
            const isOwner =
              isStudent &&
              String(review.student?.id || review.student) ===
                String(currentUser?.id);
            const canDelete = isOwner || isAdvisor;

            return (
              <div className="review-card" key={review.id}>
                <h4>{review.student?.fullName || "Student"}</h4>

                <div className="review-stars">
                  {"★".repeat(review.rating)}
                  <span>{"☆".repeat(5 - review.rating)}</span>
                </div>

                <p>{review.comment}</p>

                {(isOwner || canDelete) && (
                  <div
                    style={{
                      display: "flex",
                      gap: "10px",
                      marginTop: "10px",
                    }}
                  >
                    {isOwner && (
                      <button
                        type="button"
                        onClick={() => handleStartEdit(review)}
                        disabled={submitting}
                        style={{
                          padding: "6px 12px",
                          borderRadius: "6px",
                          border: "1px solid #1d4ed8",
                          background: "#fff",
                          color: "#1d4ed8",
                          cursor: "pointer",
                        }}
                      >
                        Edit
                      </button>
                    )}

                    {canDelete && (
                      <button
                        type="button"
                        onClick={() => handleDelete(review.id)}
                        disabled={submitting}
                        style={{
                          padding: "6px 12px",
                          borderRadius: "6px",
                          border: "none",
                          background: "#dc2626",
                          color: "#fff",
                          cursor: "pointer",
                        }}
                      >
                        Delete
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

export default ReviewsRatings;
