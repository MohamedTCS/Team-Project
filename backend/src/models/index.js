import Alert from "./Alert.js";
import Attendance from "./Attendance.js";
import Course from "./Course.js";
import Enrollment from "./Enrollment.js";
import Grade from "./Grade.js";
import User from "./User.js";

const MODELS = [User, Course, Enrollment, Grade, Attendance, Alert];

export async function ensureDatabaseIndexes() {
  await Promise.all(MODELS.map((Model) => Model.init()));
}

export { Alert, Attendance, Course, Enrollment, Grade, User };
