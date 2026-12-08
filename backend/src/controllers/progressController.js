import mongoose from "mongoose";
import {
  getAdvisorProgressOverview,
  getStudentCourseProgress,
  getStudentProgress,
} from "../services/progressService.js";

export async function getMyProgress(req, res, next) {
  try {
    const result = await getStudentProgress(req.user._id, {
      semester: req.query?.semester,
    });

    if (result.error) {
      const { status, ...errorResponse } = result.error;
      return res.status(status).json({
        status: "error",
        ...errorResponse,
      });
    }

    return res.status(200).json({
      status: "success",
      ...result.data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getMyCourseProgress(req, res, next) {
  try {
    const { courseId } = req.params;

    if (!mongoose.isValidObjectId(courseId)) {
      return res.status(400).json({
        status: "error",
        message: "Invalid course ID.",
      });
    }

    const result = await getStudentCourseProgress(req.user._id, courseId, {
      semester: req.query?.semester,
    });

    if (result.error) {
      const { status, ...errorResponse } = result.error;
      return res.status(status).json({
        status: "error",
        ...errorResponse,
      });
    }

    return res.status(200).json({
      status: "success",
      ...result.data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getStudentProgressById(req, res, next) {
  try {
    const { studentId } = req.params;

    if (!mongoose.isValidObjectId(studentId)) {
      return res.status(400).json({
        status: "error",
        message: "Invalid student ID.",
      });
    }

    const result = await getStudentProgress(studentId, {
      semester: req.query?.semester,
    });

    if (result.error) {
      const { status, ...errorResponse } = result.error;
      return res.status(status).json({
        status: "error",
        ...errorResponse,
      });
    }

    return res.status(200).json({
      status: "success",
      ...result.data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getStudentCourseProgressById(req, res, next) {
  try {
    const { studentId, courseId } = req.params;

    if (!mongoose.isValidObjectId(studentId)) {
      return res.status(400).json({
        status: "error",
        message: "Invalid student ID.",
      });
    }

    if (!mongoose.isValidObjectId(courseId)) {
      return res.status(400).json({
        status: "error",
        message: "Invalid course ID.",
      });
    }

    const result = await getStudentCourseProgress(studentId, courseId, {
      semester: req.query?.semester,
    });

    if (result.error) {
      const { status, ...errorResponse } = result.error;
      return res.status(status).json({
        status: "error",
        ...errorResponse,
      });
    }

    return res.status(200).json({
      status: "success",
      ...result.data,
    });
  } catch (error) {
    return next(error);
  }
}

export async function getProgressOverview(req, res, next) {
  try {
    const result = await getAdvisorProgressOverview({
      semester: req.query?.semester,
    });

    return res.status(200).json({
      status: "success",
      ...result.data,
    });
  } catch (error) {
    return next(error);
  }
}
