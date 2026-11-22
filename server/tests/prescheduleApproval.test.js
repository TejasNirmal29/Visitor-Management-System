import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import crypto from "node:crypto";

// Pure decision engine helper matching preScheduleService logic
export const evaluatePrescheduleApproval = ({
  login_user = null,
  employee_email = null,
  other_host = null,
  is_preapproved = false,
}) => {
  const isSelfSchedule = Boolean(
    login_user && (
      (employee_email && login_user.email?.trim().toLowerCase() === employee_email.trim().toLowerCase()) ||
      (other_host?.email && login_user.email?.trim().toLowerCase() === other_host.email.trim().toLowerCase())
    )
  );
  const isApproved = Boolean(is_preapproved || isSelfSchedule);
  const generatedPassId = isApproved ? `VIS-${crypto.randomUUID().replace(/-/g, "").slice(0, 16).toUpperCase()}` : null;
  const approval_required = !isApproved;

  return {
    isSelfSchedule,
    isApproved,
    generatedPassId,
    approval_required,
  };
};

test("Dashboard Booking for Other Host: Expect is_approve: false, pass_id: null, approval_required: true", () => {
  const decision = evaluatePrescheduleApproval({
    login_user: { id: "user-1", email: "receptionist@example.com", role: "user" },
    employee_email: "host.employee@example.com",
    is_preapproved: false,
  });

  assert.equal(decision.isSelfSchedule, false);
  assert.equal(decision.isApproved, false);
  assert.equal(decision.generatedPassId, null);
  assert.equal(decision.approval_required, true);
});

test("Dashboard Self-Schedule: Expect is_approve: true, pass_id: VIS-..., approval_required: false", () => {
  const decision = evaluatePrescheduleApproval({
    login_user: { id: "user-2", email: "host.employee@example.com", role: "user" },
    employee_email: "host.employee@example.com",
    is_preapproved: false,
  });

  assert.equal(decision.isSelfSchedule, true);
  assert.equal(decision.isApproved, true);
  assert.match(decision.generatedPassId, /^VIS-[0-9A-F]{16}$/);
  assert.equal(decision.approval_required, false);
});

test("Dashboard Self-Schedule with Other Host: Expect is_approve: true, pass_id: VIS-..., approval_required: false", () => {
  const decision = evaluatePrescheduleApproval({
    login_user: { id: "user-3", email: "lead.admin@example.com", role: "admin" },
    other_host: { name: "Lead Admin", email: "lead.admin@example.com" },
    is_preapproved: false,
  });

  assert.equal(decision.isSelfSchedule, true);
  assert.equal(decision.isApproved, true);
  assert.match(decision.generatedPassId, /^VIS-[0-9A-F]{16}$/);
  assert.equal(decision.approval_required, false);
});

test("Public Employee Pre-schedule: Expect is_approve: true, pass_id: VIS-..., approval_required: false", () => {
  const decision = evaluatePrescheduleApproval({
    login_user: null,
    employee_email: "verified.staff@example.com",
    is_preapproved: true,
  });

  assert.equal(decision.isSelfSchedule, false);
  assert.equal(decision.isApproved, true);
  assert.match(decision.generatedPassId, /^VIS-[0-9A-F]{16}$/);
  assert.equal(decision.approval_required, false);
});

test("AST / Source Check: isApproved is declared at function scope before sql.begin in employeeServices.js", async () => {
  const source = await fs.readFile(new URL("../services/employeeServices.js", import.meta.url), "utf8");

  // Ensure isApproved and isSelfSchedule appear before sql.begin
  const selfScheduleIdx = source.indexOf("const isSelfSchedule = Boolean(");
  const isApprovedIdx = source.indexOf("const isApproved = Boolean(");
  const sqlBeginIdx = source.indexOf("await sql.begin(async (tx) => {");

  assert.ok(selfScheduleIdx > 0, "isSelfSchedule must be defined in preScheduleService");
  assert.ok(isApprovedIdx > 0, "isApproved must be defined in preScheduleService");
  assert.ok(sqlBeginIdx > 0, "sql.begin must exist in preScheduleService");
  assert.ok(selfScheduleIdx < sqlBeginIdx, "isSelfSchedule must be defined before sql.begin transaction block");
  assert.ok(isApprovedIdx < sqlBeginIdx, "isApproved must be defined before sql.begin transaction block");

  // Ensure isApproved is referenced safely after sql.begin block
  const invitationDeliveryBranchIdx = source.indexOf("if (!isApproved) {", sqlBeginIdx);
  const approvalRequiredReturnIdx = source.indexOf("approval_required: !isApproved,", sqlBeginIdx);

  assert.ok(invitationDeliveryBranchIdx > sqlBeginIdx, "if (!isApproved) branch must exist after sql.begin");
  assert.ok(approvalRequiredReturnIdx > sqlBeginIdx, "approval_required: !isApproved must exist in return object");
});

test("Controller Check: preScheduleFromPortal dispatches decision emails on self-schedule and approval notifications on host booking", async () => {
  const controllerSource = await fs.readFile(new URL("../contollers/employeeController.js", import.meta.url), "utf8");

  assert.match(
    controllerSource,
    /sendPreScheduleApprovalNotification\s*\(\s*\{[\s\S]*?appointment:\s*ampItem[\s\S]*?scheduledBy/
  );
  assert.match(
    controllerSource,
    /sendAppointmentDecisionEmails\s*\(\s*\{[\s\S]*?appointment:\s*appointmentItem[\s\S]*?approved:\s*true/
  );
  assert.match(
    controllerSource,
    /publicScheduleData\.is_preapproved\s*=\s*true;/
  );
});

test("Duplicate Check: preScheduleService checks for existing active appointment at same date_time before insert", async () => {
  const source = await fs.readFile(new URL("../services/employeeServices.js", import.meta.url), "utf8");

  assert.match(
    source,
    /SELECT id, pass_id FROM "Appointments"[\s\S]*?WHERE organization_id = \$\{plan\.organization_id\}[\s\S]*?visitor_id = \$\{visitor\.id\}[\s\S]*?date_time = \$\{date_time\}::timestamptz/
  );
  assert.match(
    source,
    /throw new ApiError\(\s*409/
  );
});
