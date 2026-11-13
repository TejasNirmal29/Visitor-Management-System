import assert from "node:assert/strict";
import test from "node:test";
import { buildCalendarInviteAttachment, buildCalendarInviteIcs } from "../utils/icsInvite.js";
import {
  collectCandidateCalendarOrganizerIds,
  scheduleEventWithFallback,
} from "../services/employeeServices.js";

test("buildCalendarInviteIcs formats RFC 5545 invite with escaped fields and deduplicated attendees", () => {
  const ics = buildCalendarInviteIcs({
    uid: "appointment-123@visitmi.local",
    summary: "Acme, Inc; Visitor\\Meeting",
    description: "Line 1\nLine 2; Note, Test",
    location: "Acme, HQ - Main Branch",
    startDateTime: "2026-11-15T10:00:00.000Z",
    endDateTime: "2026-11-15T10:30:00.000Z",
    organizerEmail: "Admin@Acme.com\r\n",
    organizerName: "Acme Corp",
    attendees: ["Host@Acme.com", "visitor@example.com", "host@acme.com"],
    now: new Date("2026-11-12T08:00:00.000Z"),
  });

  assert.ok(ics.includes("\r\n"));
  assert.ok(ics.includes("BEGIN:VCALENDAR\r\nVERSION:2.0"));
  assert.ok(ics.includes("METHOD:REQUEST"));
  assert.ok(ics.includes("UID:appointment-123@visitmi.local"));
  assert.ok(ics.includes("DTSTAMP:20261112T080000Z"));
  assert.ok(ics.includes("DTSTART:20261115T100000Z"));
  assert.ok(ics.includes("DTEND:20261115T103000Z"));
  assert.ok(ics.includes("SUMMARY:Acme\\, Inc\\; Visitor\\\\Meeting"));
  assert.ok(ics.includes("DESCRIPTION:Line 1\\nLine 2\\; Note\\, Test"));
  assert.ok(ics.includes("LOCATION:Acme\\, HQ - Main Branch"));
  assert.ok(ics.includes('ORGANIZER;CN="Acme Corp":mailto:admin@acme.com'));

  const hostMatches = ics.match(/ATTENDEE;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:host@acme\.com/g) || [];
  assert.equal(hostMatches.length, 1);
  assert.ok(ics.includes("ATTENDEE;ROLE=REQ-PARTICIPANT;PARTSTAT=NEEDS-ACTION;RSVP=TRUE:mailto:visitor@example.com"));
});

test("buildCalendarInviteIcs and buildCalendarInviteAttachment return null for invalid start dates", () => {
  assert.equal(buildCalendarInviteIcs({ summary: "Invalid", startDateTime: "not-a-date" }), null);
  assert.equal(buildCalendarInviteAttachment({ summary: "Invalid", startDateTime: "" }), null);

  const attachment = buildCalendarInviteAttachment({
    summary: "Visit",
    startDateTime: "2026-11-15T10:00:00.000Z",
    attendees: ["visitor@example.com"],
  });
  assert.equal(attachment?.filename, "visitmi-meeting.ics");
  assert.equal(attachment?.contentType, "text/calendar; charset=utf-8; method=REQUEST");
  assert.match(attachment?.content || "", /BEGIN:VEVENT/);
});

test("collectCandidateCalendarOrganizerIds prioritizes preferred users and deduplicates", () => {
  const ordered = collectCandidateCalendarOrganizerIds({
    preferredUserIds: [null, "host-1", "creator-2", undefined],
    orgAdminIds: ["creator-2", "admin-3", "host-1"],
  });
  assert.deepEqual(ordered, ["host-1", "creator-2", "admin-3"]);
});

test("scheduleEventWithFallback falls back to next connected organizer when primary fails", async () => {
  const attempted = [];
  const result = await scheduleEventWithFallback({
    event: { summary: "Meeting" },
    organizationId: "org-1",
    preferredUserIds: ["host-1", "creator-2"],
    findOrganizers: async () => ["host-1", "admin-3"],
    createCalendarEvent: async (_event, organizerUserId) => {
      attempted.push(organizerUserId);
      if (organizerUserId === "host-1") {
        throw new Error("Revoked token");
      }
    },
  });

  assert.deepEqual(attempted, ["host-1", "admin-3"]);
  assert.equal(result.scheduled, true);
  assert.equal(result.organizerUserId, "admin-3");
  assert.equal(result.lastError, null);
});

test("scheduleEventWithFallback returns failure details when no organizer succeeds", async () => {
  const result = await scheduleEventWithFallback({
    event: { summary: "Meeting" },
    organizationId: "org-1",
    preferredUserIds: ["host-1"],
    findOrganizers: async () => [],
    createCalendarEvent: async () => {
      throw new Error("Should not run");
    },
  });

  assert.equal(result.scheduled, false);
  assert.equal(result.organizerUserId, null);
  assert.equal(result.lastError, null);
});
