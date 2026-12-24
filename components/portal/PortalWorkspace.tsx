import Link from "next/link";
import {
  addCurriculumNode,
  clearAllStudents,
  createCurriculum,
  createHomework,
  createSession,
  createStudent,
  deleteStudent,
  markNotificationRead,
  saveLessonReview,
  submitHomework,
  updateAttendance,
  updateProgress,
  updateSessionLink,
  updateStudent,
} from "@/app/portal/actions";
import { ActionForm } from "@/components/portal/ActionForm";
import { ReportComposer, ReportWhatsAppButton } from "@/components/portal/ReportComposer";
import { ResourcePreview } from "@/components/portal/ResourcePreview";
import { formatReportCycleLabel, getMeetingProviderLabel } from "@/lib/meeting-links";
import type { PortalRole } from "@/lib/portal";
import type {
  Curriculum,
  HomeworkItem,
  PortalLessonReview,
  PortalMemberProfile,
  PortalNotification,
  PortalRelationships,
  PortalReport,
  PortalSession,
  PortalStudent,
  ProgressItem,
} from "@/lib/portal-data";

const field =
  "mt-2 w-full rounded-xl border border-ev-line bg-white px-4 py-3 text-[12px] outline-none focus:border-ev-green focus:ring-2 focus:ring-ev-yellow/30";
const label = "block text-[10px] font-extrabold uppercase tracking-[0.08em] text-ev-muted";
const panel = "rounded-[22px] border border-ev-line bg-white p-5 md:p-6";

function Heading({
  eyebrow,
  title,
  body,
  action,
}: {
  eyebrow: string;
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
      <div>
        <p className="font-mono text-label-sm uppercase text-ev-green-mid">{eyebrow}</p>
        <h1 className="mt-2 max-w-3xl font-display text-[40px] leading-tight">{title}</h1>
        <p className="mt-2 max-w-3xl text-body-sm text-ev-muted">{body}</p>
      </div>
      {action}
    </div>
  );
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-dashed border-ev-line bg-ev-board p-8 text-center text-[12px] text-ev-muted">
      {children}
    </div>
  );
}

function StudentSelect({ students }: { students: PortalStudent[] }) {
  return (
    <select name="student_id" required className={field} defaultValue="">
      <option value="" disabled>
        Select a learner
      </option>
      {students.map((student) => (
        <option key={student.id} value={student.id}>
          {student.full_name}
        </option>
      ))}
    </select>
  );
}

function StudentCard({
  role,
  student,
  tutors,
  assignedTutor,
  linkedParent,
}: {
  role: PortalRole;
  student: PortalStudent;
  tutors: PortalMemberProfile[];
  assignedTutor?: PortalMemberProfile;
  linkedParent?: PortalMemberProfile;
}) {
  const subjectText = student.subjects.join(", ");
  const tutorDisplay = assignedTutor
    ? assignedTutor.full_name || assignedTutor.email || "Partner tutor"
    : "Lead tutor";

  return (
    <article className="rounded-2xl border border-ev-line p-4">
      <div className="flex justify-between gap-4">
        <div>
          <h3 className="text-[13px] font-extrabold text-ev-ink">{student.full_name}</h3>
          <p className="mt-1 text-[10px] text-ev-muted">
            {student.preferred_name ? `Preferred: ${student.preferred_name} · ` : ""}
            {student.year_group || "Year not set"} · {student.age ? `Age ${student.age}` : "Age not set"}
          </p>
        </div>
        <span
          className={`h-fit rounded-full px-3 py-1 text-[9px] font-bold ${
            student.active ? "bg-ev-teal-lt text-ev-green" : "bg-ev-yellow-lt text-ev-green"
          }`}
        >
          {student.active ? "Active" : "Paused"}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap gap-2">
        {student.subjects.length ? (
          student.subjects.map((subject) => (
            <span key={subject} className="rounded-full bg-ev-board px-3 py-1 text-[9px] font-bold">
              {subject}
            </span>
          ))
        ) : (
          <span className="rounded-full bg-ev-board px-3 py-1 text-[9px] font-bold text-ev-muted">
            No subjects set
          </span>
        )}
        {role === "tutor_admin" ? (
          <span className="rounded-full bg-ev-yellow-lt px-3 py-1 text-[9px] font-bold text-ev-green">
            Tutor: {tutorDisplay}
          </span>
        ) : null}
        {linkedParent ? (
          <span className="rounded-full bg-ev-blue-lt px-3 py-1 text-[9px] font-bold text-ev-green">
            Parent: {linkedParent.full_name || linkedParent.email}
          </span>
        ) : null}
      </div>

      <div className="mt-4 grid gap-3 text-[10px] leading-5 text-ev-muted">
        <p>
          <strong className="text-ev-ink">Learning goals:</strong>
          <br />
          {student.learning_goals || "Not added yet."}
        </p>
        <p>
          <strong className="text-ev-ink">Accommodations and preferences:</strong>
          <br />
          {student.accommodations || "Not added yet."}
        </p>
      </div>

      {role === "tutor_admin" ? (
        <div className="mt-4 grid gap-2.5">
          <details className="rounded-xl bg-ev-board p-4">
            <summary className="cursor-pointer text-[11px] font-extrabold text-ev-green">
              Edit student profile
            </summary>
            <ActionForm action={updateStudent} submitLabel="Save student" className="mt-4 grid gap-4 sm:grid-cols-2">
              <input type="hidden" name="student_id" value={student.id} />
              <input type="hidden" name="sync_tutor_assignment" value="yes" />
              <label className={label}>
                Full name
                <input name="full_name" required defaultValue={student.full_name} className={field} />
              </label>
              <label className={label}>
                Preferred name
                <input name="preferred_name" defaultValue={student.preferred_name || ""} className={field} />
              </label>
              <label className={label}>
                Age
                <input name="age" type="number" min="2" max="19" defaultValue={student.age ?? ""} className={field} />
              </label>
              <label className={label}>
                Year / class
                <input name="year_group" defaultValue={student.year_group || ""} className={field} />
              </label>
              <label className={`${label} sm:col-span-2`}>
                Subjects, comma separated
                <input name="subjects" defaultValue={subjectText} className={field} />
              </label>
              <label className={label}>
                Assigned partner tutor
                <select name="assigned_tutor_id" defaultValue={assignedTutor?.id || ""} className={field}>
                  <option value="">Lead tutor only (unassigned)</option>
                  {tutors.map((tutor) => (
                    <option key={tutor.id} value={tutor.id}>
                      {tutor.full_name || tutor.email}
                    </option>
                  ))}
                </select>
              </label>
              <label className={label}>
                Status
                <select name="active" defaultValue={student.active ? "yes" : "no"} className={field}>
                  <option value="yes">Active</option>
                  <option value="no">Paused</option>
                </select>
              </label>
              <label className={`${label} sm:col-span-2`}>
                Learning goals
                <textarea name="learning_goals" defaultValue={student.learning_goals} className={`${field} min-h-24`} />
              </label>
              <label className={`${label} sm:col-span-2`}>
                Accommodations and preferences
                <textarea name="accommodations" defaultValue={student.accommodations} className={`${field} min-h-24`} />
              </label>
            </ActionForm>
          </details>

          <details className="rounded-xl border border-red-100 bg-red-50/40 p-3.5">
            <summary className="cursor-pointer text-[11px] font-bold text-red-700">
              Remove student from portal
            </summary>
            <p className="mt-2 text-[10px] leading-5 text-ev-muted">
              Removing <strong>{student.full_name}</strong> permanently deletes their profile along with any scheduled lessons, homework, boards, and reports tied to them.
            </p>
            <ActionForm action={deleteStudent} submitLabel="Delete student record" tone="danger" className="mt-3">
              <input type="hidden" name="student_id" value={student.id} />
              <input type="hidden" name="student_name" value={student.full_name} />
              <label className="flex cursor-pointer items-center gap-2.5 text-[11px] font-semibold text-ev-ink">
                <input
                  type="checkbox"
                  name="confirm_delete"
                  value="yes"
                  required
                  className="h-4 w-4 rounded border-ev-line accent-ev-green"
                />
                <span>Yes, permanently remove {student.full_name}</span>
              </label>
            </ActionForm>
          </details>
        </div>
      ) : null}
    </article>
  );
}

function Students({
  role,
  students,
  relationships,
  canPartnerOnboard,
}: {
  role: PortalRole;
  students: PortalStudent[];
  relationships: PortalRelationships;
  canPartnerOnboard: boolean;
}) {
  const showAddForm = role === "tutor_admin" || (role === "partner_tutor" && canPartnerOnboard);
  const profileMap = new Map(relationships.profiles.map((profile) => [profile.id, profile]));
  const tutorByStudent = new Map<string, PortalMemberProfile>();
  for (const assignment of relationships.tutorAssignments) {
    const tutor = profileMap.get(assignment.tutor_id);
    if (tutor && (!tutorByStudent.has(assignment.student_id) || assignment.is_primary)) {
      tutorByStudent.set(assignment.student_id, tutor);
    }
  }
  const parentByStudent = new Map<string, PortalMemberProfile>();
  for (const link of relationships.parentLinks) {
    const parent = profileMap.get(link.parent_id);
    if (parent && !parentByStudent.has(link.student_id)) {
      parentByStudent.set(link.student_id, parent);
    }
  }

  return (
    <>
      <Heading
        eyebrow="Student management"
        title="Every learner, clearly understood."
        body="Profiles hold goals, subjects, age and class details, learning preferences, and linked adults. Partner tutors and families only ever see the learners assigned to them."
      />

      <div className={`mt-7 grid gap-6 ${showAddForm ? "xl:grid-cols-[0.9fr_1.1fr]" : ""}`}>
        {showAddForm ? (
          <div className="grid content-start gap-5">
            <ActionForm action={createStudent} submitLabel="Onboard student" className={panel}>
              <h2 className="text-[15px] font-extrabold text-ev-ink">
                {role === "partner_tutor" ? "Onboard an assigned student" : "Add a student"}
              </h2>
              <p className="mt-1 text-[10px] leading-5 text-ev-muted">
                {role === "partner_tutor"
                  ? "New learners created here are automatically assigned to your teaching roster."
                  : "Create the learner profile here. You can assign a partner tutor immediately and link parent logins from People & access."}
              </p>
              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <label className={label}>
                  Full name
                  <input name="full_name" required className={field} />
                </label>
                <label className={label}>
                  Preferred name
                  <input name="preferred_name" className={field} />
                </label>
                <label className={label}>
                  Age
                  <input name="age" type="number" min="2" max="19" className={field} />
                </label>
                <label className={label}>
                  Year / class
                  <input name="year_group" placeholder="e.g. Year 5 / Primary 4" className={field} />
                </label>
                <label className={`${label} sm:col-span-2`}>
                  Subjects, comma separated
                  <input name="subjects" placeholder="Mathematics, English, Science" className={field} />
                </label>
                {role === "tutor_admin" ? (
                  <label className={`${label} sm:col-span-2`}>
                    Assign partner tutor (optional)
                    <select name="assigned_tutor_id" defaultValue="" className={field}>
                      <option value="">Taught by lead tutor</option>
                      {relationships.tutors.map((tutor) => (
                        <option key={tutor.id} value={tutor.id}>
                          {tutor.full_name || tutor.email}
                        </option>
                      ))}
                    </select>
                  </label>
                ) : null}
                <label className={`${label} sm:col-span-2`}>
                  Learning goals
                  <textarea name="learning_goals" className={`${field} min-h-24`} />
                </label>
                <label className={`${label} sm:col-span-2`}>
                  Accommodations and preferences
                  <textarea name="accommodations" className={`${field} min-h-24`} />
                </label>
              </div>
            </ActionForm>

            {role === "tutor_admin" && students.length > 0 ? (
              <details className="rounded-[22px] border border-red-200 bg-white p-5">
                <summary className="cursor-pointer text-[12px] font-extrabold text-red-700">
                  Reset roster · Remove all {students.length} current student{students.length === 1 ? "" : "s"}
                </summary>
                <p className="mt-2 text-[11px] leading-5 text-ev-muted">
                  Use this to wipe sample or old learner records before starting fresh onboarding. Every student profile and their attached sessions, homework, and reports will be deleted.
                </p>
                <ActionForm action={clearAllStudents} submitLabel="Clear all students" tone="danger" className="mt-4">
                  <label className={label}>
                    Type CLEAR to confirm
                    <input
                      name="confirm_phrase"
                      required
                      placeholder="CLEAR"
                      autoComplete="off"
                      className={field}
                    />
                  </label>
                </ActionForm>
              </details>
            ) : null}
          </div>
        ) : null}

        <section className={panel}>
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-[15px] font-extrabold text-ev-ink">
                {role === "tutor_admin" ? "Student roster" : "My assigned students"}
              </h2>
              <p className="mt-1 text-[10px] text-ev-muted">
                {role === "tutor_admin"
                  ? "Expand any student card to edit details, change tutor assignment, or remove the record."
                  : "You only see the learners assigned to your teaching account."}
              </p>
            </div>
            <span className="rounded-full bg-ev-board px-3 py-1 font-mono text-[10px] font-bold text-ev-green">
              {students.length}
            </span>
          </div>
          <div className="mt-5 grid gap-3">
            {students.length ? (
              students.map((student) => (
                <StudentCard
                  key={student.id}
                  role={role}
                  student={student}
                  tutors={relationships.tutors}
                  assignedTutor={tutorByStudent.get(student.id)}
                  linkedParent={parentByStudent.get(student.id)}
                />
              ))
            ) : (
              <Empty>No students are registered yet. Add your first learner when you are ready to onboard.</Empty>
            )}
          </div>
        </section>
      </div>
    </>
  );
}

function Sessions({
  role,
  students,
  sessions,
}: {
  role: PortalRole;
  students: PortalStudent[];
  sessions: PortalSession[];
}) {
  const staff = role === "tutor_admin" || role === "partner_tutor";
  return (
    <>
      <Heading
        eyebrow="Class scheduling"
        title="Lessons, live video links, and boards in one schedule."
        body="Connect Zoom or Google Meet directly to each class, track attendance, open the collaborative whiteboard, and save post-lesson mini reviews."
        action={
          staff ? (
            <Link
              href="/api/integrations/google/connect"
              className="rounded-xl border border-ev-line bg-white px-5 py-3 text-[11px] font-extrabold text-ev-green hover:bg-ev-board"
            >
              Connect Google Calendar
            </Link>
          ) : undefined
        }
      />
      <div className={`mt-7 grid gap-6 ${staff ? "xl:grid-cols-[0.82fr_1.18fr]" : ""}`}>
        {staff ? (
          <ActionForm action={createSession} submitLabel="Schedule lesson" className={panel}>
            <h2 className="text-[15px] font-extrabold text-ev-ink">Schedule a lesson</h2>
            <p className="mt-1 text-[10px] leading-5 text-ev-muted">
              Paste a Zoom or Google Meet link below so learners can join in one click, or leave it blank to use connected Google Calendar auto-links.
            </p>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <label className={label}>
                Student
                <StudentSelect students={students} />
              </label>
              <label className={label}>
                Subject
                <input name="subject" required placeholder="e.g. Mathematics" className={field} />
              </label>
              <label className={`${label} sm:col-span-2`}>
                Lesson title
                <input name="title" placeholder="e.g. Fractions & word problems" className={field} />
              </label>
              <label className={label}>
                Starts
                <input name="starts_at" type="datetime-local" required className={field} />
              </label>
              <label className={label}>
                Ends
                <input name="ends_at" type="datetime-local" required className={field} />
              </label>
              <label className={`${label} sm:col-span-2`}>
                Zoom or Google Meet link (optional)
                <input
                  name="meet_url"
                  type="url"
                  placeholder="https://zoom.us/j/... or https://meet.google.com/..."
                  className={field}
                />
              </label>
            </div>
          </ActionForm>
        ) : null}

        <section className={panel}>
          <h2 className="text-[15px] font-extrabold text-ev-ink">Lesson schedule</h2>
          <div className="mt-5 grid gap-4">
            {sessions.length ? (
              sessions.map((session) => (
                <article key={session.id} className="rounded-2xl border border-ev-line bg-ev-board/40 p-4">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row">
                    <div>
                      <p className="font-mono text-[9px] uppercase text-ev-green-mid">
                        {new Date(session.starts_at).toLocaleString("en-NG", {
                          dateStyle: "medium",
                          timeStyle: "short",
                        })}
                      </p>
                      <h3 className="mt-1 text-[13px] font-extrabold text-ev-ink">{session.title}</h3>
                      <p className="mt-1 text-[10px] text-ev-muted">
                        {session.student?.full_name || "Learner"} · {session.subject} · {session.attendance}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-start gap-2">
                      {session.meet_url ? (
                        <a
                          href={session.meet_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex min-h-10 items-center rounded-xl bg-ev-teal px-4 py-2 text-[10px] font-extrabold text-ev-green"
                        >
                          {getMeetingProviderLabel(session.meet_url)} ↗
                        </a>
                      ) : (
                        <span className="inline-flex min-h-10 items-center rounded-xl bg-ev-board px-4 py-2 text-[9px] font-bold text-ev-muted">
                          No class link yet
                        </span>
                      )}
                      <Link
                        href={`/portal/lesson-board/${session.id}`}
                        className="inline-flex min-h-10 items-center rounded-xl bg-ev-yellow px-4 py-2 text-[10px] font-extrabold text-ev-green"
                      >
                        Open board →
                      </Link>
                    </div>
                  </div>
                  {staff ? <SessionStaffForms session={session} /> : null}
                </article>
              ))
            ) : (
              <Empty>No lessons are scheduled yet.</Empty>
            )}
          </div>
        </section>
      </div>
    </>
  );
}

function SessionStaffForms({ session }: { session: PortalSession }) {
  return (
    <>
      <ActionForm
        action={updateAttendance}
        submitLabel="Save attendance"
        className="mt-4 flex flex-wrap items-end gap-2 rounded-xl bg-ev-board p-3"
      >
        <input type="hidden" name="session_id" value={session.id} />
        <input type="hidden" name="status" value="completed" />
        <label className={label}>
          Attendance
          <select name="attendance" defaultValue={session.attendance} className={`${field} mt-1 py-2`}>
            <option value="present">Present</option>
            <option value="late">Late</option>
            <option value="absent">Absent</option>
            <option value="excused">Excused</option>
          </select>
        </label>
      </ActionForm>

      <details className="mt-2.5 rounded-xl bg-ev-board p-3.5">
        <summary className="cursor-pointer text-[11px] font-extrabold text-ev-green">
          {session.meet_url ? "Change Zoom / Google Meet link" : "Add Zoom / Google Meet link"}
        </summary>
        <ActionForm action={updateSessionLink} submitLabel="Save class link" className="mt-3">
          <input type="hidden" name="session_id" value={session.id} />
          <label className={label}>
            Class video URL
            <input
              name="meet_url"
              type="url"
              defaultValue={session.meet_url || ""}
              placeholder="https://zoom.us/j/... or https://meet.google.com/..."
              className={field}
            />
          </label>
        </ActionForm>
      </details>

      <details className="mt-2.5 rounded-xl bg-ev-board p-4">
        <summary className="cursor-pointer text-[11px] font-extrabold text-ev-ink">
          Write post-lesson mini review
        </summary>
        <p className="mt-1 text-[10px] text-ev-muted">
          Saved notes feed straight into your two-week progress report draft.
        </p>
        <ActionForm action={saveLessonReview} submitLabel="Save lesson review" className="mt-4 grid gap-3">
          <input type="hidden" name="session_id" value={session.id} />
          <input type="hidden" name="student_id" value={session.student_id} />
          <label className={label}>
            Parent-visible summary
            <textarea name="summary" className={`${field} min-h-20`} />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={label}>
              Strengths observed
              <textarea name="strengths" className={`${field} min-h-20`} />
            </label>
            <label className={label}>
              Focus next
              <textarea name="focus_next" className={`${field} min-h-20`} />
            </label>
          </div>
          <label className={label}>
            Private staff note (never shown to parents)
            <textarea name="private_note" className={`${field} min-h-20`} />
          </label>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className={label}>
              Engagement 1–5
              <input name="engagement" type="number" min="1" max="5" className={field} />
            </label>
            <label className={label}>
              Visibility
              <select name="publish" className={field}>
                <option value="no">Staff draft (for bi-weekly report)</option>
                <option value="yes">Publish immediately to parent</option>
              </select>
            </label>
          </div>
        </ActionForm>
      </details>
    </>
  );
}

function Homework({
  role,
  students,
  sessions,
  homework,
}: {
  role: PortalRole;
  students: PortalStudent[];
  sessions: PortalSession[];
  homework: HomeworkItem[];
}) {
  const staff = role === "tutor_admin" || role === "partner_tutor";
  return (
    <>
      <Heading
        eyebrow="Classwork, worksheets & videos"
        title="Assignments and learning materials in one classroom."
        body="Share worksheets, PDFs, Google Drive sheets, or recorded video lessons. Learners watch or open materials directly inside the portal and submit their completed work."
      />
      <div className={`mt-7 grid gap-6 ${staff ? "xl:grid-cols-[0.8fr_1.2fr]" : ""}`}>
        {staff ? (
          <ActionForm action={createHomework} submitLabel="Assign and notify" className={panel}>
            <h2 className="text-[15px] font-extrabold text-ev-ink">Post classwork, worksheet, or video</h2>
            <p className="mt-1 text-[10px] leading-5 text-ev-muted">
              Paste a YouTube, Loom, Google Drive, or PDF worksheet link to embed it directly for the learner.
            </p>
            <div className="mt-5 grid gap-4">
              <label className={label}>
                Student
                <StudentSelect students={students} />
              </label>
              <label className={label}>
                Related lesson
                <select name="session_id" className={field}>
                  <option value="">None</option>
                  {sessions.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title}
                    </option>
                  ))}
                </select>
              </label>
              <label className={label}>
                Task or resource title
                <input name="title" required placeholder="e.g. Fractions worksheet & video recap" className={field} />
              </label>
              <label className={label}>
                Instructions
                <textarea name="instructions" className={`${field} min-h-24`} />
              </label>
              <label className={label}>
                Due date (optional)
                <input name="due_at" type="datetime-local" className={field} />
              </label>
              <label className={label}>
                Worksheet, PDF, or video URL (optional)
                <input
                  name="resource_url"
                  type="url"
                  placeholder="https://drive.google.com/... or https://youtu.be/..."
                  className={field}
                />
              </label>
            </div>
          </ActionForm>
        ) : null}

        <section className={panel}>
          <h2 className="text-[15px] font-extrabold text-ev-ink">Classroom stream</h2>
          <div className="mt-5 grid gap-4">
            {homework.length ? (
              homework.map((item) => (
                <article key={item.id} className="rounded-2xl border border-ev-line p-4">
                  <div className="flex justify-between gap-4">
                    <div>
                      <h3 className="text-[13px] font-extrabold text-ev-ink">{item.title}</h3>
                      <p className="mt-1 text-[10px] text-ev-muted">
                        {item.student?.full_name || "My task"} ·{" "}
                        {item.due_at ? `Due ${new Date(item.due_at).toLocaleString("en-NG")}` : "Open practice"}
                      </p>
                    </div>
                    <span className="h-fit rounded-full bg-ev-yellow-lt px-3 py-1 text-[9px] font-bold text-ev-green">
                      {item.status}
                    </span>
                  </div>
                  {item.instructions ? (
                    <p className="mt-3 text-[11px] leading-5 text-ev-muted">{item.instructions}</p>
                  ) : null}
                  {item.resource_url ? <ResourcePreview url={item.resource_url} title={item.title} /> : null}
                  {role === "child" && item.status === "assigned" ? (
                    <ActionForm
                      action={submitHomework}
                      submitLabel="Submit completed work"
                      className="mt-4 rounded-xl bg-ev-board p-4"
                    >
                      <input type="hidden" name="homework_id" value={item.id} />
                      <label className={label}>
                        Link to completed worksheet / photo (optional)
                        <input
                          name="submission_url"
                          type="url"
                          placeholder="https://drive.google.com/..."
                          className={field}
                        />
                      </label>
                      <label className={`${label} mt-3`}>
                        Written answers or note to tutor
                        <textarea name="submission_note" className={`${field} min-h-20`} />
                      </label>
                    </ActionForm>
                  ) : null}
                  {item.feedback ? (
                    <p className="mt-4 rounded-xl bg-ev-teal-lt p-3 text-[10px] text-ev-ink">
                      <strong>Tutor feedback:</strong> {item.feedback}
                    </p>
                  ) : null}
                </article>
              ))
            ) : (
              <Empty>No worksheets, videos, or homework tasks have been posted yet.</Empty>
            )}
          </div>
        </section>
      </div>
    </>
  );
}

function CurriculumView({
  role,
  students,
  curricula,
  progress,
}: {
  role: PortalRole;
  students: PortalStudent[];
  curricula: Curriculum[];
  progress: ProgressItem[];
}) {
  const staff = role === "tutor_admin" || role === "partner_tutor";
  const nodes = curricula.flatMap((curriculum) =>
    (curriculum.nodes || []).map((node) => ({ ...node, curriculumTitle: curriculum.title })),
  );
  return (
    <>
      <Heading
        eyebrow="Flexible curriculum"
        title="Choose the learning path, not a fixed template."
        body="Create any structure the learner needs—subjects, topics, individual skills, and milestones—then record status and evidence per student. Nothing is hard-coded to one school scheme."
      />
      <div className={`mt-7 grid gap-6 ${staff ? "xl:grid-cols-[0.8fr_1.2fr]" : ""}`}>
        {staff ? (
          <div className="grid gap-5">
            <ActionForm action={createCurriculum} submitLabel="Create path" className={panel}>
              <h2 className="text-[14px] font-extrabold">1. Create a path</h2>
              <label className={`${label} mt-4`}>
                Title
                <input name="title" required className={field} />
              </label>
              <label className={`${label} mt-4`}>
                Purpose
                <textarea name="description" className={`${field} min-h-20`} />
              </label>
            </ActionForm>
            <ActionForm action={addCurriculumNode} submitLabel="Add item" className={panel}>
              <h2 className="text-[14px] font-extrabold">2. Add a subject, topic, skill, or milestone</h2>
              <label className={`${label} mt-4`}>
                Path
                <select name="curriculum_id" required className={field}>
                  <option value="">Select</option>
                  {curricula.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.title}
                    </option>
                  ))}
                </select>
              </label>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <label className={label}>
                  Type
                  <select name="node_type" className={field}>
                    <option value="subject">Subject</option>
                    <option value="topic">Topic</option>
                    <option value="skill">Skill</option>
                    <option value="milestone">Milestone</option>
                  </select>
                </label>
                <label className={label}>
                  Order
                  <input name="sort_order" type="number" className={field} />
                </label>
              </div>
              <label className={`${label} mt-4`}>
                Title
                <input name="title" required className={field} />
              </label>
              <label className={`${label} mt-4`}>
                Parent item
                <select name="parent_id" className={field}>
                  <option value="">Top level</option>
                  {nodes.map((node) => (
                    <option key={node.id} value={node.id}>
                      {node.curriculumTitle} · {node.title}
                    </option>
                  ))}
                </select>
              </label>
              <label className={`${label} mt-4`}>
                Description
                <textarea name="description" className={`${field} min-h-20`} />
              </label>
            </ActionForm>
            <ActionForm action={updateProgress} submitLabel="Update progress" className={panel}>
              <h2 className="text-[14px] font-extrabold">3. Assess a learner</h2>
              <label className={`${label} mt-4`}>
                Student
                <StudentSelect students={students} />
              </label>
              <label className={`${label} mt-4`}>
                Path item
                <select name="curriculum_node_id" required className={field}>
                  <option value="">Select</option>
                  {nodes.map((node) => (
                    <option key={node.id} value={node.id}>
                      {node.curriculumTitle} · {node.title}
                    </option>
                  ))}
                </select>
              </label>
              <label className={`${label} mt-4`}>
                Status
                <select name="status" className={field}>
                  <option value="not_started">Not started</option>
                  <option value="introduced">Introduced</option>
                  <option value="needs_practice">Needs practice</option>
                  <option value="developing">Developing</option>
                  <option value="confident">Confident</option>
                  <option value="mastered">Mastered</option>
                </select>
              </label>
              <label className={`${label} mt-4`}>
                Evidence
                <textarea name="evidence" className={`${field} min-h-20`} />
              </label>
            </ActionForm>
          </div>
        ) : null}
        <section className={panel}>
          <h2 className="text-[15px] font-extrabold">Learning paths</h2>
          <div className="mt-5 grid gap-4">
            {curricula.length ? (
              curricula.map((curriculum) => (
                <article key={curriculum.id} className="rounded-2xl border border-ev-line p-4">
                  <h3 className="text-[13px] font-extrabold">{curriculum.title}</h3>
                  <p className="mt-1 text-[10px] text-ev-muted">{curriculum.description}</p>
                  <div className="mt-4 grid gap-2">
                    {(curriculum.nodes || [])
                      .sort((a, b) => a.sort_order - b.sort_order)
                      .map((node) => {
                        const records = progress.filter((item) => item.curriculum_node_id === node.id);
                        return (
                          <div key={node.id} className="flex items-center justify-between rounded-xl bg-ev-board px-3 py-2">
                            <span className="text-[10px] font-bold">
                              {node.title} <small className="uppercase text-ev-muted">{node.node_type}</small>
                            </span>
                            <span className="text-[9px] font-bold text-ev-green-mid">
                              {records.length
                                ? records.map((item) => item.status.replaceAll("_", " ")).join(", ")
                                : "Not assessed"}
                            </span>
                          </div>
                        );
                      })}
                  </div>
                </article>
              ))
            ) : (
              <Empty>No learning path has been created yet.</Empty>
            )}
          </div>
        </section>
      </div>
    </>
  );
}

function Reports({
  role,
  students,
  sessions,
  homework,
  reports,
  progress,
  lessonReviews,
  relationships,
}: {
  role: PortalRole;
  students: PortalStudent[];
  sessions: PortalSession[];
  homework: HomeworkItem[];
  reports: PortalReport[];
  progress: ProgressItem[];
  lessonReviews: PortalLessonReview[];
  relationships: PortalRelationships;
}) {
  const staff = role === "tutor_admin" || role === "partner_tutor";
  const profileMap = new Map(relationships.profiles.map((profile) => [profile.id, profile]));
  const parentByStudent = new Map<string, PortalMemberProfile>();
  for (const link of relationships.parentLinks) {
    const parent = profileMap.get(link.parent_id);
    if (parent && !parentByStudent.has(link.student_id)) {
      parentByStudent.set(link.student_id, parent);
    }
  }

  return (
    <>
      <Heading
        eyebrow="Progress and reports"
        title={role === "child" ? "See what you can do now." : "Turn teaching evidence into a clear parent update."}
        body={
          role === "child"
            ? "Your skill path shows the next reachable step. Full reports are shared with your parent account."
            : "Bi-weekly, weekly, and monthly reports bring together lesson reviews, attendance, homework, and next priorities—ready for email and WhatsApp delivery."
        }
      />
      <div className={`mt-7 grid gap-6 ${staff ? "xl:grid-cols-[0.9fr_1.1fr]" : ""}`}>
        {staff ? (
          <ReportComposer
            students={students}
            sessions={sessions}
            homework={homework}
            reviews={lessonReviews}
            progress={progress}
          />
        ) : null}

        <div className="grid content-start gap-6">
          <section className={panel}>
            <h2 className="text-[15px] font-extrabold text-ev-ink">Skill progress</h2>
            <div className="mt-5 grid gap-2">
              {progress.length ? (
                progress.map((item) => (
                  <div
                    key={`${item.student_id}-${item.curriculum_node_id}`}
                    className="flex justify-between rounded-xl bg-ev-board p-3"
                  >
                    <span className="text-[10px] font-bold">{item.node?.title || "Learning goal"}</span>
                    <span className="rounded-full bg-ev-yellow-lt px-3 py-1 text-[9px] font-bold text-ev-green">
                      {item.status.replaceAll("_", " ")}
                    </span>
                  </div>
                ))
              ) : (
                <Empty>No progress evidence has been recorded.</Empty>
              )}
            </div>
          </section>

          {role !== "child" ? (
            <section className={panel}>
              <h2 className="text-[15px] font-extrabold text-ev-ink">Progress reports</h2>
              <div className="mt-5 grid gap-3">
                {reports.length ? (
                  reports.map((report) => {
                    const parent = parentByStudent.get(report.student_id);
                    const cycleLabel = formatReportCycleLabel(report.period, report.period_start, report.period_end);
                    return (
                      <article key={report.id} className="rounded-2xl border border-ev-line p-4">
                        <div className="flex justify-between gap-3">
                          <div>
                            <p className="font-mono text-[9px] uppercase text-ev-green-mid">
                              {cycleLabel} · {report.period_start} to {report.period_end}
                            </p>
                            <h3 className="mt-1 text-[13px] font-extrabold text-ev-ink">{report.title}</h3>
                            <p className="text-[10px] text-ev-muted">{report.student?.full_name}</p>
                          </div>
                          <span className="h-fit rounded-full bg-ev-teal-lt px-3 py-1 text-[9px] font-bold text-ev-green">
                            {report.status}
                          </span>
                        </div>

                        {report.overview ? (
                          <p className="mt-4 text-[11px] leading-5 text-ev-muted">{report.overview}</p>
                        ) : null}
                        {report.achievements ? (
                          <p className="mt-3 text-[10px] leading-5">
                            <strong>Key progress:</strong> {report.achievements}
                          </p>
                        ) : null}
                        {report.focus_next ? (
                          <p className="mt-2 text-[10px] leading-5">
                            <strong>Next focus:</strong> {report.focus_next}
                          </p>
                        ) : null}
                        {report.attendance_summary ? (
                          <p className="mt-2 text-[10px] leading-5 text-ev-muted">
                            <strong className="text-ev-ink">Attendance:</strong> {report.attendance_summary}
                          </p>
                        ) : null}
                        {report.homework_summary ? (
                          <p className="mt-1 text-[10px] leading-5 text-ev-muted">
                            <strong className="text-ev-ink">Homework:</strong> {report.homework_summary}
                          </p>
                        ) : null}

                        {staff ? (
                          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-ev-line pt-3">
                            <span className="text-[9px] text-ev-muted">
                              {parent?.phone
                                ? `Parent WhatsApp: ${parent.phone}`
                                : "Tip: save parent WhatsApp in People & access for direct chat"}
                            </span>
                            <ReportWhatsAppButton
                              report={report}
                              parentPhone={parent?.phone}
                              parentName={parent?.full_name}
                            />
                          </div>
                        ) : null}
                      </article>
                    );
                  })
                ) : (
                  <Empty>No reports are available yet.</Empty>
                )}
              </div>
            </section>
          ) : null}
        </div>
      </div>
    </>
  );
}

function Notifications({ notifications }: { notifications: PortalNotification[] }) {
  return (
    <>
      <Heading
        eyebrow="Notifications"
        title="The important updates, kept simple."
        body="In-app notifications are the source of truth. When Resend is configured, lesson, homework, review, and report updates are also emailed."
      />
      <section className={`${panel} mt-7`}>
        <div className="grid gap-3">
          {notifications.length ? (
            notifications.map((item) => (
              <article
                key={item.id}
                className={`rounded-2xl border p-4 ${
                  item.read_at ? "border-ev-line" : "border-ev-yellow bg-ev-yellow-lt/40"
                }`}
              >
                <div className="flex flex-col justify-between gap-3 sm:flex-row">
                  <div>
                    <h3 className="text-[12px] font-extrabold">{item.title}</h3>
                    <p className="mt-2 text-[10px] leading-5 text-ev-muted">{item.body}</p>
                    <p className="mt-2 text-[9px] text-ev-muted">
                      {new Date(item.created_at).toLocaleString("en-NG")} · {item.emailed_at ? "Email sent" : "In-app"}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    {item.link ? (
                      <Link
                        href={item.link}
                        className="h-fit rounded-xl bg-ev-green px-4 py-2 text-[10px] font-bold text-white"
                      >
                        Open
                      </Link>
                    ) : null}
                    {!item.read_at ? (
                      <ActionForm action={markNotificationRead} submitLabel="Mark read">
                        <input type="hidden" name="notification_id" value={item.id} />
                      </ActionForm>
                    ) : null}
                  </div>
                </div>
              </article>
            ))
          ) : (
            <Empty>No notifications yet.</Empty>
          )}
        </div>
      </section>
    </>
  );
}

export function PortalWorkspace(props: {
  module: "students" | "sessions" | "homework" | "curriculum" | "reports" | "notifications";
  role: PortalRole;
  students: PortalStudent[];
  sessions: PortalSession[];
  homework: HomeworkItem[];
  curricula: Curriculum[];
  progress: ProgressItem[];
  reports: PortalReport[];
  notifications: PortalNotification[];
  lessonReviews?: PortalLessonReview[];
  relationships?: PortalRelationships;
  canPartnerOnboard?: boolean;
}) {
  const emptyRelationships: PortalRelationships = {
    profiles: [],
    tutors: [],
    tutorAssignments: [],
    parentLinks: [],
  };

  if (props.module === "students") {
    return (
      <Students
        role={props.role}
        students={props.students}
        relationships={props.relationships || emptyRelationships}
        canPartnerOnboard={Boolean(props.canPartnerOnboard)}
      />
    );
  }
  if (props.module === "sessions") {
    return <Sessions role={props.role} students={props.students} sessions={props.sessions} />;
  }
  if (props.module === "homework") {
    return (
      <Homework
        role={props.role}
        students={props.students}
        sessions={props.sessions}
        homework={props.homework}
      />
    );
  }
  if (props.module === "curriculum") {
    return (
      <CurriculumView
        role={props.role}
        students={props.students}
        curricula={props.curricula}
        progress={props.progress}
      />
    );
  }
  if (props.module === "reports") {
    return (
      <Reports
        role={props.role}
        students={props.students}
        sessions={props.sessions}
        homework={props.homework}
        reports={props.reports}
        progress={props.progress}
        lessonReviews={props.lessonReviews || []}
        relationships={props.relationships || emptyRelationships}
      />
    );
  }
  return <Notifications notifications={props.notifications} />;
}
