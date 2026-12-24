"use server";

import { createClient as createSupabaseJsClient } from "@supabase/supabase-js";
import { revalidatePath } from "next/cache";
import { requirePortalRole } from "@/lib/auth";
import { DEFAULT_TIME_ZONE, localDateTimeToUtc } from "@/lib/date-time";
import { sendTransactionalEmail } from "@/lib/email";
import { createGoogleCalendarLesson } from "@/lib/google-calendar";
import { formatReportCycleLabel, normalizeMeetingUrl } from "@/lib/meeting-links";
import type { PortalRole } from "@/lib/portal";
import { getAuthRedirectUrl } from "@/lib/site-url";
import { createClient } from "@/lib/supabase/server";

export type ActionResult = { ok: boolean; message: string };

function text(formData: FormData, key: string) {
  return String(formData.get(key) || "").trim();
}

function required(formData: FormData, keys: string[]) {
  for (const key of keys) {
    if (!text(formData, key)) {
      throw new Error(`${key.replaceAll("_", " ")} is required.`);
    }
  }
}

function resultError(error: unknown): ActionResult {
  if (error && typeof error === "object" && "message" in error && typeof error.message === "string") {
    return { ok: false, message: error.message };
  }
  return { ok: false, message: "Something went wrong." };
}

function getServiceRoleClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceRoleKey) return null;
  return createSupabaseJsClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

function revalidatePortalPaths() {
  revalidatePath("/portal");
  revalidatePath("/portal/admin");
  revalidatePath("/portal/tutor");
  revalidatePath("/portal/parent");
  revalidatePath("/portal/student");
  revalidatePath("/portal/students");
  revalidatePath("/portal/sessions");
  revalidatePath("/portal/homework");
  revalidatePath("/portal/reports");
  revalidatePath("/portal/reviews");
  revalidatePath("/portal/access");
}

type NotificationKind = "session" | "homework" | "report";

async function notifyStudentFamily(
  studentId: string,
  title: string,
  body: string,
  link: string,
  kind: NotificationKind,
) {
  const supabase = await createClient();
  const { data: links } = await supabase
    .from("parent_child_links")
    .select("parent_id")
    .eq("student_id", studentId);
  if (!links?.length) return;
  for (const item of links) {
    const [{ data: profile }, { data: preferences }] = await Promise.all([
      supabase.from("profiles").select("email").eq("id", item.parent_id).maybeSingle(),
      supabase
        .from("notification_preferences")
        .select("session_reminders,homework_updates,report_updates,email_enabled")
        .eq("user_id", item.parent_id)
        .maybeSingle(),
    ]);
    const enabled =
      kind === "session"
        ? preferences?.session_reminders !== false
        : kind === "homework"
          ? preferences?.homework_updates !== false
          : preferences?.report_updates !== false;
    if (!enabled) continue;
    const emailEnabled = Boolean(profile?.email && preferences?.email_enabled !== false);
    const { data: notification } = await supabase
      .from("notifications")
      .insert({
        recipient_id: item.parent_id,
        title,
        body,
        link,
        channel: emailEnabled ? "both" : "in_app",
      })
      .select("id")
      .single();
    if (emailEnabled && profile?.email && notification) {
      const sent = await sendTransactionalEmail({ to: profile.email, subject: title, body, link });
      await supabase
        .from("notifications")
        .update(sent.sent ? { emailed_at: new Date().toISOString(), email_error: null } : { email_error: sent.error })
        .eq("id", notification.id);
    }
  }
}

export async function createStudent(_: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const user = await requirePortalRole(["tutor_admin", "partner_tutor"]);
    required(formData, ["full_name"]);
    const subjects = text(formData, "subjects")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
    const payload = {
      full_name: text(formData, "full_name"),
      preferred_name: text(formData, "preferred_name") || null,
      year_group: text(formData, "year_group") || null,
      age: Number(text(formData, "age")) || null,
      subjects,
      learning_goals: text(formData, "learning_goals"),
      accommodations: text(formData, "accommodations"),
      created_by: user.id,
    };

    if (user.role === "partner_tutor") {
      const serviceClient = getServiceRoleClient();
      if (!serviceClient) {
        return {
          ok: false,
          message:
            "Partner tutor onboarding requires the lead tutor to add and assign new learners from her admin portal.",
        };
      }
      const { data: created, error: insertError } = await serviceClient
        .from("students")
        .insert(payload)
        .select("id")
        .single();
      if (insertError || !created) throw insertError || new Error("Student profile could not be created.");
      const { error: assignError } = await serviceClient
        .from("tutor_assignments")
        .upsert({ tutor_id: user.id, student_id: created.id, is_primary: true });
      if (assignError) throw assignError;
      revalidatePortalPaths();
      return { ok: true, message: "Learner added and assigned to your teaching roster." };
    }

    const supabase = await createClient();
    const { data: created, error } = await supabase.from("students").insert(payload).select("id").single();
    if (error || !created) throw error || new Error("Student profile could not be created.");

    const assignedTutorId = text(formData, "assigned_tutor_id");
    if (assignedTutorId) {
      const { error: assignError } = await supabase
        .from("tutor_assignments")
        .upsert({ tutor_id: assignedTutorId, student_id: created.id, is_primary: true });
      if (assignError) throw assignError;
    }

    revalidatePortalPaths();
    return {
      ok: true,
      message: assignedTutorId
        ? "Student profile created and assigned to the selected partner tutor."
        : "Student profile created.",
    };
  } catch (error) {
    return resultError(error);
  }
}

export async function updateStudent(_: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    await requirePortalRole(["tutor_admin"]);
    required(formData, ["student_id", "full_name"]);
    const supabase = await createClient();
    const studentId = text(formData, "student_id");
    const subjects = text(formData, "subjects")
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
    const { error } = await supabase
      .from("students")
      .update({
        full_name: text(formData, "full_name"),
        preferred_name: text(formData, "preferred_name") || null,
        year_group: text(formData, "year_group") || null,
        age: Number(text(formData, "age")) || null,
        subjects,
        learning_goals: text(formData, "learning_goals"),
        accommodations: text(formData, "accommodations"),
        active: text(formData, "active") === "yes",
      })
      .eq("id", studentId);
    if (error) throw error;

    if (text(formData, "sync_tutor_assignment") === "yes") {
      const assignedTutorId = text(formData, "assigned_tutor_id");
      const { error: clearError } = await supabase.from("tutor_assignments").delete().eq("student_id", studentId);
      if (clearError) throw clearError;
      if (assignedTutorId) {
        const { error: assignError } = await supabase
          .from("tutor_assignments")
          .insert({ tutor_id: assignedTutorId, student_id: studentId, is_primary: true });
        if (assignError) throw assignError;
      }
    }

    revalidatePortalPaths();
    return { ok: true, message: "Student profile updated." };
  } catch (error) {
    return resultError(error);
  }
}

export async function deleteStudent(_: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    await requirePortalRole(["tutor_admin"]);
    required(formData, ["student_id"]);
    if (text(formData, "confirm_delete") !== "yes") {
      return { ok: false, message: "Tick the confirmation box before removing this student." };
    }
    const studentId = text(formData, "student_id");
    const studentName = text(formData, "student_name") || "Student";
    const supabase = await createClient();
    const { error } = await supabase.from("students").delete().eq("id", studentId);
    if (error) throw error;
    revalidatePortalPaths();
    return { ok: true, message: `${studentName} and their linked lesson records have been removed.` };
  } catch (error) {
    return resultError(error);
  }
}

export async function clearAllStudents(_: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    await requirePortalRole(["tutor_admin"]);
    if (text(formData, "confirm_phrase").toUpperCase() !== "CLEAR") {
      return { ok: false, message: "Type CLEAR in capital letters to confirm wiping the student roster." };
    }
    const supabase = await createClient();
    const { data: rows, error: listError } = await supabase.from("students").select("id");
    if (listError) throw listError;
    const ids = (rows || []).map((row) => row.id);
    if (!ids.length) {
      return { ok: true, message: "The student roster is already empty." };
    }
    const { error: deleteError } = await supabase.from("students").delete().in("id", ids);
    if (deleteError) throw deleteError;
    revalidatePortalPaths();
    return {
      ok: true,
      message: `Cleared ${ids.length} student record${ids.length === 1 ? "" : "s"}. You can now onboard fresh learners.`,
    };
  } catch (error) {
    return resultError(error);
  }
}

export async function createSession(_: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const user = await requirePortalRole(["tutor_admin", "partner_tutor"]);
    required(formData, ["student_id", "subject", "starts_at", "ends_at"]);
    const timeZone = text(formData, "time_zone") || DEFAULT_TIME_ZONE;
    const startsAt = localDateTimeToUtc(text(formData, "starts_at"), timeZone);
    const endsAt = localDateTimeToUtc(text(formData, "ends_at"), timeZone);
    if (!Number.isFinite(startsAt.getTime()) || !Number.isFinite(endsAt.getTime()) || endsAt <= startsAt) {
      throw new Error("Choose a valid start and end time.");
    }
    const manualMeetingUrl = normalizeMeetingUrl(text(formData, "meet_url"));
    const supabase = await createClient();
    const studentId = text(formData, "student_id");
    const title = text(formData, "title") || `${text(formData, "subject")} lesson`;
    const { data: session, error } = await supabase
      .from("sessions")
      .insert({
        student_id: studentId,
        tutor_id: user.id,
        title,
        subject: text(formData, "subject"),
        starts_at: startsAt.toISOString(),
        ends_at: endsAt.toISOString(),
        time_zone: timeZone,
        meet_url: manualMeetingUrl,
        calendar_sync_status: manualMeetingUrl ? "manual" : "local",
      })
      .select("id")
      .single();
    if (error || !session) throw error || new Error("Session could not be created.");
    await supabase.from("lesson_boards").insert({ session_id: session.id, student_id: studentId, updated_by: user.id });

    if (!manualMeetingUrl) {
      const { data: familyLinks } = await supabase
        .from("parent_child_links")
        .select("parent_id")
        .eq("student_id", studentId);
      const parentIds = (familyLinks || []).map((item) => item.parent_id);
      const { data: familyProfiles } = parentIds.length
        ? await supabase.from("profiles").select("email").in("id", parentIds)
        : { data: [] as Array<{ email: string | null }> };
      const attendees = (familyProfiles || [])
        .map((item) => item.email)
        .filter((email): email is string => Boolean(email));
      try {
        const calendar = await createGoogleCalendarLesson({
          userId: user.id,
          title,
          description: `EduVibe Hub ${text(formData, "subject")} session`,
          startsAt: startsAt.toISOString(),
          endsAt: endsAt.toISOString(),
          attendees,
        });
        if (calendar.connected) {
          await supabase
            .from("sessions")
            .update({
              google_event_id: calendar.eventId,
              meet_url: calendar.meetUrl,
              calendar_sync_status: "synced",
              calendar_sync_error: null,
            })
            .eq("id", session.id);
        } else {
          await supabase.from("sessions").update({ calendar_sync_status: "not_connected" }).eq("id", session.id);
        }
      } catch (calendarError) {
        await supabase
          .from("sessions")
          .update({
            calendar_sync_status: "failed",
            calendar_sync_error: calendarError instanceof Error ? calendarError.message : "Calendar sync failed.",
          })
          .eq("id", session.id);
      }
    }

    const timeText = startsAt.toLocaleString("en-NG", { timeZone });
    await notifyStudentFamily(
      studentId,
      "A lesson has been scheduled",
      manualMeetingUrl
        ? `${title} is scheduled for ${timeText}. Join link: ${manualMeetingUrl}`
        : `${title} is scheduled for ${timeText}.`,
      "/portal/sessions",
      "session",
    );
    revalidatePath("/portal/sessions");
    revalidatePath("/portal/admin");
    revalidatePath("/portal/tutor");
    return {
      ok: true,
      message: manualMeetingUrl
        ? "Lesson scheduled with your class video link."
        : "Session scheduled. Google Meet is added automatically when Calendar is connected.",
    };
  } catch (error) {
    return resultError(error);
  }
}

export async function updateSessionLink(_: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    await requirePortalRole(["tutor_admin", "partner_tutor"]);
    required(formData, ["session_id"]);
    const meetUrl = normalizeMeetingUrl(text(formData, "meet_url"));
    const supabase = await createClient();
    const { error } = await supabase
      .from("sessions")
      .update({
        meet_url: meetUrl,
        calendar_sync_status: meetUrl ? "manual" : "not_connected",
      })
      .eq("id", text(formData, "session_id"));
    if (error) throw error;
    revalidatePath("/portal/sessions");
    revalidatePath("/portal/admin");
    revalidatePath("/portal/tutor");
    revalidatePath("/portal/parent");
    revalidatePath("/portal/student");
    return {
      ok: true,
      message: meetUrl ? "Class video link saved." : "Class video link cleared.",
    };
  } catch (error) {
    return resultError(error);
  }
}

export async function updateAttendance(_: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    await requirePortalRole(["tutor_admin", "partner_tutor"]);
    required(formData, ["session_id", "attendance"]);
    const supabase = await createClient();
    const { error } = await supabase
      .from("sessions")
      .update({ attendance: text(formData, "attendance"), status: text(formData, "status") || "completed" })
      .eq("id", text(formData, "session_id"));
    if (error) throw error;
    revalidatePath("/portal/sessions");
    return { ok: true, message: "Attendance updated." };
  } catch (error) {
    return resultError(error);
  }
}

export async function toggleBoardLock(_: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    await requirePortalRole(["tutor_admin", "partner_tutor"]);
    required(formData, ["session_id", "locked"]);
    const supabase = await createClient();
    const { error } = await supabase
      .from("sessions")
      .update({ board_locked: text(formData, "locked") === "yes" })
      .eq("id", text(formData, "session_id"));
    if (error) throw error;
    revalidatePath("/portal/sessions");
    return { ok: true, message: text(formData, "locked") === "yes" ? "Student editing locked." : "Student editing enabled." };
  } catch (error) {
    return resultError(error);
  }
}

export async function saveLessonReview(_: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const user = await requirePortalRole(["tutor_admin", "partner_tutor"]);
    required(formData, ["session_id", "student_id"]);
    const supabase = await createClient();
    const publish = text(formData, "publish") === "yes";
    const base = {
      session_id: text(formData, "session_id"),
      student_id: text(formData, "student_id"),
      author_id: user.id,
    };
    const { error } = await supabase.from("lesson_reviews").upsert(
      {
        ...base,
        summary: text(formData, "summary"),
        strengths: text(formData, "strengths"),
        focus_next: text(formData, "focus_next"),
        engagement: Number(text(formData, "engagement")) || null,
        published_at: publish ? new Date().toISOString() : null,
      },
      { onConflict: "session_id" },
    );
    if (error) throw error;
    const { error: noteError } = await supabase
      .from("lesson_private_notes")
      .upsert({ ...base, note: text(formData, "private_note") }, { onConflict: "session_id" });
    if (noteError) throw noteError;
    if (publish) {
      await notifyStudentFamily(
        base.student_id,
        "New lesson review",
        text(formData, "summary") || "A new lesson review is ready.",
        "/portal/reviews",
        "report",
      );
    }
    revalidatePath("/portal/sessions");
    revalidatePath("/portal/reviews");
    revalidatePath("/portal/reports");
    return { ok: true, message: publish ? "Review published to the parent portal." : "Review saved as a staff draft." };
  } catch (error) {
    return resultError(error);
  }
}

export async function createHomework(_: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const user = await requirePortalRole(["tutor_admin", "partner_tutor"]);
    required(formData, ["student_id", "title"]);
    const supabase = await createClient();
    const studentId = text(formData, "student_id");
    const timeZone = text(formData, "time_zone") || DEFAULT_TIME_ZONE;
    const resourceUrl = text(formData, "resource_url") ? normalizeMeetingUrl(text(formData, "resource_url")) : null;
    const { error } = await supabase.from("homework").insert({
      student_id: studentId,
      session_id: text(formData, "session_id") || null,
      assigned_by: user.id,
      title: text(formData, "title"),
      instructions: text(formData, "instructions"),
      due_at: text(formData, "due_at") ? localDateTimeToUtc(text(formData, "due_at"), timeZone).toISOString() : null,
      time_zone: timeZone,
      resource_url: resourceUrl,
    });
    if (error) throw error;
    await notifyStudentFamily(studentId, "New homework assigned", text(formData, "title"), "/portal/homework", "homework");
    revalidatePath("/portal/homework");
    return { ok: true, message: "Homework assigned and the family notified." };
  } catch (error) {
    return resultError(error);
  }
}

export async function submitHomework(_: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    await requirePortalRole(["child"]);
    required(formData, ["homework_id"]);
    const submissionUrl = text(formData, "submission_url")
      ? normalizeMeetingUrl(text(formData, "submission_url"))
      : null;
    const supabase = await createClient();
    const { error } = await supabase
      .from("homework")
      .update({
        submission_url: submissionUrl,
        submission_note: text(formData, "submission_note"),
        status: "submitted",
        submitted_at: new Date().toISOString(),
      })
      .eq("id", text(formData, "homework_id"));
    if (error) throw error;
    revalidatePath("/portal/homework");
    return { ok: true, message: "Homework submitted." };
  } catch (error) {
    return resultError(error);
  }
}

export async function reviewHomework(_: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    await requirePortalRole(["tutor_admin", "partner_tutor"]);
    required(formData, ["homework_id"]);
    const supabase = await createClient();
    const { error } = await supabase
      .from("homework")
      .update({ feedback: text(formData, "feedback"), status: "reviewed", reviewed_at: new Date().toISOString() })
      .eq("id", text(formData, "homework_id"));
    if (error) throw error;
    revalidatePath("/portal/homework");
    return { ok: true, message: "Feedback saved." };
  } catch (error) {
    return resultError(error);
  }
}

export async function linkAccount(_: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    await requirePortalRole(["tutor_admin"]);
    required(formData, ["profile_id", "student_id", "role"]);
    const supabase = await createClient();
    const profileId = text(formData, "profile_id");
    const studentId = text(formData, "student_id");
    const role = text(formData, "role");
    const { data: account } = await supabase.from("profiles").select("role").eq("id", profileId).single();
    if (!account || account.role !== role) {
      throw new Error("The selected account role does not match this relationship.");
    }
    if (role === "parent") {
      const { error } = await supabase
        .from("parent_child_links")
        .upsert({ parent_id: profileId, student_id: studentId, relationship: text(formData, "relationship") || "parent" });
      if (error) throw error;
    } else if (role === "partner_tutor") {
      const { error } = await supabase
        .from("tutor_assignments")
        .upsert({ tutor_id: profileId, student_id: studentId, is_primary: text(formData, "is_primary") !== "no" });
      if (error) throw error;
    } else if (role === "child") {
      const { error } = await supabase.from("students").update({ child_profile_id: profileId }).eq("id", studentId);
      if (error) throw error;
    } else {
      throw new Error("Choose a parent, partner tutor, or student account.");
    }
    revalidatePortalPaths();
    return { ok: true, message: "Account linked to the student." };
  } catch (error) {
    return resultError(error);
  }
}

export async function unlinkAccount(_: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    await requirePortalRole(["tutor_admin"]);
    required(formData, ["student_id", "role"]);
    const supabase = await createClient();
    const studentId = text(formData, "student_id");
    const profileId = text(formData, "profile_id");
    const role = text(formData, "role");

    if (role === "parent") {
      required(formData, ["profile_id"]);
      const { error } = await supabase
        .from("parent_child_links")
        .delete()
        .eq("parent_id", profileId)
        .eq("student_id", studentId);
      if (error) throw error;
    } else if (role === "partner_tutor") {
      required(formData, ["profile_id"]);
      const { error } = await supabase
        .from("tutor_assignments")
        .delete()
        .eq("tutor_id", profileId)
        .eq("student_id", studentId);
      if (error) throw error;
    } else if (role === "child") {
      const { error } = await supabase.from("students").update({ child_profile_id: null }).eq("id", studentId);
      if (error) throw error;
    } else {
      throw new Error("Unknown relationship type.");
    }

    revalidatePortalPaths();
    return { ok: true, message: "Relationship removed." };
  } catch (error) {
    return resultError(error);
  }
}

export async function unlinkAccountForm(formData: FormData): Promise<void> {
  await unlinkAccount({ ok: false, message: "" }, formData);
}

export async function updateMemberProfile(_: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    await requirePortalRole(["tutor_admin"]);
    required(formData, ["profile_id", "full_name"]);
    const supabase = await createClient();
    const roleValue = text(formData, "role");
    const allowedRoles: PortalRole[] = ["partner_tutor", "parent", "child"];
    const patch: { full_name: string; phone: string | null; role?: PortalRole } = {
      full_name: text(formData, "full_name"),
      phone: text(formData, "phone") || null,
    };
    if (allowedRoles.includes(roleValue as PortalRole)) {
      patch.role = roleValue as PortalRole;
    }
    const { error } = await supabase.from("profiles").update(patch).eq("id", text(formData, "profile_id"));
    if (error) throw error;
    revalidatePortalPaths();
    return { ok: true, message: "Member details saved." };
  } catch (error) {
    return resultError(error);
  }
}

export async function createPortalAccount(_: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    await requirePortalRole(["tutor_admin"]);
    required(formData, ["full_name", "email", "role"]);
    const fullName = text(formData, "full_name");
    const email = text(formData, "email").toLowerCase();
    const role = text(formData, "role") as PortalRole;
    const phone = text(formData, "phone") || null;
    const tempPassword = text(formData, "temp_password");
    const studentId = text(formData, "student_id");

    const permittedRoles: PortalRole[] = ["partner_tutor", "parent", "child"];
    if (!permittedRoles.includes(role)) {
      throw new Error("Select parent, partner tutor, or student.");
    }
    if (tempPassword && tempPassword.length < 8) {
      throw new Error("Initial password must be at least 8 characters.");
    }

    const supabase = await createClient();
    const serviceClient = getServiceRoleClient();
    let createdUserId: string | null = null;
    let statusMessage = "";

    if (serviceClient) {
      if (tempPassword) {
        const { data, error } = await serviceClient.auth.admin.createUser({
          email,
          password: tempPassword,
          email_confirm: true,
          user_metadata: { full_name: fullName },
        });
        if (error) {
          if (/already|registered|exists/i.test(error.message)) {
            const { data: existing } = await serviceClient
              .from("profiles")
              .select("id")
              .eq("email", email)
              .maybeSingle();
            if (!existing?.id) throw error;
            createdUserId = existing.id;
            await serviceClient.auth.admin.updateUserById(existing.id, { password: tempPassword });
            statusMessage = `Updated existing account for ${email} with the new role and password.`;
          } else {
            throw error;
          }
        } else {
          createdUserId = data.user?.id ?? null;
          statusMessage = `Account created for ${email}. They can sign in immediately with the password you set.`;
        }
      } else {
        const redirectTo = getAuthRedirectUrl("/portal/reset-password");
        const { data, error } = await serviceClient.auth.admin.inviteUserByEmail(email, {
          data: { full_name: fullName },
          redirectTo,
        });
        if (error || !data.user) throw error || new Error("Could not send invitation email.");
        createdUserId = data.user.id;
        statusMessage = `Invitation email sent to ${email}.`;
      }

      if (createdUserId) {
        const { error: profileError } = await serviceClient
          .from("profiles")
          .update({ full_name: fullName, role, phone, email })
          .eq("id", createdUserId);
        if (profileError) throw profileError;
      }
    } else {
      if (!tempPassword) {
        return {
          ok: false,
          message: "Enter an initial password (8+ characters) so this account can be created right away.",
        };
      }
      const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
      const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      if (!url || !anonKey) {
        throw new Error("Supabase connection keys are missing.");
      }
      const statelessClient = createSupabaseJsClient(url, anonKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { data, error } = await statelessClient.auth.signUp({
        email,
        password: tempPassword,
        options: { data: { full_name: fullName } },
      });
      if (error || !data.user) {
        throw error || new Error("Account could not be registered.");
      }
      createdUserId = data.user.id;

      const { error: profileError } = await supabase
        .from("profiles")
        .update({ full_name: fullName, role, phone, email })
        .eq("id", createdUserId);
      if (profileError) throw profileError;

      statusMessage = data.session
        ? `Account ready for ${email}. Share their email and initial password so they can sign in.`
        : `Account created for ${email}. Ask them to confirm the verification email in their inbox, then sign in with the password you set.`;
    }

    if (createdUserId && studentId) {
      if (role === "parent") {
        await supabase
          .from("parent_child_links")
          .upsert({ parent_id: createdUserId, student_id: studentId, relationship: "parent" });
      } else if (role === "partner_tutor") {
        await supabase
          .from("tutor_assignments")
          .upsert({ tutor_id: createdUserId, student_id: studentId, is_primary: true });
      } else if (role === "child") {
        await supabase.from("students").update({ child_profile_id: createdUserId }).eq("id", studentId);
      }
    }

    revalidatePortalPaths();
    return { ok: true, message: statusMessage };
  } catch (error) {
    return resultError(error);
  }
}

export async function createCurriculum(_: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const user = await requirePortalRole(["tutor_admin", "partner_tutor"]);
    required(formData, ["title"]);
    const supabase = await createClient();
    const { error } = await supabase
      .from("curricula")
      .insert({ title: text(formData, "title"), description: text(formData, "description"), created_by: user.id });
    if (error) throw error;
    revalidatePath("/portal/curriculum");
    return {
      ok: true,
      message: "Learning path created. Add subjects, topics, skills, and milestones in any order you choose.",
    };
  } catch (error) {
    return resultError(error);
  }
}

export async function addCurriculumNode(_: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    await requirePortalRole(["tutor_admin", "partner_tutor"]);
    required(formData, ["curriculum_id", "title", "node_type"]);
    const supabase = await createClient();
    const { error } = await supabase.from("curriculum_nodes").insert({
      curriculum_id: text(formData, "curriculum_id"),
      parent_id: text(formData, "parent_id") || null,
      title: text(formData, "title"),
      description: text(formData, "description"),
      node_type: text(formData, "node_type"),
      sort_order: Number(text(formData, "sort_order")) || 0,
    });
    if (error) throw error;
    revalidatePath("/portal/curriculum");
    return { ok: true, message: "Learning-path item added." };
  } catch (error) {
    return resultError(error);
  }
}

export async function updateProgress(_: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const user = await requirePortalRole(["tutor_admin", "partner_tutor"]);
    required(formData, ["student_id", "curriculum_node_id", "status"]);
    const supabase = await createClient();
    const studentId = text(formData, "student_id");
    const curriculumNodeId = text(formData, "curriculum_node_id");
    const { data: node } = await supabase
      .from("curriculum_nodes")
      .select("curriculum_id")
      .eq("id", curriculumNodeId)
      .single();
    if (!node) throw new Error("Learning-path item not found.");
    await supabase
      .from("student_curricula")
      .upsert(
        { student_id: studentId, curriculum_id: node.curriculum_id, assigned_by: user.id },
        { onConflict: "student_id,curriculum_id" },
      );
    const { error } = await supabase.from("student_progress").upsert(
      {
        student_id: studentId,
        curriculum_node_id: curriculumNodeId,
        status: text(formData, "status"),
        evidence: text(formData, "evidence"),
        assessed_by: user.id,
        assessed_at: new Date().toISOString(),
      },
      { onConflict: "student_id,curriculum_node_id" },
    );
    if (error) throw error;
    revalidatePath("/portal/curriculum");
    revalidatePath("/portal/reports");
    return { ok: true, message: "Progress evidence updated." };
  } catch (error) {
    return resultError(error);
  }
}

export async function createReport(_: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    const user = await requirePortalRole(["tutor_admin", "partner_tutor"]);
    required(formData, ["student_id", "period", "period_start", "period_end", "title"]);
    const publish = text(formData, "publish") === "yes";
    const requestedPeriod = text(formData, "period");
    const dbPeriod = requestedPeriod === "monthly" ? "monthly" : "weekly";
    const periodStart = text(formData, "period_start");
    const periodEnd = text(formData, "period_end");
    if (periodEnd < periodStart) {
      throw new Error("The report end date must be on or after the start date.");
    }
    const cycleLabel = formatReportCycleLabel(requestedPeriod, periodStart, periodEnd);

    const supabase = await createClient();
    const studentId = text(formData, "student_id");
    const { error } = await supabase.from("reports").insert({
      student_id: studentId,
      period: dbPeriod,
      period_start: periodStart,
      period_end: periodEnd,
      title: text(formData, "title"),
      overview: text(formData, "overview"),
      achievements: text(formData, "achievements"),
      focus_next: text(formData, "focus_next"),
      attendance_summary: text(formData, "attendance_summary"),
      homework_summary: text(formData, "homework_summary"),
      status: publish ? "published" : "draft",
      created_by: user.id,
      published_at: publish ? new Date().toISOString() : null,
    });
    if (error) throw error;
    if (publish) {
      await notifyStudentFamily(
        studentId,
        `${cycleLabel} progress report ready`,
        text(formData, "overview") || text(formData, "title"),
        "/portal/reports",
        "report",
      );
    }
    revalidatePath("/portal/reports");
    revalidatePath("/portal/admin");
    revalidatePath("/portal/tutor");
    revalidatePath("/portal/parent");
    return {
      ok: true,
      message: publish
        ? `${cycleLabel} report published. You can also forward it on WhatsApp from the report card.`
        : "Report saved as a draft.",
    };
  } catch (error) {
    return resultError(error);
  }
}

export async function markNotificationRead(_: ActionResult, formData: FormData): Promise<ActionResult> {
  try {
    await requirePortalRole(["tutor_admin", "partner_tutor", "parent", "child"]);
    required(formData, ["notification_id"]);
    const supabase = await createClient();
    const { error } = await supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("id", text(formData, "notification_id"));
    if (error) throw error;
    revalidatePath("/portal/notifications");
    return { ok: true, message: "Notification marked as read." };
  } catch (error) {
    return resultError(error);
  }
}
