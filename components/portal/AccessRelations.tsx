import { linkAccount, unlinkAccountForm, updateMemberProfile } from "@/app/portal/actions";
import { ActionForm } from "@/components/portal/ActionForm";
import type { PortalMemberProfile } from "@/lib/portal-data";

type StudentRow = { id: string; full_name: string; child_profile_id?: string | null };
type TutorAssignment = { tutor_id: string; student_id: string; is_primary: boolean };
type ParentLink = { parent_id: string; student_id: string; relationship: string };

const field =
  "mt-2 w-full rounded-xl border border-ev-line bg-white px-4 py-3 text-[11px] text-ev-ink outline-none focus:border-ev-green";
const label = "block text-[10px] font-extrabold uppercase tracking-wide text-ev-muted";

export function AccessRelations({
  profiles,
  students,
  tutorAssignments,
  parentLinks,
}: {
  profiles: PortalMemberProfile[];
  students: StudentRow[];
  tutorAssignments: TutorAssignment[];
  parentLinks: ParentLink[];
}) {
  const profileMap = new Map(profiles.map((profile) => [profile.id, profile]));
  const studentMap = new Map(students.map((student) => [student.id, student]));

  const activeLinks: Array<{
    key: string;
    role: "partner_tutor" | "parent" | "child";
    roleLabel: string;
    profileId: string;
    personLabel: string;
    studentId: string;
    studentName: string;
  }> = [
    ...tutorAssignments.map((item) => {
      const tutor = profileMap.get(item.tutor_id);
      return {
        key: `tutor-${item.tutor_id}-${item.student_id}`,
        role: "partner_tutor" as const,
        roleLabel: "Partner tutor",
        profileId: item.tutor_id,
        personLabel: tutor?.full_name || tutor?.email || "Partner tutor",
        studentId: item.student_id,
        studentName: studentMap.get(item.student_id)?.full_name || "Learner",
      };
    }),
    ...parentLinks.map((item) => {
      const parent = profileMap.get(item.parent_id);
      return {
        key: `parent-${item.parent_id}-${item.student_id}`,
        role: "parent" as const,
        roleLabel: item.relationship || "Parent",
        profileId: item.parent_id,
        personLabel: parent?.full_name || parent?.email || "Parent",
        studentId: item.student_id,
        studentName: studentMap.get(item.student_id)?.full_name || "Learner",
      };
    }),
    ...students
      .filter((student): student is StudentRow & { child_profile_id: string } => Boolean(student.child_profile_id))
      .map((student) => {
        const child = profileMap.get(student.child_profile_id);
        return {
          key: `child-${student.child_profile_id}-${student.id}`,
          role: "child" as const,
          roleLabel: "Student login",
          profileId: student.child_profile_id,
          personLabel: child?.full_name || child?.email || "Student account",
          studentId: student.id,
          studentName: student.full_name,
        };
      }),
  ];

  return (
    <div className="mt-6 grid gap-6 xl:grid-cols-2">
      <section className="rounded-[22px] border border-ev-line bg-white p-6 md:p-8">
        <p className="font-mono text-label-sm uppercase text-ev-green-mid">Account relationships</p>
        <h2 className="mt-2 font-display text-[30px] leading-tight">Connect a login to a learner.</h2>
        <p className="mt-2 text-[11px] leading-5 text-ev-muted">
          Linking determines exactly which student records an account can see: parents to their children, partner tutors to their assigned learners, and students to their own profile.
        </p>

        <ActionForm action={linkAccount} submitLabel="Link account" className="mt-5 grid gap-4 sm:grid-cols-2">
          <label className={label}>
            Account
            <select name="profile_id" required className={field} defaultValue="">
              <option value="" disabled>
                Select account
              </option>
              {profiles.map((profile) => (
                <option key={profile.id} value={profile.id}>
                  {(profile.full_name || profile.email || "Account")} · {profile.role.replaceAll("_", " ")}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Role
            <select name="role" required className={field} defaultValue="">
              <option value="" disabled>
                Select role
              </option>
              <option value="parent">Parent</option>
              <option value="partner_tutor">Partner tutor</option>
              <option value="child">Student</option>
            </select>
          </label>
          <label className={label}>
            Student
            <select name="student_id" required className={field} defaultValue="">
              <option value="" disabled>
                Select learner
              </option>
              {students.map((student) => (
                <option key={student.id} value={student.id}>
                  {student.full_name}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            Relationship note
            <input name="relationship" placeholder="Parent, guardian, primary tutor…" className={field} />
          </label>
        </ActionForm>

        <div className="mt-7 border-t border-ev-line pt-5">
          <h3 className="text-[13px] font-extrabold text-ev-ink">Active learner links</h3>
          <div className="mt-3 grid gap-2.5">
            {activeLinks.length ? (
              activeLinks.map((item) => (
                <div
                  key={item.key}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-ev-line bg-ev-board/60 px-4 py-3"
                >
                  <div>
                    <p className="text-[11px] font-extrabold text-ev-ink">
                      {item.personLabel} <span className="text-ev-muted">→</span> {item.studentName}
                    </p>
                    <p className="mt-0.5 font-mono text-[9px] uppercase text-ev-green-mid">{item.roleLabel}</p>
                  </div>
                  <form action={unlinkAccountForm}>
                    <input type="hidden" name="profile_id" value={item.profileId} />
                    <input type="hidden" name="student_id" value={item.studentId} />
                    <input type="hidden" name="role" value={item.role} />
                    <button
                      type="submit"
                      className="min-h-9 rounded-lg border border-red-200 bg-white px-3 py-1.5 text-[10px] font-bold text-red-700 transition hover:bg-red-50"
                    >
                      Unlink
                    </button>
                  </form>
                </div>
              ))
            ) : (
              <p className="rounded-xl bg-ev-board p-4 text-[11px] text-ev-muted">
                No tutor, parent, or student logins are linked yet.
              </p>
            )}
          </div>
        </div>
      </section>

      <section className="rounded-[22px] border border-ev-line bg-white p-6 md:p-8">
        <p className="font-mono text-label-sm uppercase text-ev-green-mid">Directory & WhatsApp contacts</p>
        <h2 className="mt-2 font-display text-[30px] leading-tight">Portal accounts.</h2>
        <p className="mt-2 text-[11px] leading-5 text-ev-muted">
          Keep parent WhatsApp numbers and tutor names tidy so progress reports open directly in the right parent chat.
        </p>

        <div className="mt-5 grid gap-3">
          {profiles.length ? (
            profiles.map((profile) => (
              <details key={profile.id} className="rounded-2xl border border-ev-line p-4">
                <summary className="flex cursor-pointer items-center justify-between gap-3">
                  <div>
                    <p className="text-[12px] font-extrabold text-ev-ink">
                      {profile.full_name || profile.email || "Unnamed member"}
                    </p>
                    <p className="mt-0.5 text-[10px] text-ev-muted">
                      {profile.email || "No email"} {profile.phone ? `· WhatsApp: ${profile.phone}` : "· No WhatsApp saved"}
                    </p>
                  </div>
                  <span className="rounded-full bg-ev-yellow-lt px-3 py-1 text-[9px] font-bold uppercase text-ev-green">
                    {profile.role.replaceAll("_", " ")}
                  </span>
                </summary>

                <ActionForm
                  action={updateMemberProfile}
                  submitLabel="Save contact details"
                  className="mt-4 grid gap-3 border-t border-ev-line pt-4 sm:grid-cols-2"
                >
                  <input type="hidden" name="profile_id" value={profile.id} />
                  <label className={label}>
                    Full name
                    <input
                      name="full_name"
                      required
                      defaultValue={profile.full_name || profile.email?.split("@")[0] || ""}
                      className={field}
                    />
                  </label>
                  <label className={label}>
                    WhatsApp number
                    <input
                      name="phone"
                      type="tel"
                      defaultValue={profile.phone || ""}
                      placeholder="e.g. 0803 123 4567"
                      className={field}
                    />
                  </label>
                  <label className={`${label} sm:col-span-2`}>
                    Portal role
                    <select name="role" defaultValue={profile.role} className={field}>
                      <option value="parent">Parent</option>
                      <option value="partner_tutor">Partner tutor</option>
                      <option value="child">Student</option>
                    </select>
                  </label>
                </ActionForm>
              </details>
            ))
          ) : (
            <p className="rounded-xl bg-ev-board p-6 text-center text-[11px] text-ev-muted">
              No tutor, parent, or student accounts exist yet.
            </p>
          )}
        </div>
      </section>
    </div>
  );
}
