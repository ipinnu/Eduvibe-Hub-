import { AccessRelations } from "@/components/portal/AccessRelations";
import { InviteManager } from "@/components/portal/InviteManager";
import { PortalShell } from "@/components/portal/PortalShell";
import { requirePortalRole } from "@/lib/auth";
import { getPortalRelationships, getStudents } from "@/lib/portal-data";

export default async function AccessPage() {
  const user = await requirePortalRole(["tutor_admin"]);
  const [relationships, students] = await Promise.all([getPortalRelationships(), getStudents()]);

  return (
    <PortalShell role={user.role} userName={user.fullName} userEmail={user.email}>
      <InviteManager
        students={students.map((student) => ({ id: student.id, full_name: student.full_name }))}
        hasEmailInviteKey={Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY)}
      />
      <AccessRelations
        profiles={relationships.profiles}
        students={students}
        tutorAssignments={relationships.tutorAssignments}
        parentLinks={relationships.parentLinks}
      />
    </PortalShell>
  );
}
