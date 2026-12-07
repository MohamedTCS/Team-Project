import mongoose from "mongoose";
import AdvisingPlan from "../models/AdvisingPlan.js";
import Course from "../models/Course.js";

const COURSE_SELECT =
  "name code instructor creditHours semester department category";

function formatCourseItem(course) {
  return {
    id: course._id,
    name: course.name,
    code: course.code,
    instructor: course.instructor,
    creditHours: course.creditHours,
    semester: course.semester,
    department: course.department,
    category: course.category,
  };
}

function formatPlanResponse(planDoc, studentId) {
  const rawCourses = Array.isArray(planDoc?.courses) ? planDoc.courses : [];
  const courses = rawCourses
    .filter((item) => item && typeof item === "object" && item.name)
    .map(formatCourseItem);

  const totalCreditHours = courses.reduce(
    (sum, course) => sum + Number(course.creditHours || 0),
    0
  );

  return {
    id: planDoc?._id || null,
    student: planDoc?.student || studentId,
    courses,
    totalCourses: courses.length,
    totalCreditHours,
    updatedAt: planDoc?.updatedAt || null,
  };
}

export async function getMyAdvisingPlan(req, res, next) {
  try {
    const plan = await AdvisingPlan.findOne({ student: req.user._id }).populate(
      "courses",
      COURSE_SELECT
    );

    return res.status(200).json({
      status: "success",
      plan: formatPlanResponse(plan, req.user._id),
    });
  } catch (error) {
    return next(error);
  }
}

export async function addCourseToMyPlan(req, res, next) {
  try {
    const body = req.body || {};
    const courseId = body.courseId ?? body.course;

    if (typeof courseId !== "string" || !mongoose.isValidObjectId(courseId)) {
      return res.status(400).json({
        status: "error",
        message: "A valid courseId is required.",
      });
    }

    const courseDoc = await Course.findById(courseId);
    if (!courseDoc) {
      return res.status(404).json({
        status: "error",
        message: "Course not found.",
      });
    }

    let plan = await AdvisingPlan.findOne({ student: req.user._id });
    if (!plan) {
      plan = new AdvisingPlan({
        student: req.user._id,
        courses: [],
      });
    }

    const alreadyAdded = plan.courses.some(
      (id) => String(id) === String(courseDoc._id)
    );
    if (alreadyAdded) {
      return res.status(409).json({
        status: "error",
        message: "This course is already in your advising plan.",
      });
    }

    plan.courses.push(courseDoc._id);
    await plan.save();

    await plan.populate("courses", COURSE_SELECT);

    return res.status(200).json({
      status: "success",
      message: "Course added to advising plan.",
      plan: formatPlanResponse(plan, req.user._id),
    });
  } catch (error) {
    return next(error);
  }
}

export async function removeCourseFromMyPlan(req, res, next) {
  try {
    const { courseId } = req.params;

    if (typeof courseId !== "string" || !mongoose.isValidObjectId(courseId)) {
      return res.status(400).json({
        status: "error",
        message: "A valid courseId is required.",
      });
    }

    const plan = await AdvisingPlan.findOne({ student: req.user._id });
    if (!plan) {
      return res.status(200).json({
        status: "success",
        message: "Advising plan is already empty.",
        plan: formatPlanResponse(null, req.user._id),
      });
    }

    plan.courses = plan.courses.filter(
      (id) => String(id) !== String(courseId)
    );
    await plan.save();

    await plan.populate("courses", COURSE_SELECT);

    return res.status(200).json({
      status: "success",
      message: "Course removed from advising plan.",
      plan: formatPlanResponse(plan, req.user._id),
    });
  } catch (error) {
    return next(error);
  }
}
