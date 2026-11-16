import test from "node:test";
import assert from "node:assert/strict";
import XLSX from "xlsx";
import {
  isLastDayOfMonth,
  getMonthDateRange,
  buildMonthlyVisitorExcelReport,
  buildMonthlyVisitorReportEmail,
  sendMonthlyVisitorReports,
} from "../services/monthlyVisitorReport.service.js";

test("isLastDayOfMonth accurately detects last calendar days in Asia/Kolkata", () => {
  // Regular mid-month dates must return false
  assert.equal(isLastDayOfMonth(new Date("2026-11-16T14:30:00Z")), false);
  assert.equal(isLastDayOfMonth(new Date("2026-01-15T10:00:00Z")), false);

  // 30-day month (November 30) -> true
  assert.equal(isLastDayOfMonth(new Date("2026-11-30T14:30:00Z")), true);

  // 31-day month (December 31) -> true
  assert.equal(isLastDayOfMonth(new Date("2026-12-31T14:30:00Z")), true);
  assert.equal(isLastDayOfMonth(new Date("2026-12-30T14:30:00Z")), false);

  // February non-leap year (2026) -> Feb 28 is last day
  assert.equal(isLastDayOfMonth(new Date("2026-02-28T14:30:00Z")), true);
  assert.equal(isLastDayOfMonth(new Date("2026-02-27T14:30:00Z")), false);

  // February leap year (2024) -> Feb 28 is NOT last day, Feb 29 IS last day
  assert.equal(isLastDayOfMonth(new Date("2024-02-28T14:30:00Z")), false);
  assert.equal(isLastDayOfMonth(new Date("2024-02-29T14:30:00Z")), true);
});

test("getMonthDateRange computes correct boundaries and labels", () => {
  const rangeNov = getMonthDateRange(new Date("2026-11-30T14:30:00Z"));
  assert.equal(rangeNov.year, 2026);
  assert.equal(rangeNov.month, 11);
  assert.equal(rangeNov.monthName, "November");
  assert.equal(rangeNov.monthYearLabel, "November 2026");
  assert.equal(rangeNov.fromDateStr, "2026-11-01");
  assert.equal(rangeNov.toDateStr, "2026-11-30");

  const rangeFebLeap = getMonthDateRange(new Date("2024-02-10T10:00:00Z"));
  assert.equal(rangeFebLeap.fromDateStr, "2024-02-01");
  assert.equal(rangeFebLeap.toDateStr, "2024-02-29");

  const rangeFebNonLeap = getMonthDateRange(new Date("2026-02-10T10:00:00Z"));
  assert.equal(rangeFebNonLeap.fromDateStr, "2026-02-01");
  assert.equal(rangeFebNonLeap.toDateStr, "2026-02-28");
});

test("buildMonthlyVisitorExcelReport creates valid spreadsheet with both sheets", () => {
  const mockSummary = {
    total_appointments: 2,
    completed_visits: 1,
    currently_checked_in: 1,
    total_walk_ins: 1,
    total_preschedule: 1,
    total_approved: 2,
    total_rejected: 0,
    total_pending: 0,
    laptops_registered: 1,
    vehicles_registered: 1,
    passes_issued: 2,
    unique_visitors: 2,
  };

  const mockVisits = [
    {
      appointment_id: "a1",
      pass_id: "PASS-101",
      appointment_date: "10 Nov 2026, 10:00 AM",
      check_in_time: "10 Nov 2026, 10:05 AM",
      check_out_time: "10 Nov 2026, 11:30 AM",
      is_preschedule: false,
      is_approve: true,
      is_rejected: false,
      purpose: "Meeting",
      is_laptop: true,
      laptop_make: "Dell",
      laptop_model: "XPS",
      laptop_serial_no: "SN123",
      is_vehicle: true,
      vehicle_no: "MH12AB1234",
      visitor_name: "John Doe",
      visitor_email: "john@example.com",
      visitor_phone: "9876543210",
      visitor_company: "Acme Corp",
      visitor_position: "Consultant",
      employee_name: "Jane Smith",
      employee_email: "jane@company.com",
      department_name: "Engineering",
      status: "Checked Out",
    },
  ];

  const buffer = buildMonthlyVisitorExcelReport({
    organizationName: "Test Org",
    periodLabel: "1 Nov 2026 – 30 Nov 2026",
    summary: mockSummary,
    visits: mockVisits,
  });

  assert.ok(Buffer.isBuffer(buffer));
  assert.ok(buffer.length > 0);

  // Read the workbook back using xlsx
  const parsed = XLSX.read(buffer, { type: "buffer" });
  assert.deepEqual(parsed.SheetNames, ["Monthly Overview", "Visitor Log"]);

  const overviewRows = XLSX.utils.sheet_to_json(parsed.Sheets["Monthly Overview"]);
  assert.ok(overviewRows.some((r) => r.Property === "Organization" && r.Value === "Test Org"));
  assert.ok(overviewRows.some((r) => r.Property === "Total Visits / Appointments" && Number(r.Value) === 2));

  const logRows = XLSX.utils.sheet_to_json(parsed.Sheets["Visitor Log"]);
  assert.equal(logRows.length, 1);
  assert.equal(logRows[0]["Visitor Name"], "John Doe");
  assert.equal(logRows[0]["Pass ID"], "PASS-101");
  assert.equal(logRows[0]["Host Employee"], "Jane Smith");
  assert.equal(logRows[0]["Type"], "Walk-in");
  assert.equal(logRows[0]["Status"], "Checked Out");
});

test("buildMonthlyVisitorExcelReport handles zero visitors gracefully", () => {
  const emptySummary = {
    total_appointments: 0,
    completed_visits: 0,
    currently_checked_in: 0,
    total_walk_ins: 0,
    total_preschedule: 0,
    total_approved: 0,
    total_rejected: 0,
    total_pending: 0,
    laptops_registered: 0,
    vehicles_registered: 0,
    passes_issued: 0,
    unique_visitors: 0,
  };

  const buffer = buildMonthlyVisitorExcelReport({
    organizationName: "Empty Org",
    periodLabel: "1 Nov 2026 – 30 Nov 2026",
    summary: emptySummary,
    visits: [],
  });

  const parsed = XLSX.read(buffer, { type: "buffer" });
  assert.deepEqual(parsed.SheetNames, ["Monthly Overview", "Visitor Log"]);

  const logRows = XLSX.utils.sheet_to_json(parsed.Sheets["Visitor Log"]);
  assert.equal(logRows.length, 1);
  assert.match(logRows[0]["Status"], /No visitor records found/);
});

test("buildMonthlyVisitorReportEmail contains branded header, KPI counts, and admin details", () => {
  const mockSummary = {
    total_appointments: 45,
    completed_visits: 40,
    currently_checked_in: 2,
    total_walk_ins: 30,
    total_preschedule: 15,
    total_approved: 42,
    total_rejected: 3,
    laptops_registered: 12,
    vehicles_registered: 18,
    passes_issued: 40,
    unique_visitors: 35,
  };

  const html = buildMonthlyVisitorReportEmail({
    adminName: "Rohit Mehra",
    organizationName: "Tanishq",
    monthYearLabel: "November 2026",
    periodLabel: "1 Nov 2026 – 30 Nov 2026",
    summary: mockSummary,
    topDepartments: [{ department_name: "Retail", visit_count: 25 }],
    topHosts: [{ host_name: "Amit Kumar", visit_count: 10 }],
  });

  assert.match(html, /Rohit Mehra/);
  assert.match(html, /Tanishq/);
  assert.match(html, /November 2026/);
  assert.match(html, /45/); // total appointments
  assert.match(html, /Retail/);
  assert.match(html, /Amit Kumar/);
  assert.match(html, /Itemized Visitor Log Attached/);
  assert.match(html, /data-iravya-email-shell="true"/);
});

test("sendMonthlyVisitorReports skips non-last-days when force is false", async () => {
  const result = await sendMonthlyVisitorReports({
    targetDate: new Date("2026-11-16T10:00:00Z"),
    force: false,
  });

  assert.equal(result.skipped, true);
  assert.match(result.reason, /Not the last day/);
});
