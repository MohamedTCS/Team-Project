import AdvisingPlan from "./AdvisingPlan.js";
import Admin from "./Admin.js";
import Advisor from "./Advisor.js";
import Alert from "./Alert.js";
import Attendance from "./Attendance.js";
import Course from "./Course.js";
import Enrollment from "./Enrollment.js";
import Grade from "./Grade.js";
import Instructor from "./Instructor.js";
import Notification from "./Notification.js";
import Review from "./Review.js";
import Student from "./Student.js";
import UserIdentity from "./UserIdentity.js";

const MODELS = [
  Admin,
  Advisor,
  UserIdentity,
  Student,
  Instructor,
  Course,
  Enrollment,
  Grade,
  Attendance,
  Alert,
  AdvisingPlan,
  Notification,
  Review,
];

export async function ensureDatabaseIndexes() {
  await Promise.all(MODELS.map((Model) => Model.init()));
}

export {
  Admin,
  Advisor,
  AdvisingPlan,
  Alert,
  Attendance,
  Course,
  Enrollment,
  Grade,
  Instructor,
  Notification,
  Review,
  Student,
  UserIdentity,
};
