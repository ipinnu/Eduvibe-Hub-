"use client";

import { useActionState, useState } from "react";
import { createReport, type ActionResult } from "@/app/portal/actions";
import { buildWhatsAppReportUrl, formatReportCycleLabel } from "@/lib/meeting-links";
import type {
  HomeworkItem,
  PortalLessonReview,
  PortalReport,
  PortalSession,
  PortalStudent,
  ProgressItem,
} from "@/lib/portal-data";

const field =
  "mt-2 w-full rounded-xl border border-ev-line bg-white px-4 py-3 text-[12px] outline-none focus:border-ev-green focus:ring-2 focus:ring-ev-yellow/30";
const label = "block text-[10px] font-extrabold uppercase tracking-[0.08em] text-ev-muted";

function isoDateOffset(daysOffset: number): string {
  const date = new Date();
  date.setDate(date.getDate() + daysOffset);
  return date.toISOString().slice(0, 10);
}

function addDaysToIso(startIso: string, daysToAdd: number): string {
  const base = Date.parse(`${startIso}T00:00:00Z`);
  if (!Number.isFinite(base)) return startIso;
  return new Date(base + daysToAdd * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function cycleSpanDays(cycle: "biweekly" | "weekly" | "monthly"): number {
  if (cycle === "biweekly") return 13;
  if (cycle === "monthly") return 29;
  return 6;
}

function cleanSentence(value: string): string {
  const trimmed = value.trim().replace(/\s+/g, " ");
  if (!trimmed) return "";
  return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

function uniqueLines(items: string[]): string[] {
  const seen = new Set<string>();
  const output: string[] = [];
  for (const raw of items) {
    const cleaned = cleanSentence(raw);
    const key = cleaned.toLowerCase();
    if (cleaned && !seen.has(key)) {
      seen.add(key);
      output.push(cleaned);
    }
  }
  return output;
}

export function ReportComposer({
  students,
  sessions,
  homework,
  reviews,
  progress,
}: {
  students: PortalStudent[];
  sessions: PortalSession[];
  homework: HomeworkItem[];
  reviews: PortalLessonReview[];
  progress: ProgressItem[];
}) {
  const [state, formAction, pending] = useActionState<ActionResult, FormData>(createReport, {
    ok: false,
    message: "",
  });

  const [studentId, setStudentId] = useState("");
  const [cycle, setCycle] = useState<"biweekly" | "weekly" | "monthly">("biweekly");
  const [periodStart, setPeriodStart] = useState(() => isoDateOffset(-13));
  const [periodEnd, setPeriodEnd] = useState(() => isoDateOffset(0));
  const [title, setTitle] = useState("");
  const [overview, setOverview] = useState("");
  const [achievements, setAchievements] = useState("");
  const [focusNext, setFocusNext] = useState("");
  const [attendanceSummary, setAttendanceSummary] = useState("");
  const [homeworkSummary, setHomeworkSummary] = useState("");
  const [compileNotice, setCompileNotice] = useState("");

  function handleCycleChange(nextCycle: "biweekly" | "weekly" | "monthly") {
    setCycle(nextCycle);
    if (periodStart) {
      setPeriodEnd(addDaysToIso(periodStart, cycleSpanDays(nextCycle)));
    }
  }

  function handleStartChange(nextStart: string) {
    setPeriodStart(nextStart);
    if (nextStart) {
      setPeriodEnd(addDaysToIso(nextStart, cycleSpanDays(cycle)));
    }
  }

  function compileFromRecords() {
    const learner = students.find((item) => item.id === studentId);
    if (!learner) {
      setCompileNotice("Choose a learner first so their lesson notes and tasks can be gathered.");
      return;
    }

    const startMs = Date.parse(`${periodStart}T00:00:00`);
    const endMs = Date.parse(`${periodEnd}T23:59:59`);
    const inWindow = (iso: string | null | undefined) => {
      if (!iso || !Number.isFinite(startMs) || !Number.isFinite(endMs)) return true;
      const value = new Date(iso).getTime();
      return value >= startMs && value <= endMs;
    };

    const learnerSessions = sessions.filter((item) => item.student_id === studentId && inWindow(item.starts_at));
    const windowReviews = reviews.filter((item) => {
      if (item.student_id !== studentId) return false;
      const stamp = item.session?.starts_at || item.created_at;
      return inWindow(stamp);
    });
    const activeReviews =
      windowReviews.length > 0
        ? windowReviews
        : reviews.filter((item) => item.student_id === studentId).slice(0, 4);

    const learnerHomework = homework.filter(
      (item) => item.student_id === studentId && (item.due_at ? inWindow(item.due_at) : true),
    );
    const learnerProgress = progress.filter((item) => item.student_id === studentId);

    const cycleLabel = cycle === "biweekly" ? "Bi-weekly" : cycle === "monthly" ? "Monthly" : "Weekly";
    const displayName = learner.preferred_name || learner.full_name.split(" ")[0] || learner.full_name;
    setTitle(`${cycleLabel} progress report · ${displayName}`);

    const summaries = uniqueLines(activeReviews.map((item) => item.summary));
    const subjectsCovered = Array.from(
      new Set([
        ...learnerSessions.map((item) => item.subject).filter(Boolean),
        ...learner.subjects.filter(Boolean),
      ]),
    );

    if (summaries.length > 0) {
      setOverview(summaries.join(" "));
    } else {
      const subjectPhrase = subjectsCovered.length ? ` across ${subjectsCovered.join(", ")}` : "";
      setOverview(
        `${displayName} worked steadily through this ${cycleLabel.toLowerCase()} block${subjectPhrase}. Add a brief note here before sharing with the family.`,
      );
    }

    const strengthLines = uniqueLines([
      ...activeReviews.map((item) => item.strengths),
      ...learnerProgress
        .filter((item) => item.status === "confident" || item.status === "mastered")
        .map((item) =>
          item.node?.title
            ? `${item.node.title}: ${item.status.replaceAll("_", " ")}${item.evidence ? ` (${item.evidence})` : ""}`
            : "",
        ),
    ]);
    setAchievements(
      strengthLines.length > 0
        ? strengthLines.join(" ")
        : learner.learning_goals
          ? `Working purposefully towards: ${cleanSentence(learner.learning_goals)}`
          : "",
    );

    const nextLines = uniqueLines([
      ...activeReviews.map((item) => item.focus_next),
      ...learnerProgress
        .filter((item) => item.status === "needs_practice" || item.status === "developing")
        .map((item) => (item.node?.title ? `Continue practising ${item.node.title}` : "")),
    ]);
    setFocusNext(nextLines.join(" "));

    if (learnerSessions.length > 0) {
      const present = learnerSessions.filter((item) => item.attendance === "present").length;
      const late = learnerSessions.filter((item) => item.attendance === "late").length;
      const absent = learnerSessions.filter((item) => item.attendance === "absent").length;
      const attended = present + late;
      const detailParts: string[] = [];
      if (present) detailParts.push(`${present} on time`);
      if (late) detailParts.push(`${late} late`);
      if (absent) detailParts.push(`${absent} missed`);
      setAttendanceSummary(
        `${attended} of ${learnerSessions.length} scheduled lesson${learnerSessions.length === 1 ? "" : "s"} attended${detailParts.length ? ` (${detailParts.join(", ")})` : ""}.`,
      );
    } else {
      setAttendanceSummary("No lessons fell inside the selected dates yet.");
    }

    if (learnerHomework.length > 0) {
      const completed = learnerHomework.filter(
        (item) => item.status === "submitted" || item.status === "reviewed",
      ).length;
      const pendingTasks = learnerHomework.length - completed;
      setHomeworkSummary(
        `${completed} of ${learnerHomework.length} assigned task${learnerHomework.length === 1 ? "" : "s"} submitted${pendingTasks > 0 ? ` (${pendingTasks} still open)` : ""}.`,
      );
    } else {
      setHomeworkSummary("No homework tasks were due in this period.");
    }

    setCompileNotice(
      activeReviews.length > 0
        ? `Draft compiled from ${activeReviews.length} lesson review${activeReviews.length === 1 ? "" : "s"} and ${learnerSessions.length} scheduled class${learnerSessions.length === 1 ? "" : "es"}. Review and edit freely before saving.`
        : "Prepared a starter draft from attendance and curriculum records. Write lesson reviews after each class to enrich future two-week summaries.",
    );
  }

  return (
    <form action={formAction} className="rounded-[22px] border border-ev-line bg-white p-5 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-[15px] font-extrabold text-ev-ink">Write a progress report</h2>
          <p className="mt-1 text-[10px] leading-5 text-ev-muted">
            Save short lesson reviews after each class, then compile a two-week draft here before sending to parents.
          </p>
        </div>
        <button
          type="button"
          onClick={compileFromRecords}
          className="min-h-10 rounded-xl border border-ev-green bg-ev-yellow-lt px-4 py-2 text-[10px] font-extrabold text-ev-green transition hover:bg-ev-yellow"
        >
          Compile draft from lesson notes
        </button>
      </div>

      {compileNotice ? (
        <p className="mt-4 rounded-xl border border-ev-line bg-ev-board px-4 py-3 text-[10px] font-semibold leading-5 text-ev-ink">
          {compileNotice}
        </p>
      ) : null}

      <div className="mt-5 grid gap-4">
        <label className={label}>
          Student
          <select
            name="student_id"
            required
            value={studentId}
            onChange={(event) => setStudentId(event.target.value)}
            className={field}
          >
            <option value="" disabled>
              Select a learner
            </option>
            {students.map((student) => (
              <option key={student.id} value={student.id}>
                {student.full_name}
              </option>
            ))}
          </select>
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className={label}>
            Report cycle
            <select
              name="period"
              value={cycle}
              onChange={(event) => handleCycleChange(event.target.value as "biweekly" | "weekly" | "monthly")}
              className={field}
            >
              <option value="biweekly">Bi-weekly (every 2 weeks)</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
          </label>
          <label className={label}>
            Report title
            <input
              name="title"
              required
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="e.g. Bi-weekly progress report · January"
              className={field}
            />
          </label>
          <label className={label}>
            From
            <input
              name="period_start"
              type="date"
              required
              value={periodStart}
              onChange={(event) => handleStartChange(event.target.value)}
              className={field}
            />
          </label>
          <label className={label}>
            To
            <input
              name="period_end"
              type="date"
              required
              value={periodEnd}
              onChange={(event) => setPeriodEnd(event.target.value)}
              className={field}
            />
          </label>
        </div>

        <label className={label}>
          Overview
          <textarea
            name="overview"
            value={overview}
            onChange={(event) => setOverview(event.target.value)}
            placeholder="How the learner approached lessons over the past two weeks…"
            className={`${field} min-h-20`}
          />
        </label>

        <label className={label}>
          Key progress and strengths
          <textarea
            name="achievements"
            value={achievements}
            onChange={(event) => setAchievements(event.target.value)}
            placeholder="Specific skills mastered, breakthroughs, or steady habits…"
            className={`${field} min-h-20`}
          />
        </label>

        <label className={label}>
          Next teaching focus
          <textarea
            name="focus_next"
            value={focusNext}
            onChange={(event) => setFocusNext(event.target.value)}
            placeholder="What the next two weeks of lessons will target…"
            className={`${field} min-h-20`}
          />
        </label>

        <div className="grid gap-3 sm:grid-cols-2">
          <label className={label}>
            Attendance summary
            <textarea
              name="attendance_summary"
              value={attendanceSummary}
              onChange={(event) => setAttendanceSummary(event.target.value)}
              className={`${field} min-h-16`}
            />
          </label>
          <label className={label}>
            Homework and classwork summary
            <textarea
              name="homework_summary"
              value={homeworkSummary}
              onChange={(event) => setHomeworkSummary(event.target.value)}
              className={`${field} min-h-16`}
            />
          </label>
        </div>

        <label className={label}>
          Delivery & visibility
          <select name="publish" className={field} defaultValue="yes">
            <option value="yes">Publish to parent portal & send email update</option>
            <option value="no">Save as staff draft first</option>
          </select>
        </label>
      </div>

      <button
        disabled={pending}
        className="mt-5 min-h-11 rounded-xl bg-ev-green px-5 text-[11px] font-extrabold text-white shadow-[3px_3px_0_#FFD21F] disabled:opacity-50"
      >
        {pending ? "Saving…" : "Save progress report"}
      </button>

      {state.message ? (
        <p
          role="status"
          className={`mt-4 rounded-xl border px-4 py-3 text-[11px] font-semibold ${
            state.ok ? "border-green-200 bg-green-50 text-green-800" : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {state.message}
        </p>
      ) : null}
    </form>
  );
}

export function ReportWhatsAppButton({
  report,
  parentPhone,
  parentName,
}: {
  report: PortalReport;
  parentPhone?: string | null;
  parentName?: string | null;
}) {
  const cycleLabel = formatReportCycleLabel(report.period, report.period_start, report.period_end);
  const href = buildWhatsAppReportUrl({
    phone: parentPhone,
    studentName: report.student?.full_name || "Learner",
    cycleLabel,
    periodStart: report.period_start,
    periodEnd: report.period_end,
    title: report.title,
    overview: report.overview,
    achievements: report.achievements,
    focusNext: report.focus_next,
    attendanceSummary: report.attendance_summary,
    homeworkSummary: report.homework_summary,
  });

  return (
    <a
      href={href}
      target="_blank"
      rel="noreferrer"
      className="inline-flex min-h-9 items-center rounded-xl border border-ev-green bg-ev-teal-lt px-3.5 py-1.5 text-[10px] font-extrabold text-ev-green transition hover:bg-ev-teal"
    >
      {parentPhone ? `Send on WhatsApp${parentName ? ` (${parentName.split(" ")[0]})` : ""} ↗` : "Share on WhatsApp ↗"}
    </a>
  );
}
