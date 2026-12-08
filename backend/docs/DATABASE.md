# Academic Progress & Early Warning System — Database Documentation

## 1. Final Schema Mapping

### Implemented Core Collections (100% of Existing Backend APIs)
All active backend routes (`/api/auth`, `/api/courses`, `/api/enrollments`, `/api/grades`, `/api/attendance`, `/api/progress`, `/api/alerts`) use the Mongoose models registered in [`backend/src/models/index.js`](../src/models/index.js):

| Collection | Mongoose Model | Purpose | Backend Coverage |
|---|---|---|---|
| `students` | `Student` | Student accounts and profiles | `authController`, `authMiddleware`, `progressService`, `riskService` |
| `advisors` | `Advisor` | Advisor accounts and profiles | `authController`, `authMiddleware`, `adminController` |
| `instructors` | `Instructor` | Instructor accounts and profiles | `authController`, `authMiddleware`, `courseController` |
| `admins` | `Admin` | Admin accounts and profiles | `authController`, `authMiddleware`, `adminController` |
| `user_email_registry` | `UserIdentity` | Globally unique email-to-role/account lookup for authentication | `authController`, `userRepository` |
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
    INSTRUCTOR ||--o{ COURSE : "teaches (instructorId)"
    ADVISOR ||--o{ COURSE : "creates (createdBy)"
    INSTRUCTOR ||--o{ COURSE : "creates (createdBy)"
    STUDENT ||--o{ ENROLLMENT : "enrolls in (student)"
    STUDENT ||--o{ ENROLLMENT : "enrolls via (enrolledBy)"
    ADVISOR ||--o{ ENROLLMENT : "enrolls via (enrolledBy)"
    COURSE ||--o{ ENROLLMENT : "has"
    ENROLLMENT ||--o| GRADE : "evaluated by (1:1)"
    STUDENT ||--o{ GRADE : "student"
    INSTRUCTOR ||--o{ GRADE : "gradedBy"
    COURSE ||--o{ GRADE : "course"
    ENROLLMENT ||--o{ ATTENDANCE : "tracks (1:N)"
    STUDENT ||--o{ ATTENDANCE : "student"
    INSTRUCTOR ||--o{ ATTENDANCE : "recordedBy"
    COURSE ||--o{ ATTENDANCE : "course"
    STUDENT ||--o{ ALERT : "subject of (student)"
    ADVISOR ||--o{ ALERT : "assignedAdvisor / reviewedBy / recordedBy"

    STUDENT {
        ObjectId _id PK
        string fullName
        string email UK
        string password
        string studentId UK
        string department
        string academicLevel
        string profileImage
        boolean isActive
    }

    ADVISOR {
        ObjectId _id PK
        string fullName
        string email UK
        string password
        string department
        boolean isActive
    }

    INSTRUCTOR {
        ObjectId _id PK
        string fullName
        string email UK
        string password
        string department
        boolean isActive
    }

    ADMIN {
        ObjectId _id PK
        string fullName
        string email UK
        string password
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
        string createdByModel
    }

    ENROLLMENT {
        ObjectId _id PK
        ObjectId student FK
        ObjectId course FK
        string semester
        string status
        number progress
        ObjectId enrolledBy FK
        string enrolledByModel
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

### 3.1 Role-specific account collections
`students`, `advisors`, `instructors`, and `admins` use role-specific Mongoose models with the same account fields and password behavior. Account email lookup is resolved through the globally unique `user_email_registry` collection.
- `fullName` (`String`, required, 2–100 chars, trimmed)
- `email` (`String`, required, unique within its role collection, lowercase, trimmed, email regex validated)
- `password` (`String`, required, min 6 chars, `select: false`, hashed via `bcryptjs` in `pre("save")`)
- `role` (`String`, required; each model only accepts its corresponding role)
- `studentId` (`String`, trimmed, validated so only `"Student"` accounts may set it)
- `department` (`String`, trimmed, optional)
- `academicLevel` (`String`, trimmed, Student-only)
- `profileImage` (`String`, trimmed, optional)
- `isActive` (`Boolean`, required, default `true`)
- `createdAt`, `updatedAt` (`Date`, Mongoose `timestamps: true`)
- `user_email_registry.email` is globally unique and maps to the role plus account `_id`; authentication uses this mapping to find the role-specific account.

### 3.2 `courses` (`Course`)
- `name` (`String`, required, 2–150 chars)
- `code` (`String`, required, unique, uppercase, 2–20 chars)
- `instructor` (`String`, required, 2–100 chars — display name & legacy fallback)
- `instructorId` (`ObjectId` → `Instructor`, optional; validated as active Instructor on API create/update)
- `creditHours` (`Number`, required, 1–12)
- `semester`, `department`, `category`, `description` (`String`, optional, trimmed)
- `objectives`, `topics` (`[String]`, default `[]`)
- `schedule` (`[{ day: String, time: String }]`, `_id: false`, default `[]`)
- `createdBy` (`ObjectId` → `Instructor` or `Advisor`, selected by `createdByModel`)
- `createdAt`, `updatedAt` (`Date`)

### 3.3 `enrollments` (`Enrollment`)
- `student` (`ObjectId` → `Student`, required)
- `course` (`ObjectId` → `Course`, required)
- `semester` (`String`, required, trimmed)
- `status` (`String`, required, enum: `"enrolled"`, `"completed"`, `"dropped"`, default `"enrolled"`)
- `progress` (`Number`, required, 0–100, default `0`)
- `enrolledBy` (`ObjectId` → `Student` or `Advisor`, selected by `enrolledByModel`)
- `enrolledAt` (`Date`, required, default `Date.now`)
- `createdAt`, `updatedAt` (`Date`)

### 3.4 `grades` (`Grade`)
- `enrollment` (`ObjectId` → `Enrollment`, required, unique 1:1)
- `student` (`ObjectId` → `Student`, required)
- `course` (`ObjectId` → `Course`, required)
- `semester` (`String`, required, trimmed)
- `assignments`, `midterm`, `final` (`Number`, required, 0–100, default `0`; sum `<= 100`)
- `total` (`Number`, required, 0–100 — computed server-side in `pre("validate")`)
- `grade` (`String`, required, enum: `"A"`, `"A-"`, `"B+"`, `"B"`, `"B-"`, `"C+"`, `"C"`, `"C-"`, `"D"`, `"F"` — computed server-side)
- `gradedBy` (`ObjectId` → `Instructor`)
- `createdAt`, `updatedAt` (`Date`)

### 3.5 `attendances` (`Attendance`)
- `enrollment` (`ObjectId` → `Enrollment`, required)
- `student` (`ObjectId` → `Student`, required)
- `course` (`ObjectId` → `Course`, required)
- `semester` (`String`, required, trimmed)
- `date` (`Date`, required — normalized to UTC midnight in `pre("validate")`; future dates rejected)
- `status` (`String`, required, enum: `"Present"`, `"Absent"`, `"Late"`, `"Excused"`)
- `notes` (`String`, trimmed, optional)
- `recordedBy` (`ObjectId` → `Instructor`)
- `createdAt`, `updatedAt` (`Date`)

### 3.6 `alerts` (`Alert`)
- `student` (`ObjectId` → `Student`, required)
- `semester` (`String`, required, trimmed; `"All"` for cross-term evaluation)
- `riskType` (`String`, required, enum: `"LOW_PERFORMANCE"`, `"LOW_ATTENDANCE"`, `"MULTIPLE_RISKS"`)
- `severity` (`String`, required, enum: `"warning"`, `"danger"`)
- `title`, `message` (`String`, required)
- `reasons` (`[String]`, required, default `[]`)
- `metrics` (`{ gpa, averageScore, attendanceRate, failingCourses }`)
- `status` (`String`, required, enum: `"open"`, `"in_review"`, `"resolved"`, `"dismissed"`, default `"open"`)
- `suppressedUntilCleared` (`Boolean`, required, default `false`)
- `assignedAdvisor` (`ObjectId` → `Advisor`, optional)
- `advisorNotes` (`String`, optional)
- `actions` (`[{ action, note, recordedBy -> Advisor, recordedAt }]`, `_id: false`)
- `reviewedBy` (`ObjectId` → `Advisor`, optional)
- `reviewedAt`, `resolvedAt` (`Date`, optional)
- `createdAt`, `updatedAt` (`Date`)

---

## 4. Indexes & Constraints

| Collection | Index Definition | Type / Options | Purpose |
|---|---|---|---|
| `students`, `advisors`, `instructors`, `admins` | `{ email: 1 }` | Unique in each role collection | Prevent duplicate accounts within a role collection |
| `students` | `{ studentId: 1 }` | Unique, partial (`studentId: { $type: "string" }`) | Unique student IDs |
| `user_email_registry` | `{ email: 1 }` | Unique | Enforce global email uniqueness and locate accounts for login |
| `user_email_registry` | `{ role: 1, userId: 1 }` | Non-unique | Locate and reconcile registry entries by account |
| Role collections | `{ isActive: 1, fullName: 1 }` | Non-unique | Active role directories and progress overview |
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

### User collection migration
The source `users` collection is retained as a backup. The migration copies raw documents (including `_id`, timestamps, password hashes, and extra fields) into `students`, `advisors`, `instructors`, or `admins`, and creates the global email registry. It also tags legacy polymorphic course/enrollment actor references without changing their IDs.

The script is read-only by default (including no automatic collection/index creation). Its default mode refuses to operate on any database except `test`:
```bash
npm run migrate:users
```
Review the read-only plan and resolve any reported conflicts. Applying writes requires explicit approval and the explicit flag:
```bash
npm run migrate:users -- --apply --confirm-maintenance
```
Before applying, stop the backend and every other process that can write to the affected collections, including seed jobs and administrative scripts. `--confirm-maintenance` is an explicit operator confirmation; it does not stop or detect those processes itself.

#### Isolated restored-clone test

The migration has a separate, opt-in clone mode for `test_restore_20261207_2344`. It requires `MONGO_CLONE_TEST_URI`; it never falls back to `MONGO_URI`. Set that variable through a protected local environment or secret-injection mechanism, without printing the URI. Its database path must be omitted or name only `test_restore_20261207_2344`. Use the correct `authSource` for the MongoDB account (often `admin` for Atlas); neither an explicit nor effective `authSource` may be `test`. The script selects the clone database explicitly and checks the connected database and every migration model connection before accessing migration collections. A URI that selects the original `test` database is rejected before connecting; a post-connect guard also refuses that database.

Run the clone-only read-only plan with:
```bash
npm run migrate:users -- --clone-test
```

Only after reviewing the plan and obtaining separate approval to apply, the clone-only apply command is:
```bash
npm run migrate:users -- --clone-test --apply --confirm-maintenance
```

Clone mode preserves the migration lock, API gate, receipts, recovery checks, and reconciliation. It requires the same maintenance window as the default apply mode. The restored clone's original `users` collection remains in place and is read-only to this migration; no drop or source-collection write is performed. The default commands remain restricted to `test` and do not use `MONGO_CLONE_TEST_URI`.

The script copies raw MongoDB documents, compares source and target role documents using canonical BSON Extended JSON, and does not hydrate/save account models or invoke password hashing hooks. It checks user references in `courses`, `enrollments`, `grades`, `attendances`, `alerts` (including action actors), `reviews`, and advising plans. Orphaned, ambiguous, wrong-role, or untagged polymorphic actor references stop reconciliation.

The migration state and exclusive run lock are stored in `user_role_migration_state` in the selected database (`test` by default, or the restored clone in clone-only mode). The lock is a unique document containing an owner token, host, and process ID; another apply process cannot acquire it while present. A stale lock is automatically reclaimed only on the same host after the recorded process is confirmed absent. For a lock owned by another host, recover it by verifying that host’s migration process is stopped and restarting the apply command on that host. Do not manually remove a lock while its owner may still be active.

The shared MongoDB connection helper rejects new backend and seed connections while the migration lock exists, and the API returns `503` during the lock (health checks remain available). This does not stop already-connected seed/admin processes or cancel in-flight API requests, so the maintenance confirmation still requires stopping those processes and allowing in-flight requests to finish before acquiring the lock.

- An `in_progress` record can resume only when the legacy `users` fingerprint matches and the account cursor/receipt state is consistent. In fallback mode, the script first records the account it is about to copy. If that account is then missing, the script cannot distinguish interruption from intentional deletion and stops rather than recreating it. Older in-progress state without the current safety version also stops for manual reconciliation.
- A `complete` record is reconciled without repair or reinsertion. Missing or field-mismatched accounts, invalid registry state, or invalid user references make reconciliation fail.
- When MongoDB transactions are supported, each account/identity/checkpoint unit and each actor-tag/checkpoint unit is transactional. Final reconciliation and the completion-state update also run in one transaction.
- Without transaction support, writes and completion marking are **not atomic**. The exclusive migration lock prevents simultaneous apply processes, while the required maintenance window prevents concurrent application/data-writer changes. The script reports this as checkpointed maintenance-mode execution, not transaction atomicity.
- If target role accounts or registry entries exist without a migration-state record, the script refuses to infer whether they are partial migration data or independent data. Do not delete the state record to restart the migration.

### Migration Crash Recovery Checklist

Use this checklist whenever an apply run stops, exits with an error, or its outcome is uncertain. Do not start a second apply run until the previous process and all other writers are confirmed stopped. Never manually edit or delete the migration state, account receipts, role accounts, registry entries, or legacy `users` documents to make a retry proceed.

#### 1. Re-establish the maintenance window

- Pause automatic backend restarts and stop every backend instance, worker, scheduled job, seed process, administrative script, importer, and other client that can write to the affected collections. Check every host/container/replica, not just the machine where the migration command ran.
- Allow in-flight API requests to finish before starting the migration. The API's `503` lock response does not cancel requests that already passed the middleware, and the connection helper cannot stop already-connected writers.
- Keep writers stopped while inspecting state and during any resumed apply. `--confirm-maintenance` is only an operator confirmation; it does not detect or stop writers.

#### 2. Inspect the migration lock without changing it

Use an approved MongoDB client connected specifically to the database used by that migration run: `test` for default mode or `test_restore_20261207_2344` for clone-only mode. In clone-only mode, do not inspect or operate on the original `test` database. Perform this read-only lookup in the selected database:

```javascript
db.user_role_migration_state.findOne(
  { _id: "split-users-v1-lock" },
  { ownerId: 1, hostname: 1, pid: 1, acquiredAt: 1 }
)
```

- If no lock is returned, verify the migration process has actually exited before continuing. A missing lock alone does not prove that no writer is active.
- If a lock is returned, compare its `hostname` and `pid` with the migration process. Confirm the process command line as well as the PID; PIDs can be reused.
- If the recorded process is active, do not start another migration. Let it finish or stop it deliberately, then inspect the state again.
- A dead process on the same host can be recovered by rerunning the apply command; the migration reclaims a stale same-host lock only after confirming the recorded PID is absent. A lock owned by another host is not automatically reclaimed here. Verify and recover it on that host. If that host or process status cannot be verified, stop and escalate rather than deleting the lock manually.

#### 3. Check migration state and account receipts

Inspect the migration-state document (`_id: "split-users-v1"`) read-only. Check `status`, `phase`, `safetyVersion`, `sourceFingerprint`, `lastUserId`, `currentUserId`, `lastCourseId`, and `lastEnrollmentId`.

- **No state document:** If role accounts or registry entries already exist, do not start over or delete those records. The migration deliberately treats that situation as ambiguous; stop for manual reconciliation.
- **`in_progress`:** Resume only if the legacy `users` source fingerprint still matches and the saved phase/cursors/receipts are consistent. `lastUserId` and the actor cursors record completed work; `currentUserId` is the fallback-mode receipt for the account currently being copied.
- If `currentUserId` is set and that account exists in the expected role collection with every field matching its legacy source, the migration can reconcile its registry entry and checkpoint when resumed.
- If `currentUserId` is set but its role account is missing, **stop**. It is not possible to distinguish a crash before insertion from an intentional deletion after insertion, so the script refuses to recreate it.
- If a checkpointed account is missing, an uncheckpointed account exists without the matching receipt, a registry entry conflicts, or the source fingerprint differs, **stop**. Do not clear a cursor/receipt or alter the fingerprint.
- An in-progress state from an older safety version must be manually reconciled; do not force it through the current migration.
- **`complete`:** A completed migration is verified without repairing or reinserting accounts. If reconciliation reports a mismatch or missing reference, stop and investigate; do not reset the state to `in_progress`.

#### 4. Recovery by stage

| Where execution stopped | Safe response |
| --- | --- |
| Before lock acquisition | Confirm the process is gone and inspect for a lock and migration state anyway; an interrupted connection can leave the outcome uncertain. If there are no target accounts/registry entries and no state, a fresh reviewed run may proceed. |
| After lock acquisition, before account copying | Confirm the lock owner is no longer active. Inspect the state and source fingerprint. Resume an eligible `in_progress` state; do not remove a lock just because the command appears idle. |
| During role-account, registry, or account-checkpoint work | With transactions, the account, registry activation, and checkpoint are one transaction. Without transactions, use `currentUserId` and verify the target document against the entire source document. Resume only if the receipt and target are consistent; if the receipt's account is missing or any data conflicts, stop. |
| During course/enrollment actor tagging | With transactions, each tag and its cursor checkpoint commit together. Without transactions, rerun only after the maintenance window is re-established and a read-only plan reports no ambiguity. Already-tagged references are reconciled; do not manually change actor IDs or model discriminators. |
| During final reconciliation or completion marking | With transactions, reconciliation and the `complete` state update commit together. Without transactions, completion is not atomic: inspect the state, run the read-only migration plan, and resume only if the state remains `in_progress` and all checks pass. Never infer success from a process exit or partial log alone. |
| After the state says `complete` | Run the matching read-only command (`npm run migrate:users` in default mode or `npm run migrate:users -- --clone-test` in clone-only mode) and require successful reconciliation. A mismatch is an investigation stop, not a reason to rerun apply to repair data. |

#### 5. Decide whether to resume

Resume only when all writers are stopped, the previous migration process is no longer active, the lock can be safely acquired/recovered, the source fingerprint is unchanged, and the migration's read-only plan reports no conflicts. After reviewing the plan, use the matching apply command:

```bash
# Default mode, database test:
npm run migrate:users -- --apply --confirm-maintenance

# Clone-only mode, database test_restore_20261207_2344:
npm run migrate:users -- --clone-test --apply --confirm-maintenance
```

Stop and request manual reconciliation if the lock owner cannot be verified, the state is missing or invalid while target data exists, the safety version is outdated, a receipt/checkpoint conflicts with the documents, an account is missing, the source fingerprint changed, or reference/registry/fidelity checks fail. Do not delete the lock or state, reset receipts, or rerun seed scripts as a recovery shortcut.

The script never deletes or edits the source `users` documents. This command has **not** been run as part of this implementation.

After migration and verification, the repeatable seed script can be run from `backend/`:
```bash
npm run seed
```

### Seeded Demo Records ([`seedDatabase.js`](../src/seed/seedDatabase.js))
- **Demo password** for all seeded accounts: `Demo@1234` (override via `SEED_DEMO_PASSWORD`, hashed with `bcryptjs` by role-specific model save hooks).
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
// 1. Fetch active student roster sorted alphabetically
const activeStudents = await Student.find({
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
