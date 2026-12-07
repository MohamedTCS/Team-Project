# Academic Progress & Early Warning System — Database Documentation

## 1. Final Schema Mapping

### Implemented Core Collections (100% of Existing Backend APIs)
All active backend routes (`/api/auth`, `/api/courses`, `/api/enrollments`, `/api/grades`, `/api/attendance`, `/api/progress`, `/api/alerts`) are backed by six Mongoose models registered in [`backend/src/models/index.js`](../src/models/index.js):

| Collection | Mongoose Model | Purpose | Backend Coverage |
|---|---|---|---|
| `users` | `User` | Students, Instructors, Advisors; auth & profile identity | `authController`, `authMiddleware`, `progressService`, `riskService` |
| `courses` | `Course` | Course catalog, credit hours, schedule, instructor linkage | `courseController`, `courseAccess` |
| `enrollments` | `Enrollment` | Student-Course-Semester registration, status, progress % | `enrollmentController`, `progressService` |
| `grades` | `Grade` | 1:1 enrollment component scores, auto-computed total & letter grade | `gradeController`, `progressService` |
| `attendances` | `Attendance` | Per-session attendance normalized to UTC midnight | `attendanceController`, `progressService` |
| `alerts` | `Alert` | Early warning risk alerts, metrics snapshot, advisor workflow log | `alertController`, `riskService` |

### Unbacked / Deferred Future Features (Not Added Without Confirmed Backend Routes)
The frontend contains mock UI placeholders for features that do not currently have backend controllers, services, or routes. Per project scope, optional collections were **not** created prematurely:
- **Degree Completion Rules** (`progressService` currently returns `degreeProgress: null`; `AcademicProgress.jsx` mocks degree credit/course targets).
- **Advising Plans & Requests** (`AdvisingPlan.jsx`, `AdvisorDashboard.jsx` pending requests).
- **Course Reviews & Ratings** (`ReviewsRating.jsx`, `InstructorDashboard.jsx` ratings).

---

## 2. Entity-Relationship Diagram

```mermaid
erDiagram
    USER ||--o{ COURSE : "teaches (instructorId)"
    USER ||--o{ COURSE : "creates (createdBy)"
    USER ||--o{ ENROLLMENT : "enrolls in (student)"
    USER ||--o{ ENROLLMENT : "enrolls via (enrolledBy)"
    COURSE ||--o{ ENROLLMENT : "has"
    ENROLLMENT ||--o| GRADE : "evaluated by (1:1)"
    USER ||--o{ GRADE : "student / gradedBy"
    COURSE ||--o{ GRADE : "course"
    ENROLLMENT ||--o{ ATTENDANCE : "tracks (1:N)"
    USER ||--o{ ATTENDANCE : "student / recordedBy"
    COURSE ||--o{ ATTENDANCE : "course"
    USER ||--o{ ALERT : "subject of (student)"
    USER ||--o{ ALERT : "assignedAdvisor / reviewedBy"

    USER {
        ObjectId _id PK
        string fullName
        string email UK
        string password
        string role
        string studentId UK
        string department
        string academicLevel
        string profileImage
        boolean isActive
    }

    COURSE {
        ObjectId _id PK
        string name
        string code UK
        string instructor
        ObjectId instructorId FK
        number creditHours
        string semester
        string department
        string category
        string description
        string[] objectives
        string[] topics
        object[] schedule
        ObjectId createdBy FK
    }

    ENROLLMENT {
        ObjectId _id PK
        ObjectId student FK
        ObjectId course FK
        string semester
        string status
        number progress
        ObjectId enrolledBy FK
        date enrolledAt
    }

    GRADE {
        ObjectId _id PK
        ObjectId enrollment UK,FK
        ObjectId student FK
        ObjectId course FK
        string semester
        number assignments
        number midterm
        number final
        number total
        string grade
        ObjectId gradedBy FK
    }

    ATTENDANCE {
        ObjectId _id PK
        ObjectId enrollment FK
        ObjectId student FK
        ObjectId course FK
        string semester
        date date
        string status
        string notes
        ObjectId recordedBy FK
    }

    ALERT {
        ObjectId _id PK
        ObjectId student FK
        string semester
        string riskType
        string severity
        string title
        string message
        string[] reasons
        object metrics
        string status
        boolean suppressedUntilCleared
        ObjectId assignedAdvisor FK
        string advisorNotes
        object[] actions
        ObjectId reviewedBy FK
        date reviewedAt
        date resolvedAt
    }
```

---

## 3. Collection & Field Descriptions

### 3.1 `users` (`User`)
- `fullName` (`String`, required, 2–100 chars, trimmed)
- `email` (`String`, required, unique, lowercase, trimmed, email regex validated)
- `password` (`String`, required, min 6 chars, `select: false`, hashed via `bcryptjs` in `pre("save")`)
- `role` (`String`, required, enum: `"Student"`, `"Instructor"`, `"Advisor"`)
- `studentId` (`String`, trimmed, validated so only `"Student"` accounts may set it)
- `department` (`String`, trimmed, optional)
- `academicLevel` (`String`, trimmed, Student-only)
- `profileImage` (`String`, trimmed, optional)
- `isActive` (`Boolean`, required, default `true`)
- `createdAt`, `updatedAt` (`Date`, Mongoose `timestamps: true`)

### 3.2 `courses` (`Course`)
- `name` (`String`, required, 2–150 chars)
- `code` (`String`, required, unique, uppercase, 2–20 chars)
- `instructor` (`String`, required, 2–100 chars — display name & legacy fallback)
- `instructorId` (`ObjectId` → `User`, optional; validated as active `Instructor` on API create/update)
- `creditHours` (`Number`, required, 1–12)
- `semester`, `department`, `category`, `description` (`String`, optional, trimmed)
- `objectives`, `topics` (`[String]`, default `[]`)
- `schedule` (`[{ day: String, time: String }]`, `_id: false`, default `[]`)
- `createdBy` (`ObjectId` → `User`)
- `createdAt`, `updatedAt` (`Date`)

### 3.3 `enrollments` (`Enrollment`)
- `student` (`ObjectId` → `User`, required)
- `course` (`ObjectId` → `Course`, required)
- `semester` (`String`, required, trimmed)
- `status` (`String`, required, enum: `"enrolled"`, `"completed"`, `"dropped"`, default `"enrolled"`)
- `progress` (`Number`, required, 0–100, default `0`)
- `enrolledBy` (`ObjectId` → `User`)
- `enrolledAt` (`Date`, required, default `Date.now`)
- `createdAt`, `updatedAt` (`Date`)

### 3.4 `grades` (`Grade`)
- `enrollment` (`ObjectId` → `Enrollment`, required, unique 1:1)
- `student` (`ObjectId` → `User`, required)
- `course` (`ObjectId` → `Course`, required)
- `semester` (`String`, required, trimmed)
- `assignments`, `midterm`, `final` (`Number`, required, 0–100, default `0`; sum `<= 100`)
- `total` (`Number`, required, 0–100 — computed server-side in `pre("validate")`)
- `grade` (`String`, required, enum: `"A"`, `"A-"`, `"B+"`, `"B"`, `"B-"`, `"C+"`, `"C"`, `"C-"`, `"D"`, `"F"` — computed server-side)
- `gradedBy` (`ObjectId` → `User`)
- `createdAt`, `updatedAt` (`Date`)

### 3.5 `attendances` (`Attendance`)
- `enrollment` (`ObjectId` → `Enrollment`, required)
- `student` (`ObjectId` → `User`, required)
- `course` (`ObjectId` → `Course`, required)
- `semester` (`String`, required, trimmed)
- `date` (`Date`, required — normalized to UTC midnight in `pre("validate")`; future dates rejected)
- `status` (`String`, required, enum: `"Present"`, `"Absent"`, `"Late"`, `"Excused"`)
- `notes` (`String`, trimmed, optional)
- `recordedBy` (`ObjectId` → `User`)
- `createdAt`, `updatedAt` (`Date`)

### 3.6 `alerts` (`Alert`)
- `student` (`ObjectId` → `User`, required)
- `semester` (`String`, required, trimmed; `"All"` for cross-term evaluation)
- `riskType` (`String`, required, enum: `"LOW_PERFORMANCE"`, `"LOW_ATTENDANCE"`, `"MULTIPLE_RISKS"`)
- `severity` (`String`, required, enum: `"warning"`, `"danger"`)
- `title`, `message` (`String`, required)
- `reasons` (`[String]`, required, default `[]`)
- `metrics` (`{ gpa, averageScore, attendanceRate, failingCourses }`)
- `status` (`String`, required, enum: `"open"`, `"in_review"`, `"resolved"`, `"dismissed"`, default `"open"`)
- `suppressedUntilCleared` (`Boolean`, required, default `false`)
- `assignedAdvisor` (`ObjectId` → `User`, optional)
- `advisorNotes` (`String`, optional)
- `actions` (`[{ action, note, recordedBy -> User, recordedAt }]`, `_id: false`)
- `reviewedBy` (`ObjectId` → `User`, optional)
- `reviewedAt`, `resolvedAt` (`Date`, optional)
- `createdAt`, `updatedAt` (`Date`)

---

## 4. Indexes & Constraints

| Collection | Index Definition | Type / Options | Purpose |
|---|---|---|---|
| `users` | `{ email: 1 }` | Unique | Prevent duplicate accounts & accelerate login |
| `users` | `{ studentId: 1 }` | Unique, partial (`studentId: { $type: "string" }`) | Unique student IDs without staff collisions |
| `users` | `{ role: 1, isActive: 1, fullName: 1 }` | Non-unique | Active student directory & risk/progress overview |
| `courses` | `{ code: 1 }` | Unique | Unique course codes |
| `courses` | `{ instructorId: 1 }` | Non-unique | Instructor course ownership lookups |
| `courses` | `{ createdAt: -1 }` | Non-unique | Default course list sorting |
| `enrollments` | `{ student: 1, course: 1, semester: 1 }` | Unique | One enrollment per student, course, and semester |
| `enrollments` | `{ student: 1, status: 1 }` | Non-unique | Student enrollment status queries |
| `enrollments` | `{ course: 1, semester: 1 }` | Non-unique | Course roster & delete-protection checks |
| `grades` | `{ enrollment: 1 }` | Unique | Enforce 1:1 grade per enrollment |
| `grades` | `{ student: 1, course: 1, semester: 1 }` | Unique | Prevent duplicate grades per term |
| `grades` | `{ course: 1, semester: 1 }` | Non-unique | Course gradebook queries |
| `grades` | `{ student: 1, createdAt: -1 }` | Non-unique | Student grade list sorting |
| `attendances` | `{ enrollment: 1, date: 1 }` | Unique | One attendance entry per enrollment per UTC date |
| `attendances` | `{ student: 1, course: 1, semester: 1 }` | Non-unique | Course/student attendance queries |
| `attendances` | `{ course: 1, date: 1 }` | Non-unique | Daily course session queries |
| `attendances` | `{ student: 1, date: -1, createdAt: -1 }` | Non-unique | Student attendance history sorting |
| `alerts` | `{ student: 1, semester: 1 }` | Unique, partial (`status: { $in: ["open", "in_review"] }`) | At most one active alert per student per semester |
| `alerts` | `{ student: 1, status: 1 }` | Non-unique | Risk sync & student alert filtering |
| `alerts` | `{ status: 1, severity: 1 }` | Non-unique | Advisor triage filtering |
| `alerts` | `{ assignedAdvisor: 1, status: 1 }` | Non-unique | Advisor caseload filtering |
| `alerts` | `{ student: 1, createdAt: -1 }` | Non-unique | Student alert history sorting |
| `alerts` | `{ createdAt: -1 }` | Non-unique | Default advisor alert list sorting |

---

## 5. MongoDB Connection Instructions

1. Copy [`backend/.env.example`](../.env.example) to `backend/.env` (ignored by Git):
   ```env
   PORT=5000
   NODE_ENV=development
   MONGO_URI=<your-mongodb-connection-string>
   CLIENT_URL=http://localhost:5173
   JWT_SECRET=<strong-random-secret>
   JWT_EXPIRES_IN=7d
   ```
2. Install dependencies inside `backend/`:
   ```bash
   npm ci
   ```
3. Start the backend server:
   ```bash
   npm run dev
   ```
4. Verify connectivity at `GET http://localhost:5000/api/health` (`"database": "connected"`).

---

## 6. Seed Data & Instructions

Run the repeatable seed script from `backend/`:
```bash
npm run seed
```

### Seeded Demo Records ([`seedDatabase.js`](../src/seed/seedDatabase.js))
- **Demo password** for all seeded accounts: `Demo@1234` (override via `SEED_DEMO_PASSWORD`, hashed with `bcryptjs` via `User.create`).
- **Staff:**
  - Advisor: `advisor.sarah@demo.edu` (`Dr. Sarah Mansour`)
  - Instructors: `instructor.ahmed@demo.edu` (`Dr. Ahmed Hassan`), `instructor.mona@demo.edu` (`Dr. Mona Youssef`)
- **Students & Risk Conditions (`Fall 2026`):**
  - `student.omar@demo.edu` (`2024001`) — **Good Performance** (`GPA 4.0`, `100%` attendance, no alert).
  - `student.nourhan@demo.edu` (`2024002`) — **Low Attendance** (`LOW_ATTENDANCE`, `warning`, status `in_review` assigned to `Dr. Sarah Mansour`).
  - `student.youssef@demo.edu` (`2024003`) — **Low Grades** (`LOW_PERFORMANCE`, `warning`, status `open`, triggers `LOW_GPA`, `LOW_AVERAGE_SCORE`, `FAILING_COURSE`).
  - `student.ali@demo.edu` (`2024004`) — **Multiple Risks** (`MULTIPLE_RISKS`, `danger`, status `open`, plus a `dropped` course `CS101`).
- **Repeatability:** Re-running `npm run seed` removes only previous demo records matching the demo emails/student IDs/course codes and recreates them cleanly.

---

## 7. Example Queries

```js
// 1. Fetch active student roster sorted alphabetically (uses User index)
const activeStudents = await User.find({
  role: "Student",
  isActive: true,
}).sort({ fullName: 1 });

// 2. Fetch courses taught by an instructor (uses Course.instructorId index)
const myCourses = await Course.find({ instructorId: instructor._id });

// 3. Fetch student enrollments for a semester (case-insensitive)
const enrollments = await Enrollment.find({
  student: student._id,
  semester: /^Fall 2026$/i,
}).populate("course", "name code creditHours");

// 4. Fetch grades & attendance linked to enrollments (uses Grade.enrollment & Attendance.enrollment)
const enrollmentIds = enrollments.map((e) => e._id);
const [grades, attendance] = await Promise.all([
  Grade.find({ enrollment: { $in: enrollmentIds } }),
  Attendance.find({ enrollment: { $in: enrollmentIds } }),
]);

// 5. Fetch active high-severity alerts for advisor triage
const dangerAlerts = await Alert.find({
  status: { $in: ["open", "in_review"] },
  severity: "danger",
})
  .populate("student", "fullName studentId email")
  .sort({ createdAt: -1 });
```
