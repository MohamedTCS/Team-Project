import AdvisingPlan from "./AdvisingPlan.js";
import Alert from "./Alert.js";
import Attendance from "./Attendance.js";
import Course from "./Course.js";
import Enrollment from "./Enrollment.js";
import Grade from "./Grade.js";
import Review from "./Review.js";
import User from "./User.js";

const MODELS = [
  User,
  Course,
  Enrollment,
  Grade,
  Attendance,
  Alert,
  AdvisingPlan,
  Review,
];

export async function ensureDatabaseIndexes() {
  await Promise.all(MODELS.map((Model) => Model.init()));
}

export { AdvisingPlan, Alert, Attendance, Course, Enrollment, Grade, Review, User };
