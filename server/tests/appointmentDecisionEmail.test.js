import test from "node:test";
import assert from "node:assert/strict";
import { buildAppointmentDecisionCard } from "../services/appointmentDecisionEmail.service.js";

const emailCard = (overrides = {}) => buildAppointmentDecisionCard({
  title: "Visit update",
  subtitle: "Your request was updated",
  status: "NOT APPROVED",
  accent: "red",
  visitor: { full_name: "Taylor Visitor", email: "visitor@example.test", phone: "9000000000" },
  hostName: "Asha Host",
  organizationName: "Synthetic Org",
  appointment: { id: "internal-appointment-uuid", pass_id: null, date_time: null },
  forHost: false,
  approved: false,
  ...overrides,
});

test("decision email does not present internal appointment IDs as visitor pass IDs", () => {
  const rejected = emailCard({
    appointment: { id: "internal-appointment-uuid", pass_id: "LEGACY-REJECTED-PASS", date_time: null },
    approved: false,
  });
  assert.doesNotMatch(rejected, /internal-appointment-uuid|LEGACY-REJECTED-PASS|Visit ID<\/td>/);
  assert.match(rejected, /no visitor pass was issued/i);
});

test("approved decision email includes the appointment's assigned pass ID", () => {
  const approved = emailCard({
    title: "Your visit is approved",
    status: "APPROVED",
    accent: "green",
    appointment: { id: "internal-appointment-uuid", pass_id: "VIS-0123456789ABCDEF", date_time: null },
    approved: true,
  });
  assert.match(approved, /VIS-0123456789ABCDEF/);
  assert.match(approved, /Visit pass ID/i);
  assert.doesNotMatch(approved, /Visitor ID/);
  assert.doesNotMatch(approved, /internal-appointment-uuid/);
});
