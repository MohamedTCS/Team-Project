import React, { useState } from "react";
import "./ReviewsRatings.css";

function ReviewsRatings() {
  const [reviews, setReviews] = useState([
    {
      id: 1,
      student: "Ahmed Mohamed",
      rating: 5,
      comment: "Excellent course and very helpful instructor.",
    },
    {
      id: 2,
      student: "Sara Ali",
      rating: 4,
      comment: "Good course with useful explanations.",
    },
  ]);

  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState("");

  const averageRating =
    reviews.length === 0
      ? 0
      : (
          reviews.reduce((total, review) => total + review.rating, 0) /
          reviews.length
        ).toFixed(1);

  const handleSubmit = (e) => {
    e.preventDefault();

    if (rating === 0 || comment.trim() === "") {
      alert("Please select a rating and write a review.");
      return;
    }

    const newReview = {
      id: Date.now(),
      student: "Current Student",
      rating,
      comment,
    };

    setReviews([newReview, ...reviews]);
    setRating(0);
    setComment("");
  };

  return (
    <div className="reviews-container">
      <h2>Reviews & Ratings</h2>

      <div className="rating-summary">
        <h3>{averageRating} / 5</h3>
        <p>Average Rating</p>
        <span>{reviews.length} Reviews</span>
      </div>

      <form className="review-form" onSubmit={handleSubmit}>
        <h3>Write Your Review</h3>

        <div className="rating-stars">
          {[1, 2, 3, 4, 5].map((star) => (
            <button
              type="button"
              key={star}
              className={star <= rating ? "star active" : "star"}
              onClick={() => setRating(star)}
              aria-label={`Rate ${star} out of 5`}
            >
              ★
            </button>
          ))}
        </div>

        <textarea
          placeholder="Write your review..."
          value={comment}
          onChange={(e) => setComment(e.target.value)}
          rows="4"
        />

        <button type="submit" className="submit-review">
          Submit Review
        </button>
      </form>

      <div className="reviews-list">
        <h3>Student Reviews</h3>

        {reviews.map((review) => (
          <div className="review-card" key={review.id}>
            <h4>{review.student}</h4>

            <div className="review-stars">
              {"★".repeat(review.rating)}
              <span>{"☆".repeat(5 - review.rating)}</span>
            </div>

            <p>{review.comment}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

export default ReviewsRatings;