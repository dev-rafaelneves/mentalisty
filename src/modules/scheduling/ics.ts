import { toSafeHttpsUrl } from "@/lib/security";
import type { AgendaSessionItem } from "./service";

export type IcsPrivacyMode = "initials" | "full_name";

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

function formatUtcIcsDateTime(input: Date | string): string {
  const date = input instanceof Date ? input : new Date(input);
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  const hh = String(date.getUTCHours()).padStart(2, "0");
  const mm = String(date.getUTCMinutes()).padStart(2, "0");
  const ss = String(date.getUTCSeconds()).padStart(2, "0");
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

/**
 * Produces privacy-safe patient initials (e.g. "Maria Silva" -> "M.S.")
 * so Google/Apple Calendar notifications never leak full patient names (CFP).
 */
export function getPatientInitialsLabel(
  fullName: string,
  socialName?: string | null,
): string {
  const source = (socialName?.trim() || fullName.trim())
    .split(/\s+/)
    .filter(Boolean);
  if (source.length === 0) return "P.";
  if (source.length === 1) return `${source[0][0].toUpperCase()}.`;
  return `${source[0][0].toUpperCase()}.${source[source.length - 1][0].toUpperCase()}.`;
}

export function buildIcsEventSummary(
  session: Pick<AgendaSessionItem, "patientName" | "patientSocialName">,
  privacyMode: IcsPrivacyMode,
): string {
  if (privacyMode === "full_name") {
    const label = session.patientSocialName || session.patientName;
    return `Sessão — ${label}`;
  }
  const initials = getPatientInitialsLabel(
    session.patientName,
    session.patientSocialName,
  );
  return `Atendimento Clínico — ${initials}`;
}

export function buildIcsCalendar(
  sessions: AgendaSessionItem[],
  options: {
    organizationName?: string;
    calendarName?: string;
    privacyMode: IcsPrivacyMode;
    now?: Date;
  },
): string {
  const nowStamp = formatUtcIcsDateTime(options.now ?? new Date());
  const calName = options.calendarName || options.organizationName || "Mentalisty — Agenda Clínica";

  const exportable = sessions.filter(
    (s) =>
      s.status === "SCHEDULED" ||
      s.status === "CONFIRMED" ||
      s.status === "COMPLETED",
  );

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Mentalisty//Agenda Clinica v1.2//PT-BR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(calName)}`,
    "X-WR-TIMEZONE:America/Sao_Paulo",
  ];

  for (const session of exportable) {
    const summary = buildIcsEventSummary(session, options.privacyMode);
    const modalityLabel =
      session.modality === "ONLINE"
        ? "Online (Teleconsulta)"
        : "Presencial";
    const descParts = [
      `Modalidade: ${modalityLabel}`,
      `Duração: ${session.durationMin} min`,
    ];
    const safeTelehealthUrl =
      session.modality === "ONLINE"
        ? toSafeHttpsUrl(session.telehealthUrl)
        : null;
    if (safeTelehealthUrl) {
      descParts.push(`Link da sala: ${safeTelehealthUrl}`);
    }
    descParts.push("Gerado pelo Mentalisty (sigilo profissional CFP).");

    const location =
      session.modality === "ONLINE"
        ? safeTelehealthUrl || "Teleconsulta Online"
        : options.organizationName || "Consultório Presencial";

    lines.push("BEGIN:VEVENT");
    lines.push(`UID:session-${session.id}@mentalisty.web.app`);
    lines.push(`DTSTAMP:${nowStamp}`);
    lines.push(`DTSTART:${formatUtcIcsDateTime(session.startsAt)}`);
    lines.push(`DTEND:${formatUtcIcsDateTime(session.endsAt)}`);
    lines.push(`SUMMARY:${escapeIcsText(summary)}`);
    lines.push(`DESCRIPTION:${escapeIcsText(descParts.join("\n"))}`);
    lines.push(`LOCATION:${escapeIcsText(location)}`);
    lines.push("STATUS:CONFIRMED");
    lines.push("END:VEVENT");
  }

  lines.push("END:VCALENDAR");
  return `${lines.join("\r\n")}\r\n`;
}

export function downloadIcsFile(filename: string, icsContent: string): void {
  if (typeof window === "undefined") return;
  const blob = new Blob([icsContent], {
    type: "text/calendar;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".ics") ? filename : `${filename}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
