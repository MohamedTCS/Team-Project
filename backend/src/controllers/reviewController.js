import mongoose from "mongoose";
import { ROLE } from "../constants/roles.js";
import Course from "../models/Course.js";
import Review from "../models/Review.js";
import { isCourseTaughtByUser } from "../utils/courseAccess.js";

const STUDENT_SELECT = "fullName studentId";

function formatReviewResponse(reviewDoc) {
  const student =
    reviewDoc.student && reviewDoc.student.fullName
      ? {
          id: reviewDoc.student._id,
          fullName: reviewDoc.student.fullName,
          studentId: reviewDoc.student.studentId,
        }
      : reviewDoc.student;

  return {
    id: reviewDoc._id,
    course: reviewDoc.course,
    student,
    rating: reviewDoc.rating,
    comment: reviewDoc.comment,
    createdAt: reviewDoc.createdAt,
    updatedAt: reviewDoc.updatedAt,
  };
}

function validateReviewFields(body, { isUpdate = false } = {}) {
  const errors = [];
  const data = {};

  if (!isUpdate || body.rating !== undefined) {
    const parsed = Number(body.rating);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > 5) {
      errors.push("rating must be a whole number between 1 and 5.");
    } else {
      data.rating = parsed;
    }
  }

  if (!isUpdate || body.comment !== undefined) {
    if (typeof body.comment !== "string") {
      errors.push("comment is required and must be a string.");
    } else {
      const trimmed = body.comment.trim();
      if (trimmed.length < 3 || trimmed.length > 1000) {
        errors.push("comment must be between 3 and 1000 characters.");
      } else {
        data.comment = trimmed;
      }
    }
  }

  return { errors, data };
}

export async function getCourseReviews(req, res, next) {
  try {
    const { courseId } = req.params;

    if (!mongoose.isValidObjectId(courseId)) {
      return res.status(400).json({
        status: "error",
        message: "Invalid course ID.",
      });
    }

    const course = await Course.findById(courseId);
    if (!course) {
      return res.status(404).json({
        status: "error",
        message: "Course not found.",
      });
    }

    if (
      req.user.role === ROLE.INSTRUCTOR &&
      !isCourseTaughtByUser(course, req.user)
    ) {
      return res.status(403).json({
        status: "error",
        message:
          "Access denied. Instructors can only view reviews for courses assigned to them.",
      });
    }

    const reviews = await Review.find({ course: courseId })
      .populate("student", STUDENT_SELECT)
      .sort({ createdAt: -1 });

    const count = reviews.length;
    const averageRating =
      count === 0
        ? 0
        : Number(
            (
              reviews.reduce((sum, item) => sum + Number(item.rating || 0), 0) /
              count
            ).toFixed(1)
          );

    return res.status(200).json({
      status: "success",
      count,
      averageRating,
      reviews: reviews.map(formatReviewResponse),
    });
  } catch (error) {
    return next(error);
  }
}

export async function createCourseReview(req, res, next) {
  try {
    const { courseId } = req.params;
    const body = req.body || {};

    if (!mongoose.isValidObjectId(courseId)) {
      return res.status(400).json({
        status: "error",
        message: "Invalid course ID.",
      });
    }

    const courseExists = await Course.exists({ _id: courseId });
    if (!courseExists) {
      return res.status(404).json({
        status: "error",
        message: "Course not found.",
      });
    }

    const { errors, data } = validateReviewFields(body, { isUpdate: false });
    if (errors.length > 0) {
      return res.status(400).json({
        status: "error",
        message: "Validation failed",
        errors,
      });
    }

    const existing = await Review.findOne({
      course: courseId,
      student: req.user._id,
    });
    if (existing) {
      return res.status(409).json({
        status: "error",
        message: "You have already submitted a review for this course.",
      });
    }

    const created = await Review.create({
      course: courseId,
      student: req.user._id,
      rating: data.rating,
      comment: data.comment,
    });

    await created.populate("student", STUDENT_SELECT);

    return res.status(201).json({
      status: "success",
      message: "Review submitted successfully.",
      review: formatReviewResponse(created),
    });
  } catch (error) {
    if (error?.code === 11000) {
      return res.status(409).json({
        status: "error",
        message: "You have already submitted a review for this course.",
      });
    }
    return next(error);
  }
}

export async function updateReview(req, res, next) {
  try {
    const { id } = req.params;
    const body = req.body || {};

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        status: "error",
        message: "Invalid review ID.",
      });
    }

    const existing = await Review.findById(id);
    if (!existing) {
      return res.status(404).json({
        status: "error",
        message: "Review not found.",
      });
    }

    if (String(existing.student) !== String(req.user._id)) {
      return res.status(403).json({
        status: "error",
        message: "Access denied. You can only edit your own reviews.",
      });
    }

    if (body.rating === undefined && body.comment === undefined) {
      return res.status(400).json({
        status: "error",
        message: "Provide rating or comment to update.",
      });
    }

    const { errors, data } = validateReviewFields(body, { isUpdate: true });
    if (errors.length > 0) {
      return res.status(400).json({
        status: "error",
        message: "Validation failed",
        errors,
      });
    }

    if (data.rating !== undefined) existing.rating = data.rating;
    if (data.comment !== undefined) existing.comment = data.comment;

    await existing.save();
    await existing.populate("student", STUDENT_SELECT);

    return res.status(200).json({
      status: "success",
      message: "Review updated successfully.",
      review: formatReviewResponse(existing),
    });
  } catch (error) {
    return next(error);
  }
}

export async function deleteReview(req, res, next) {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) {
      return res.status(400).json({
        status: "error",
        message: "Invalid review ID.",
      });
    }

    const existing = await Review.findById(id);
    if (!existing) {
      return res.status(404).json({
        status: "error",
        message: "Review not found.",
      });
    }

    const isOwner = String(existing.student) === String(req.user._id);
    const isAdvisor = req.user.role === ROLE.ADVISOR;

    if (!isOwner && !isAdvisor) {
      return res.status(403).json({
        status: "error",
        message: "Access denied. You can only delete your own reviews.",
      });
    }

    await existing.deleteOne();

    return res.status(200).json({
      status: "success",
      message: "Review deleted successfully.",
    });
  } catch (error) {
    return next(error);
  }
}
