import Link from "next/link";
import { createPortalAccount } from "@/app/portal/actions";
import { ActionForm } from "@/components/portal/ActionForm";

type StudentOption = { id: string; full_name: string };

const field =
  "mt-2 w-full rounded-xl border border-ev-line bg-white px-4 py-3 text-[12px] text-ev-ink outline-none focus:border-ev-green focus:ring-2 focus:ring-ev-yellow/30";
const label = "block text-[10px] font-extrabold uppercase tracking-[0.08em] text-ev-muted";

export function InviteManager({
  students,
  hasEmailInviteKey,
}: {
  students: StudentOption[];
  hasEmailInviteKey: boolean;
}) {
  return (
    <>
      <p className="font-mono text-label-sm uppercase text-ev-green-mid">People & access</p>
      <h1 className="mt-3 max-w-3xl font-display text-[42px] leading-tight">
        Bring the right people into the portal.
      </h1>
      <p className="mt-3 max-w-2xl text-body-md text-ev-muted">
        Create accounts for partner tutors, parents, or students, and connect each login strictly to the learners they should see.
      </p>

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <ActionForm
          action={createPortalAccount}
          submitLabel="Create portal account"
          className="rounded-[22px] border border-ev-line bg-white p-6 md:p-8"
        >
          <p className="font-mono text-label-sm uppercase text-ev-green-mid">New account</p>
          <h2 className="mt-2 text-[18px] font-extrabold text-ev-ink">Set up a tutor, parent, or student login</h2>
          <p className="mt-2 text-[11px] leading-5 text-ev-muted">
            {hasEmailInviteKey
              ? "Leave the password blank to send an email invite link, or set an initial password you can hand over directly."
              : "Set an initial password (8+ characters) and optional learner assignment so the account is ready right away."}
          </p>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <label className={label}>
              Full name
              <input name="full_name" required placeholder="e.g. Mrs Funmi Adeyemi" className={field} />
            </label>
            <label className={label}>
              Role
              <select name="role" required defaultValue="parent" className={field}>
                <option value="parent">Parent</option>
                <option value="partner_tutor">Partner tutor</option>
                <option value="child">Student</option>
              </select>
            </label>
            <label className={label}>
              Email address
              <input name="email" type="email" required placeholder="name@example.com" className={field} />
            </label>
            <label className={label}>
              WhatsApp number (optional)
              <input name="phone" type="tel" placeholder="e.g. 0803 123 4567" className={field} />
            </label>
            <label className={label}>
              Initial password {hasEmailInviteKey ? "(optional)" : "(8+ characters)"}
              <input
                name="temp_password"
                type="text"
                minLength={8}
                required={!hasEmailInviteKey}
                placeholder="At least 8 characters"
                className={field}
              />
            </label>
            <label className={label}>
              Link to learner now (optional)
              <select name="student_id" defaultValue="" className={field}>
                <option value="">Link later</option>
                {students.map((student) => (
                  <option key={student.id} value={student.id}>
                    {student.full_name}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </ActionForm>

        <section className="rounded-[22px] bg-ev-green p-6 text-white md:p-8">
          <p className="font-mono text-label-sm uppercase text-ev-yellow">Access boundaries</p>
          <h2 className="mt-3 text-[20px] font-extrabold">How partner tutor privacy works</h2>
          <p className="mt-3 text-[11px] leading-6 text-white/75">
            A partner tutor never sees your full student roster. Once linked to her assigned children, her dashboard, schedule, homework, reviews, and reports show only those children.
          </p>
          <div className="mt-5 rounded-2xl bg-white/10 p-4 text-[11px] leading-5 text-white/85">
            Need to reset a password for an existing tutor or parent? They can request a reset link anytime from the sign-in screen.
          </div>
          <Link
            href="/portal/forgot-password"
            className="mt-6 inline-flex min-h-11 items-center rounded-xl bg-ev-yellow px-5 text-[11px] font-extrabold text-ev-green shadow-[3px_3px_0_#FFFFFF]"
          >
            Open password reset
          </Link>
        </section>
      </div>
    </>
  );
}
