export function normalizeMeetingUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error("Enter a complete https:// class link from Zoom or Google Meet.");
  }

  if (parsed.protocol !== "https:") {
    throw new Error("Class links must begin with https:// for learner safety.");
  }

  return parsed.toString();
}

export function getMeetingProviderLabel(url: string | null | undefined): string {
  if (!url) return "Join live class";
  try {
    const host = new URL(url).hostname.toLowerCase();
    if (host === "zoom.us" || host.endsWith(".zoom.us")) return "Join Zoom";
    if (host === "meet.google.com") return "Join Google Meet";
    if (host.endsWith("teams.microsoft.com") || host.endsWith("teams.live.com")) return "Join Teams";
  } catch {
    // Keep neutral fallback label if stored URL cannot be parsed.
  }
  return "Join live class";
}

export function getDaySpan(periodStart: string, periodEnd: string): number {
  const start = Date.parse(`${periodStart}T00:00:00Z`);
  const end = Date.parse(`${periodEnd}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return 7;
  return Math.round((end - start) / (24 * 60 * 60 * 1000)) + 1;
}

export function formatReportCycleLabel(period: string, periodStart: string, periodEnd: string): string {
  if (period === "biweekly") return "Bi-weekly";
  const days = getDaySpan(periodStart, periodEnd);
  if (days >= 11 && days <= 20) return "Bi-weekly";
  if (period === "monthly" || days > 20) return "Monthly";
  return "Weekly";
}

export function normalizeWhatsAppDigits(rawPhone: string | null | undefined): string {
  if (!rawPhone) return "";
  const trimmed = rawPhone.trim();
  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return "";
  if (/^0[789][01]\d{8}$/.test(digits)) {
    return `234${digits.slice(1)}`;
  }
  if (digits.length >= 10 && digits.length <= 15) {
    return digits;
  }
  return "";
}

export function buildWhatsAppReportUrl(input: {
  phone?: string | null;
  studentName: string;
  cycleLabel: string;
  periodStart: string;
  periodEnd: string;
  title: string;
  overview: string;
  achievements?: string;
  focusNext?: string;
  attendanceSummary?: string;
  homeworkSummary?: string;
  portalOrigin?: string;
}): string {
  const lines: string[] = [
    `*EduVibe Hub · ${input.cycleLabel} Progress Report*`,
    `Learner: *${input.studentName}*`,
    `Period: ${input.periodStart} to ${input.periodEnd}`,
  ];

  if (input.title.trim()) {
    lines.push(`Report: ${input.title.trim()}`);
  }
  if (input.overview.trim()) {
    lines.push("", `*Summary*`, input.overview.trim());
  }
  if (input.achievements?.trim()) {
    lines.push("", `*Key progress & strengths*`, input.achievements.trim());
  }
  if (input.focusNext?.trim()) {
    lines.push("", `*Next teaching focus*`, input.focusNext.trim());
  }
  if (input.attendanceSummary?.trim()) {
    lines.push("", `*Attendance:* ${input.attendanceSummary.trim()}`);
  }
  if (input.homeworkSummary?.trim()) {
    lines.push(`*Classwork & homework:* ${input.homeworkSummary.trim()}`);
  }

  const origin = (input.portalOrigin || "https://eduvibehub.com.ng").replace(/\/$/, "");
  lines.push("", `View full portal record: ${origin}/portal/reports`);

  const encoded = encodeURIComponent(lines.join("\n"));
  const digits = normalizeWhatsAppDigits(input.phone);
  return digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}
