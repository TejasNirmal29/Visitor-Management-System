import crypto from "crypto";

const formatUtcIcsDate = (value) => {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return date.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
};

const escapeIcsText = (value) =>
  String(value ?? "")
    .replace(/\\/g, "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");

const sanitizeEmail = (email) =>
  String(email ?? "")
    .trim()
    .toLowerCase()
    .replace(/[\r\n<>;"\s]/g, "");

const sanitizeParamValue = (value) =>
  String(value ?? "")
    .replace(/[\r\n";:]/g, " ")
    .trim();

/**
 * Builds an RFC 5545 iCalendar (`METHOD:REQUEST`) string for a meeting invite.
 * Returns null if `startDateTime` cannot be parsed into a valid date.
 */
export const buildCalendarInviteIcs = ({
  uid,
  summary,
  description = "",
  location = "",
  startDateTime,
  endDateTime,
  organizerEmail,
  organizerName,
  attendees = [],
  now = new Date(),
}) => {
  const startDate = new Date(startDateTime);
  if (Number.isNaN(startDate.getTime())) return null;

  const parsedEnd = endDateTime ? new Date(endDateTime) : new Date(startDate.getTime() + 30 * 60 * 1000);
  const endDate = Number.isNaN(parsedEnd.getTime()) || parsedEnd <= startDate
    ? new Date(startDate.getTime() + 30 * 60 * 1000)
    : parsedEnd;

  const dtStamp = formatUtcIcsDate(now) || formatUtcIcsDate(new Date());
  const dtStart = formatUtcIcsDate(startDate);
  const dtEnd = formatUtcIcsDate(endDate);
  const safeUid = sanitizeParamValue(uid) || `${crypto.randomUUID()}@visitmi.local`;

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//VisitMI//Visitor Management//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:REQUEST",
    "BEGIN:VEVENT",
    `UID:${safeUid}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${escapeIcsText(summary || "Visitor Meeting")}`,
  ];

  if (description) {
    lines.push(`DESCRIPTION:${escapeIcsText(description)}`);
  }
  if (location) {
    lines.push(`LOCATION:${escapeIcsText(location)}`);
  }

  const safeOrganizerEmail = sanitizeEmail(organizerEmail);
  if (safeOrganizerEmail) {
    const safeOrganizerName = sanitizeParamValue(organizerName);
    lines.push(
      safeOrganizerName
        ? `ORGANIZER;CN="${safeOrganizerName}":mailto:${safeOrganizerEmail}`
        : `ORGANIZER:mailto:${safeOrganizerEmail}`,
    );
  }

  const uniqueAttendees = [...new Set(attendees.map(sanitizeEmail).filter(Boolean))];
  for (const email of uniqueAttendees) {
    lines.push(`ATTENDEE;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:${email}`);
  }

  lines.push("STATUS:CONFIRMED", "SEQUENCE:0", "END:VEVENT", "END:VCALENDAR", "");
  return lines.join("\r\n");
};

/**
 * Builds a Nodemailer `.ics` attachment object for calendar invites, or null if invalid.
 */
export const buildCalendarInviteAttachment = (options) => {
  const icsContent = buildCalendarInviteIcs(options);
  if (!icsContent) return null;
  return {
    filename: "visitmi-meeting.ics",
    content: icsContent,
    contentType: "text/calendar; charset=utf-8; method=REQUEST",
  };
};
