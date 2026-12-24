import { HomeworkReviewQueue } from "@/components/portal/HomeworkReviewQueue";
import { PortalShell } from "@/components/portal/PortalShell";
import { PortalWorkspace } from "@/components/portal/PortalWorkspace";
import type { PortalUser } from "@/lib/auth";
import {
  getCurricula,
  getHomework,
  getLessonReviews,
  getNotifications,
  getPortalRelationships,
  getProgress,
  getReports,
  getSessions,
  getStudents,
} from "@/lib/portal-data";

export async function PortalModule({
  module,
  user,
}: {
  module: "students" | "sessions" | "homework" | "curriculum" | "reports" | "notifications";
  user: PortalUser;
}) {
  const isStaff = user.role === "tutor_admin" || user.role === "partner_tutor";
  const [students, sessions, homework, curricula, progress, reports, notifications, lessonReviews, relationships] =
    await Promise.all([
      getStudents(),
      getSessions(),
      getHomework(),
      getCurricula(),
      getProgress(),
      getReports(),
      getNotifications(),
      module === "reports" && isStaff ? getLessonReviews() : Promise.resolve([]),
      (module === "students" || module === "reports") && isStaff
        ? getPortalRelationships()
        : Promise.resolve({ profiles: [], tutors: [], tutorAssignments: [], parentLinks: [] }),
    ]);

  return (
    <PortalShell role={user.role} userName={user.fullName} userEmail={user.email}>
      <PortalWorkspace
        module={module}
        role={user.role}
        students={students}
        sessions={sessions}
        homework={homework}
        curricula={curricula}
        progress={progress}
        reports={reports}
        notifications={notifications}
        lessonReviews={lessonReviews}
        relationships={relationships}
        canPartnerOnboard={Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY)}
      />
      {module === "homework" ? <HomeworkReviewQueue role={user.role} homework={homework} /> : null}
    </PortalShell>
  );
}
