import { expect, test, type Page, type Route } from "@playwright/test";

const organizationId = "41000000-0000-4000-8000-000000000001";
const departmentId = "41000000-0000-4000-8000-000000000071";
const branchId = "41000000-0000-4000-8000-000000000061";
const hostId = "41000000-0000-4000-8000-000000000021";
const appointmentId = "41000000-0000-4000-8000-000000000051";
const previewOrigin = `http://127.0.0.1:${process.env.PLAYWRIGHT_PORT ?? 4174}`;
const host = {
  employee_id: hostId,
  first_name: "Asha",
  last_name: "Host",
  email: "asha@example.com",
  position: "Operations",
  department_id: null,
  department_name: "Admin",
};
const admin = {
  id: "41000000-0000-4000-8000-000000000011",
  first_name: "Test",
  last_name: "Admin",
  email: "admin@example.com",
  phone: "9000000000",
  role: "admin",
  organization_id: organizationId,
  slug: "example-org",
  features: { pre_schedule_check_in: true, smart_reports: true },
};

const syntheticAppointment = (overrides: Record<string, unknown> = {}) => ({
  appointment_id: appointmentId,
  appointment_created_at: new Date().toISOString(),
  check_in: new Date().toISOString(),
  check_out: null as string | null,
  date_time: new Date().toISOString(),
  is_preschedule: false,
  is_approve: true,
  is_rejected: false,
  pass_id: "VIS-100",
  organization_name: "Synthetic Organization",
  employee_id: hostId,
  employee_position: "Operations",
  department: "Admin",
  employee_first_name: "Asha",
  employee_last_name: "Host",
  employee_email: host.email,
  employee_phone: "9000000001",
  visitor_id: "41000000-0000-4000-8000-000000000041",
  visitor_position: "Guest",
  company: "Synthetic Co",
  is_laptop: false,
  laptop_make: null,
  laptop_model: null,
  laptop_serial_no: null,
  is_vehicle: false,
  vehicle_no: null,
  visitor_first_name: "Taylor",
  visitor_last_name: "Visitor",
  visitor_email: "visitor@example.com",
  visitor_phone: "9000000002",
  visitor_img: "",
  ...overrides,
});

const json = async (route: Route, data: unknown, status = 200) =>
  route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify({ success: status < 400, data, message: "Synthetic E2E response" }),
  });

async function installApiMocks(page: Page, signedInUser = admin) {
  const externalRequests: string[] = [];
  const calls: Array<{ method: string; pathname: string; headers: Record<string, string> }> = [];
  let authenticated = false;
  let currentAppointment = syntheticAppointment();
  let failNextAppointmentRequest = false;

  // Any attempted browser request outside the local preview host is blocked.
  // This prevents accidental Google OAuth, SMTP-backed service, or other live calls.
  await page.route("**/*", async (route) => {
    const requestUrl = new URL(route.request().url());
    if (requestUrl.origin !== previewOrigin) {
      externalRequests.push(requestUrl.origin);
      await route.abort();
      return;
    }
    if (requestUrl.pathname.startsWith("/socket.io")) {
      await route.abort();
      return;
    }
    await route.continue();
  });

  // All application API responses are local deterministic fixtures, including
  // OTP send/verify. No SMTP or OAuth account is configured.
  await page.route("**/api/v1/**", async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    calls.push({ method: request.method(), pathname: url.pathname, headers: request.headers() });

    if (/^\/api\/v1\/receptionist\/(?:visitors|appointments)\/[^/]+\/otp\/send$/.test(url.pathname) && request.method() === "POST") {
      await json(route, { sent: true });
      return;
    }
    if (/^\/api\/v1\/receptionist\/(?:visitors|appointments)\/[^/]+\/otp\/verify$/.test(url.pathname) && request.method() === "POST") {
      await json(route, { otpVerified: true });
      return;
    }
    if (/^\/api\/v1\/receptionist\/appointments\/[^/]+\/check-in$/.test(url.pathname) && request.method() === "POST") {
      await json(route, { appointment_id: url.pathname.split("/").at(-2), pass_id: "VIS-PRESCHEDULE-1" });
      return;
    }

    if (url.pathname === "/api/v1/auth/me") {
      await json(route, authenticated ? signedInUser : null, authenticated ? 200 : 401);
      return;
    }
    if (url.pathname === "/api/v1/auth/signin") {
      authenticated = true;
      await json(route, signedInUser);
      return;
    }
    if (url.pathname === "/api/v1/admin/my-organization" && request.method() === "GET") {
      await json(route, {
        id: organizationId, name: "Synthetic Organization", slug: "example-org", email: "org@example.invalid",
        phone: "9876543210", address: "Road", city: "Pune", state: "Maharashtra", country: "India",
        pincode: "411001", gstin: "", plan_id: "41000000-0000-4000-8000-000000000031",
        features: { pre_schedule_check_in: true }, links: [],
      });
      return;
    }
    if (url.pathname === "/api/v1/auth/change-password" && request.method() === "POST") {
      const body = request.postDataJSON() as { old_pass: string; new_pass: string };
      if (body.old_pass !== "CurrentPass1!") {
        await route.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ message: "Old password is incorrect" }) });
        return;
      }
      if (body.new_pass === body.old_pass) {
        await route.fulfill({ status: 400, contentType: "application/json", body: JSON.stringify({ message: "New password must be different from your current password" }) });
        return;
      }
      await json(route, {}, 200);
      return;
    }
    if (url.pathname === "/api/v1/admin/employee") {
      await json(route, [host]);
      return;
    }
    if (url.pathname === "/api/v1/admin/add" && request.method() === "POST") {
      await json(route, { user_: { id: "41000000-0000-4000-8000-000000000099" }, emp: {} }, 201);
      return;
    }
    if (url.pathname === "/api/v1/employee/google-calendar-status") {
      await json(route, { google_calendar_connected: false });
      return;
    }
    if (url.pathname.endsWith("/is-approve/" + appointmentId)) {
      if (request.method() === "GET") {
        await route.fulfill({
          status: 200,
          contentType: "text/html",
          body: `<!doctype html><title>Confirm approve</title><main><h1>Confirm approve</h1><form method="post" action="/api/v1/employee/is-approve/${appointmentId}"><input type="hidden" name="is_approve" value="true"><input type="hidden" name="token" value="synthetic-one-time-token"><button type="submit">Confirm approve</button></form></main>`,
        });
        return;
      }
      const submitted = new URLSearchParams(request.postData() ?? "");
      expect(submitted.get("token")).toBe("synthetic-one-time-token");
      expect(submitted.get("is_approve")).toBe("true");
      await route.fulfill({
        status: 200,
        contentType: "text/html",
        body: "<!doctype html><title>Appointment approved</title><h1>Appointment approved</h1>",
      });
      return;
    }
    if (url.pathname === "/api/v1/appointments/appointments") {
      if (failNextAppointmentRequest && url.searchParams.get("type") === "past") {
        failNextAppointmentRequest = false;
        await route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({ message: "Synthetic service unavailable" }),
        });
        return;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: [currentAppointment],
          pagination: { total: 1, page: 1, limit: 10, totalPages: 1, hasNextPage: false, hasPrevPage: false },
        }),
      });
      return;
    }
    if (url.pathname === `/api/v1/appointments/appointments/${appointmentId}` && request.method() === "GET") {
      await json(route, currentAppointment);
      return;
    }
    if (url.pathname === `/api/v1/receptionist/set-pass/${appointmentId}` && request.method() === "PUT") {
      if (currentAppointment.pass_id?.trim()) {
        await route.fulfill({
          status: 409,
          contentType: "application/json",
          body: JSON.stringify({ success: false, message: "This appointment already has a pass ID. Refresh the appointment list." }),
        });
        return;
      }
      const body = request.postDataJSON() as { pass_id: string };
      currentAppointment = { ...currentAppointment, pass_id: body.pass_id.trim() };
      await json(route, currentAppointment);
      return;
    }
    if (url.pathname === `/api/v1/receptionist/check-out/${appointmentId}`) {
      currentAppointment = { ...currentAppointment, check_out: new Date().toISOString() };
      await json(route, { appointment_id: appointmentId });
      return;
    }
    if (url.pathname === `/api/v1/receptionist/is-approve/${appointmentId}` && request.method() === "PUT") {
      const body = request.postDataJSON() as { is_approve: boolean };
      currentAppointment = {
        ...currentAppointment,
        is_approve: body.is_approve,
        is_rejected: !body.is_approve,
      };
      await json(route, { appointment_id: appointmentId });
      return;
    }

    // OTP, preschedule, and check-in calls are served by deterministic local
    // fixtures only. This exercises browser form behavior without real mail.
    await json(route, []);
  });

  await page.route("**/api/v1/visitors/admin/departments", async (route) => json(route, [
    {
      id: departmentId,
      name: "Engineering",
      organization_id: organizationId,
    },
  ]));
  await page.route("**/api/v1/admin/branches", async (route) => json(route, {
    branches: [{
      id: branchId,
      organization_id: organizationId,
      name: "Synthetic Branch",
      address: null,
      city: "Pune",
      state: "Maharashtra",
      country: "India",
      pincode: null,
      is_active: true,
      gates: [],
      members: [],
    }],
  }));
  await page.route((url) => url.pathname === "/api/v1/visitors/public/branches/example-org", async (route) => json(route, [{
    id: branchId,
    name: "Synthetic Branch",
    is_active: true,
    gates: [],
  }]));
  await page.route("**/api/v1/visitors/public/branches/example-org/hosts**", async (route) => json(route, [{
    employee_id: hostId,
    first_name: host.first_name,
    last_name: host.last_name,
    email: host.email,
    phone: "9000000001",
    position: host.position,
    department_id: null,
    department_name: "Admin",
  }]));

  return {
    calls,
    externalRequests,
    failNextPastAppointmentsRequest: () => { failNextAppointmentRequest = true; },
    setAppointmentPassId: (passId: string) => { currentAppointment = { ...currentAppointment, pass_id: passId }; },
    setAppointmentStatus: (isApprove: boolean, isRejected: boolean) => {
      currentAppointment = { ...currentAppointment, is_approve: isApprove, is_rejected: isRejected };
    },
  };
}

const pendingAppointmentId = "41000000-0000-4000-8000-000000000052";

async function installPendingAppointment(
  page: Page,
  onDecision: (isApprove: boolean) => Promise<number> | number = () => 200,
) {
  const decisions: boolean[] = [];
  let appointment = syntheticAppointment({
    appointment_id: pendingAppointmentId,
    is_approve: false,
    is_rejected: false,
    pass_id: null,
  });

  await page.route("**/api/v1/appointments/appointments**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        success: true,
        data: [appointment],
        pagination: { total: 1, page: 1, limit: 10, totalPages: 1, hasNextPage: false, hasPrevPage: false },
      }),
    });
  });

  await page.route(`**/api/v1/receptionist/is-approve/${pendingAppointmentId}`, async (route) => {
    const body = route.request().postDataJSON() as { is_approve: boolean };
    decisions.push(body.is_approve);
    const status = await onDecision(body.is_approve);
    if (status < 400) {
      appointment = {
        ...appointment,
        is_approve: body.is_approve,
        is_rejected: !body.is_approve,
        pass_id: body.is_approve ? appointment.pass_id || "VIS-SYNTHETIC-GENERATED" : appointment.pass_id,
      };
    }
    await route.fulfill({
      status,
      contentType: "application/json",
      body: JSON.stringify(status < 400
        ? { success: true, data: { appointment_id: pendingAppointmentId } }
        : { success: false, message: "Synthetic decision failure" }),
    });
  });

  return { decisions };
}

async function signInAsAdmin(page: Page, signedInUser = admin, homePath = "/org$") {
  await page.goto("/");
  await page.getByLabel("Email").fill(signedInUser.email);
  await page.getByLabel("Password").fill("synthetic-only-password");
  const signInResponse = page.waitForResponse((response) =>
    new URL(response.url()).pathname === "/api/v1/auth/signin",
  );
  await page.getByRole("button", { name: "Sign In" }).click();
  const response = await signInResponse;
  expect(response.status(), `sign-in fixture status; body=${await response.text()}`).toBe(200);
  await expect(page).toHaveURL(new RegExp(homePath));
}

test("authentication reaches the organization portal using only synthetic API fixtures", async ({ page }) => {
  const { externalRequests } = await installApiMocks(page);
  await signInAsAdmin(page);
  const dashboardCards = page.locator("main").getByRole("link");
  await expect(dashboardCards.getByText("Visitors")).toBeVisible();
  await expect(dashboardCards.getByText("Check In")).toBeVisible();
  await expect(dashboardCards.getByText("Analytics")).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Workspace navigation" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Open navigation menu" })).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("complementary", { name: "Workspace navigation" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Open navigation menu" })).toHaveCount(0);
  expect(externalRequests).toEqual([]);
});

test("Times New Roman is inherited by page controls and Radix dialogs on desktop and mobile", async ({ page }) => {
  await installApiMocks(page);
  await signInAsAdmin(page);
  await page.goto("/org/visitors");
  const checkoutTrigger = page.getByRole("button", { name: "Check Out" });
  await expect(checkoutTrigger).toBeVisible();

  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const pageFonts = await page.evaluate(() =>
      [document.body, document.querySelector("h1"), document.querySelector("button"), document.querySelector("input")]
        .filter((element): element is HTMLElement => element instanceof HTMLElement)
        .map((element) => getComputedStyle(element).fontFamily),
    );
    expect(pageFonts.length).toBeGreaterThanOrEqual(3);
    expect(pageFonts.every((font) => font.includes("Times New Roman"))).toBe(true);
  }

  await checkoutTrigger.click();
  const dialogFonts = await page.getByRole("dialog").evaluate((dialog) => [
    getComputedStyle(dialog).fontFamily,
    getComputedStyle(dialog.querySelector("button")!).fontFamily,
  ]);
  expect(dialogFonts.every((font) => font.includes("Times New Roman"))).toBe(true);
});

test("appointment approval confirmation submits its one-time token", async ({ page }) => {
  const { calls, externalRequests } = await installApiMocks(page);
  await page.goto(`/api/v1/employee/is-approve/${appointmentId}?token=synthetic-one-time-token&decision=approve`);
  await page.getByRole("button", { name: "Confirm approve" }).click();
  await expect(page.getByRole("heading", { name: "Appointment approved" })).toBeVisible();
  expect(calls.some((call) => call.method === "POST" && call.pathname === `/api/v1/employee/is-approve/${appointmentId}`)).toBe(true);
  expect(externalRequests).toEqual([]);
});

test("pre-schedule workflow selects a host and schedules a synthetic visit", async ({ page }) => {
  const { calls, externalRequests } = await installApiMocks(page);
  await signInAsAdmin(page);
  await page.goto("/org/check-in");
  await page.getByRole("tab", { name: "Prescheduled Visitor" }).click();
  await page.getByRole("button", { name: "Create a future appointment" }).click();
  await expect(page.getByText("Select the visit date, time, branch, and gate.")).toBeVisible();
  await page.getByRole("button", { name: "Select visit date" }).click();
  await page.locator('[role="grid"] button:not([disabled])').nth(1).click();
  await page.getByText("Select time").click();
  await page.getByRole("option", { name: "09:00 AM" }).click();
  await page.getByRole("combobox", { name: "Search and select a host" }).click();
  await page.getByPlaceholder("Search by name, email, or phone…").fill("Asha");
  const hostOption = page.getByRole("option", { name: /Asha Host/ });
  await expect(hostOption).toBeVisible();
  await hostOption.click();
  await page.getByLabel("First Name").fill("Taylor");
  await page.getByLabel("Last Name").fill("Visitor");
  await page.getByLabel("Phone Number").fill("9000000002");
  await page.getByRole("textbox", { name: "Email *" }).fill("visitor@example.com");
  await page.getByLabel("Company").fill("Synthetic Co");
  await page.getByLabel("Position").fill("Guest");
  await page.getByRole("button", { name: "Schedule Visit" }).click();
  await expect.poll(() => calls.filter((call) => call.pathname === "/api/v1/employee/preschedule/portal/example-org").length).toBe(1);
  expect(externalRequests).toEqual([]);
});

test("visitor check-in form verifies email and creates an appointment", async ({ page }) => {
  const { calls, externalRequests } = await installApiMocks(page);
  await page.route("**/api/v1/visitors/verify-otp", (route) => json(route, {
    existingVisitor: {
      first_name: "Taylor",
      last_name: "Visitor",
      phone: "9000000002",
      position: "Guest",
      company: "Synthetic Co",
      is_laptop: false,
      laptop_make: null,
      laptop_model: null,
      laptop_serial_no: null,
      is_vehicle: false,
      vehicle_no: null,
    },
  }));
  await signInAsAdmin(page);
  await page.goto("/org/check-in");
  const retakeButton = page.getByRole("button", { name: "Retake Photo" });
  await expect(retakeButton).toBeVisible();
  await retakeButton.click();
  await page.getByLabel("Choose a visitor photo").setInputFiles({
    name: "synthetic-visitor.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2Q==", "base64"),
  });
  await page.getByRole("button", { name: "Use this photo" }).click();
  await page.getByRole("combobox", { name: "Search and select a host" }).click();
  await page.getByPlaceholder("Search by name, email, or phone…").fill("Asha");
  await page.getByRole("option", { name: /Asha Host/ }).click();
  await page.getByLabel("Email Address").fill("visitor@example.com");
  await page.getByPlaceholder("Meeting with local clients").fill("Visit about a synthetic project");
  const createAppointment = page.getByRole("button", { name: "Create Appointment" });
  await expect(createAppointment).toBeDisabled();
  await page.getByRole("button", { name: "Verify Email" }).click();
  for (let index = 0; index < 6; index += 1) {
    await page.locator(`#otp-${index}`).fill(String(index + 1));
  }
  await page.getByRole("button", { name: "Verify", exact: true }).click();
  await expect(page.getByText(/Saved visitor details filled in/)).toBeVisible();
  await expect(page.getByLabel("First Name")).toHaveValue("Taylor");
  await expect(page.getByLabel("Last Name")).toHaveValue("Visitor");
  await expect(page.getByLabel("Company Name")).toHaveValue("Synthetic Co");
  await page.locator("#walkin-platform-terms-checkbox").check();
  await createAppointment.evaluate((button) => {
    (button as HTMLButtonElement).click();
    (button as HTMLButtonElement).click();
  });
  await expect.poll(() => calls.filter((call) => call.pathname.startsWith("/api/v1/visitors/check-in/")).length).toBe(1);
  expect(externalRequests).toEqual([]);
});

test("receptionist returning visitor search keeps shared-phone matches separate and requires profile confirmation plus OTP/photo", async ({ page }) => {
  const { externalRequests } = await installApiMocks(page);
  let visitorSearchRequested = false;
  const returningMatches = [
    { visitor_id: "41000000-0000-4000-8000-000000000041", first_name: "Taylor", last_name: "Visitor", phone_masked: "••••••0002", company: "Synthetic Co", position: "Guest", photo: null, last_visit_at: new Date().toISOString(), last_appointment_status: "checked_out" },
    { visitor_id: "41000000-0000-4000-8000-000000000042", first_name: "Jordan", last_name: "Visitor", phone_masked: "••••••0002", company: "Other Co", position: null, photo: null, last_visit_at: null, last_appointment_status: "no_visits" },
  ];
  await page.route("**/api/v1/receptionist/visitors/search**", (route) => {
    visitorSearchRequested = true;
    return json(route, {
      data: returningMatches,
      pagination: { total: 2, page: 1, limit: 10, totalPages: 1 },
    });
  });
  await signInAsAdmin(page);
  await page.goto("/org/check-in");
  await page.getByRole("tab", { name: "Returning Visitor" }).click();
  await page.getByLabel("Search by visitor name, phone, or visitor ID").fill("9000000002");
  await page.getByRole("button", { name: "Search", exact: true }).click();
  await expect(page.getByRole("button", { name: /Taylor Visitor/ })).toBeVisible();
  await expect(page.getByRole("button", { name: /Jordan Visitor/ })).toBeVisible();
  await page.getByRole("button", { name: /Taylor Visitor/ }).click();
  await expect(page.getByText("Phone ••••••0002")).toBeVisible();
  await page.getByLabel(/I confirm the visitor in front of me/).check();
  await page.getByRole("button", { name: "Send verification code" }).click();
  await expect(page.getByText("A code was sent to the saved email address. The address is not shown here.")).toBeVisible();
  for (let index = 0; index < 6; index += 1) await page.locator(`#otp-${index}`).fill(String(index + 1));
  await page.getByRole("button", { name: "Verify", exact: true }).click();
  await expect(page.getByRole("status").filter({ hasText: "Visitor email verified." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Complete check-in" })).toBeDisabled();
  expect(visitorSearchRequested).toBe(true);
  expect(externalRequests).toEqual([]);
});

test("approved prescheduled visitor check-in uses existing appointment, OTP, photo and an idempotency key", async ({ page }) => {
  const { calls, externalRequests } = await installApiMocks(page);
  const prescheduled = {
    appointment_id: appointmentId,
    visitor_id: "41000000-0000-4000-8000-000000000041",
    date_time: new Date().toISOString(),
    is_approve: true,
    is_rejected: false,
    pass_id: "VIS-PRESCHEDULE-1",
    status: "approved",
    check_in_eligible: true,
    visitor_first_name: "Taylor",
    visitor_last_name: "Visitor",
    visitor_phone_masked: "••••••0002",
    visitor_photo: null,
    company: "Synthetic Co",
  };
  await page.route("**/api/v1/receptionist/appointments/lookup**", (route) => json(route, prescheduled));
  await signInAsAdmin(page);
  await page.goto("/org/check-in");
  await page.getByRole("tab", { name: "Prescheduled Visitor" }).click();
  await page.getByLabel("Visit pass ID").fill("VIS-PRESCHEDULE-1");
  await page.getByRole("button", { name: "Find appointment" }).click();
  await expect(page.getByText(/Pass VIS-PRESCHEDULE-1/)).toBeVisible();
  await page.getByLabel(/I confirm the visitor in front of me/).check();
  await page.getByRole("button", { name: "Send verification code" }).click();
  await expect(page.getByText("A code was sent to the saved email address. The address is not shown here.")).toBeVisible();
  for (let index = 0; index < 6; index += 1) await page.locator(`#otp-${index}`).fill(String(index + 1));
  await page.getByRole("button", { name: "Verify" }).click();
  await page.getByLabel("Choose a visitor photo").setInputFiles({
    name: "synthetic-arrival.jpg", mimeType: "image/jpeg", buffer: Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2Q==", "base64"),
  });
  await page.getByRole("button", { name: "Use this photo" }).click();
  await page.locator("#receptionist-platform-terms-checkbox").check();
  await page.getByRole("button", { name: "Complete check-in" }).click();
  await expect(page.getByText("Prescheduled visitor checked in.")).toBeVisible();
  const submission = calls.find((call) => call.pathname === `/api/v1/receptionist/appointments/${appointmentId}/check-in`);
  expect(submission?.method).toBe("POST");
  expect(submission?.headers["idempotency-key"]).toMatch(/^[0-9a-f-]{36}$/i);
  expect(calls.some((call) => call.pathname === "/api/v1/employee/preschedule/portal/example-org")).toBe(false);
  expect(externalRequests).toEqual([]);
});

test("public returning visitor confirms the verified profile and skips repeated company entry", async ({ page }) => {
  const { externalRequests } = await installApiMocks(page);
  let submittedProfileUpdate: string | null = null;
  let checkInRequestCount = 0;
  await page.route("**/api/v1/appointments/check-slug/example-org", async (route) => json(route, {
    exists: true,
    organization: { id: organizationId, name: "Synthetic Organization", slug: "example-org", is_active: true },
  }));
  await page.route("**/api/v1/visitors/verify-otp", async (route) => json(route, {
    otpVerified: true,
    existingVisitor: {
      first_name: "Taylor", last_name: "Visitor", phone: "9000000002", position: "Guest", company: "Synthetic Co",
      is_laptop: true, laptop_make: "Old laptop", laptop_model: "Old model", laptop_serial_no: "OLD-123",
      is_vehicle: true, vehicle_no: "OLD-PLATE",
    },
  }));
  await page.route("**/api/v1/visitors/check-in/example-org", async (route) => {
    checkInRequestCount += 1;
    submittedProfileUpdate = route.request().postDataBuffer()?.toString("utf8").match(/name="update_visitor_profile"\r?\n\r?\n([^\r\n]+)/)?.[1] ?? null;
    await json(route, { visitor_profile_updated: false, appointment: [], visitor: [] });
  });

  await page.goto("/visitor-check-in/example-org");
  await page.getByRole("button", { name: "Start Check-In" }).click();
  await page.getByLabel("Choose a visitor photo").setInputFiles({
    name: "synthetic-returning-visitor.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2Q==", "base64"),
  });
  await page.getByRole("button", { name: "Use this photo" }).click();
  await page.getByRole("button", { name: /I’ve visited before/ }).click();
  await page.getByRole("combobox", { name: "Search and select a host" }).click();
  await page.getByPlaceholder("Search by name, email, or phone…").fill("Asha");
  await page.getByRole("option", { name: /Asha Host/ }).click();
  await page.getByLabel(/Purpose of visit/i).fill("Client Meeting");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Email Address").fill("visitor@example.com");
  await page.getByRole("button", { name: "Verify", exact: true }).click();
  for (let index = 0; index < 6; index += 1) await page.locator(`#otp-${index}`).fill(String(index + 1));
  await page.getByRole("button", { name: "Verify", exact: true }).click();

  await expect(page.getByText("We found a matching visitor profile")).toBeVisible();
  await expect(page.getByText(/Old laptop|OLD-PLATE/)).toHaveCount(0);
  await page.getByLabel("This is my saved visitor profile.").check();
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Your visitor details" })).toBeVisible();
  await expect(page.getByLabel("First Name")).toHaveValue("Taylor");
  await expect(page.getByLabel("Company Name")).toHaveValue("Synthetic Co");
  await page.getByRole("button", { name: "Continue" }).click();
  await expect(page.getByRole("heading", { name: "Additional Details" })).toBeVisible();
  await page.locator("#visitor-platform-terms-checkbox").check();
  await page.getByRole("button", { name: "Complete check-in" }).evaluate((button) => {
    (button as HTMLButtonElement).click();
    (button as HTMLButtonElement).click();
  });
  await expect(page.getByText("Check-in request submitted")).toBeVisible();
  await expect.poll(() => checkInRequestCount).toBe(1);
  expect(submittedProfileUpdate).toBe("false");
  expect(externalRequests).toEqual([]);
});

test("approved appointment can be checked out from appointment management", async ({ page }) => {
  const { calls, externalRequests } = await installApiMocks(page);
  await signInAsAdmin(page);
  await page.goto("/org/visitors");
  const checkoutButton = page.getByRole("button", { name: "Check Out" });
  await checkoutButton.click();
  const dialog = page.getByRole("dialog").filter({ hasText: "Confirm that Taylor Visitor has left the premises." });
  await expect(dialog).toContainText("Confirm that Taylor Visitor has left the premises.");
  await expect(dialog).toHaveAttribute("aria-labelledby");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
  await expect(checkoutButton).toBeFocused();

  await checkoutButton.click();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  await expect(dialog).toBeHidden();
  await expect(checkoutButton).toBeFocused();

  await checkoutButton.click();
  await dialog.getByRole("button", { name: "Check out visitor" }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => calls.filter((call) => call.pathname === `/api/v1/receptionist/check-out/${appointmentId}`).length).toBe(1);
  await expect(page.getByText("Taylor Visitor has been checked out.")).toBeVisible();
  await expect(page.getByRole("region", { name: "Appointment results" })).toBeFocused();
  await expect(page.getByRole("button", { name: "Check out Taylor Visitor" })).toHaveCount(0);
  expect(externalRequests).toEqual([]);
});

test("approved appointment pass shows visitor mobile, email and host details", async ({ page }) => {
  await installApiMocks(page);
  await signInAsAdmin(page);
  await page.goto("/org/visitors");
  await page.getByRole("button", { name: "View" }).click();

  await expect(page.getByRole("button", { name: "Print visitor pass" })).toBeVisible();
  const visitorCard = page.locator(".visitor-pass-card");
  await expect(visitorCard).toContainText("Taylor Visitor");
  await expect(visitorCard).toContainText("VIS-100");
  await expect(visitorCard).toContainText("9000000002");
  await expect(visitorCard).toContainText("visitor@example.com");
  await expect(visitorCard).toContainText("Asha Host");
  await expect(visitorCard).toContainText("Synthetic Organization");
});

test("rejected appointments cannot receive or print a visitor pass card", async ({ page }) => {
  const { setAppointmentStatus } = await installApiMocks(page);
  setAppointmentStatus(false, true);
  await signInAsAdmin(page);
  await page.goto("/org/visitors");
  await page.getByRole("button", { name: "View" }).click();
  await expect(page.getByRole("heading", { name: "Appointment Details" })).toBeVisible();

  await expect(page.getByText("This appointment was rejected. No visitor pass can be issued.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Assign pass ID" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Print visitor pass" })).toHaveCount(0);
  await expect(page.locator(".visitor-pass-card")).toHaveCount(0);
});

test("stale visit pass dialog closes when the appointment already has a pass ID", async ({ page }) => {
  const { setAppointmentPassId } = await installApiMocks(page);
  setAppointmentPassId("");
  await signInAsAdmin(page);
  await page.goto("/org/visitors");

  await page.getByRole("button", { name: "View" }).click();
  await expect(page.getByRole("heading", { name: "Appointment Details" })).toBeVisible();
  await page.getByRole("button", { name: "Assign pass ID" }).click();
  const dialog = page.getByRole("dialog").filter({ hasText: "Assign a visit pass ID" });
  await expect(dialog).toBeVisible();

  // Simulate another receptionist assigning the ID after this table was loaded.
  setAppointmentPassId("VIS-REMOTE-52");
  await dialog.getByLabel("Visit pass ID").fill("VIS-LOCAL-52");
  await dialog.getByRole("button", { name: "Assign pass ID" }).click();

  await expect(dialog).toBeHidden();
  await expect(page.getByText("VIS-REMOTE-52", { exact: true }).first()).toBeVisible();
  await expect(page.locator('[data-sonner-toast]').filter({ hasText: "already has a pass ID" })).toHaveCount(1);
});

test("assignment dialog is not opened when refresh finds an existing visit pass ID", async ({ page }) => {
  const { setAppointmentPassId } = await installApiMocks(page);
  setAppointmentPassId("");
  await signInAsAdmin(page);
  await page.goto("/org/visitors");
  await expect(page.getByText("Not set", { exact: true })).toBeVisible();

  // The loaded row is stale; the authoritative list has since been updated.
  setAppointmentPassId("VIS-REMOTE-52");
  await page.getByRole("button", { name: "View" }).click();
  await expect(page.getByRole("heading", { name: "Appointment Details" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Assign a visit pass ID" })).toHaveCount(0);
  await expect(page.getByText("VIS-REMOTE-52", { exact: true }).first()).toBeVisible();
});

test("assigning a visit pass ID refreshes Manage Appointments exactly once", async ({ page }) => {
  const { setAppointmentPassId } = await installApiMocks(page);
  setAppointmentPassId("");
  await signInAsAdmin(page);
  await page.goto("/org/visitors");

  await page.getByRole("button", { name: "View" }).click();
  await expect(page.getByRole("heading", { name: "Appointment Details" })).toBeVisible();
  await page.getByRole("button", { name: "Assign pass ID" }).click();
  const dialog = page.getByRole("dialog").filter({ hasText: "Assign a visit pass ID" });
  await dialog.getByLabel("Visit pass ID").fill("VIS-LOCAL-52");
  await dialog.getByRole("button", { name: "Assign pass ID" }).click();

  await expect(dialog).toBeHidden();
  await expect(page.getByText("Visit pass ID: VIS-LOCAL-52", { exact: true })).toBeVisible();
  await expect(page.locator('[data-sonner-toast]').filter({ hasText: "Visit pass ID assigned." })).toHaveCount(1);
});

test("checkout failure gives visible recovery feedback", async ({ page }) => {
  await installApiMocks(page);
  await page.route(`**/api/v1/receptionist/check-out/${appointmentId}`, (route) =>
    route.fulfill({ status: 500, contentType: "application/json", body: JSON.stringify({ message: "Synthetic checkout failure" }) }),
  );
  await signInAsAdmin(page);
  await page.goto("/org/visitors");
  await page.getByRole("button", { name: "Check Out" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Check out visitor" }).click();
  await expect(page.getByText("Could not check out this visitor. Refresh the list and try again.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Check out Taylor Visitor" })).toBeFocused();
});

test("approval confirmation succeeds and updates the appointment status", async ({ page }) => {
  const { externalRequests } = await installApiMocks(page);
  const { decisions } = await installPendingAppointment(page);
  await signInAsAdmin(page);
  await page.goto("/org/visitors");
  await page.getByRole("button", { name: `Approve appointment for Taylor Visitor` }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("This will approve Taylor Visitor’s visit request.");
  await dialog.getByRole("button", { name: "Approve appointment" }).click();
  await expect(page.getByText("Appointment approved.")).toBeVisible();
  await expect(page.locator('[data-sonner-toast]').filter({ hasText: "Appointment approved." })).toHaveCount(1);
  await expect(page.getByText("Approved", { exact: true })).toBeVisible();
  await expect(page.getByLabel("Visit pass ID VIS-SYNTHETIC-GENERATED")).toBeVisible();
  expect(decisions).toEqual([true]);
  expect(externalRequests).toEqual([]);
});

test("settings use the scoped organization update and show one success notification", async ({ page }) => {
  const { calls } = await installApiMocks(page);
  await signInAsAdmin(page);
  await page.goto("/org/settings");
  await expect(page.getByText("Manage your account and organization settings.")).toBeVisible();
  await expect(page.getByLabel("Organization name")).toHaveValue("Synthetic Organization");
  await page.getByRole("button", { name: "Save organization" }).click();
  await expect.poll(() => calls.some((call) => call.method === "PUT" && call.pathname === "/api/v1/admin/my-organization")).toBe(true);
  expect(calls.some((call) => call.pathname.startsWith("/api/v1/super-admin/update-org/"))).toBe(false);
  await expect(page.locator('[data-sonner-toast]').filter({ hasText: "Organization settings updated." })).toHaveCount(1);
});

test("password errors distinguish wrong current, reused password and confirmation mismatch", async ({ page }) => {
  const { calls } = await installApiMocks(page);
  await signInAsAdmin(page);
  await page.goto("/org/settings?section=password");
  await expect(page.getByLabel("Current Password")).toBeVisible();

  await page.getByLabel("Current Password").fill("WrongPass1!");
  await page.getByLabel("New Password").fill("BrandNew2!");
  await page.getByLabel("Confirm Password").fill("BrandNew2!");
  await page.getByRole("button", { name: "Update Password" }).click();
  await expect(page.locator('[data-sonner-toast]').filter({ hasText: "Old password is incorrect" })).toHaveCount(1);

  await page.getByLabel("Current Password").fill("CurrentPass1!");
  await page.getByLabel("New Password").fill("CurrentPass1!");
  await page.getByLabel("Confirm Password").fill("CurrentPass1!");
  await page.getByRole("button", { name: "Update Password" }).click();
  await expect(page.getByText("New password must be different from your current password")).toBeVisible();
  await expect.poll(() => calls.filter((call) => call.pathname === "/api/v1/auth/change-password").length).toBe(1);

  await page.getByLabel("New Password").fill("BrandNew2!");
  await page.getByLabel("Confirm Password").fill("Different3!");
  await page.getByRole("button", { name: "Update Password" }).click();
  await expect(page.getByText("Passwords do not match")).toBeVisible();
  await expect.poll(() => calls.filter((call) => call.pathname === "/api/v1/auth/change-password").length).toBe(1);

  await page.getByLabel("Confirm Password").fill("BrandNew2!");
  await page.getByRole("button", { name: "Update Password" }).click();
  await expect(page.locator('[data-sonner-toast]').filter({ hasText: "Password updated successfully." })).toHaveCount(1);
  await expect.poll(() => calls.filter((call) => call.pathname === "/api/v1/auth/change-password").length).toBe(2);
});

test("approval API failure keeps pending status and shows recovery feedback", async ({ page }) => {
  await installApiMocks(page);
  await installPendingAppointment(page, () => 500);
  await signInAsAdmin(page);
  await page.goto("/org/visitors");
  await page.getByRole("button", { name: "Approve appointment for Taylor Visitor" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Approve appointment" }).click();
  await expect(page.getByText("Could not approve this appointment. Refresh the list and try again.")).toBeVisible();
  await expect(page.getByText("Pending", { exact: true })).toBeVisible();
});

test("rejection confirmation succeeds and updates the appointment status", async ({ page }) => {
  await installApiMocks(page);
  const { decisions } = await installPendingAppointment(page);
  await signInAsAdmin(page);
  await page.goto("/org/visitors");
  await page.getByRole("button", { name: "Reject appointment for Taylor Visitor" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("This will reject Taylor Visitor’s visit request.");
  await dialog.getByRole("button", { name: "Reject appointment" }).click();
  await expect(page.getByText("Appointment rejected.")).toBeVisible();
  await expect(page.getByText("Rejected", { exact: true })).toBeVisible();
  await expect(page.getByText("Not set", { exact: true })).toBeVisible();
  expect(decisions).toEqual([false]);
});

test("rejection API failure keeps pending status and shows recovery feedback", async ({ page }) => {
  await installApiMocks(page);
  await installPendingAppointment(page, () => 500);
  await signInAsAdmin(page);
  await page.goto("/org/visitors");
  await page.getByRole("button", { name: "Reject appointment for Taylor Visitor" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Reject appointment" }).click();
  await expect(page.getByText("Could not reject this appointment. Refresh the list and try again.")).toBeVisible();
  await expect(page.getByText("Pending", { exact: true })).toBeVisible();
});

test("rapid confirmation clicks submit only one approval decision", async ({ page }) => {
  await installApiMocks(page);
  let releaseDecision: (() => void) | undefined;
  let announceRequest: (() => void) | undefined;
  const decisionStarted = new Promise<void>((resolve) => { announceRequest = resolve; });
  const decisionGate = new Promise<void>((resolve) => { releaseDecision = resolve; });
  const { decisions } = await installPendingAppointment(page, async () => {
    announceRequest?.();
    await decisionGate;
    return 200;
  });
  await signInAsAdmin(page);
  await page.goto("/org/visitors");
  await page.getByRole("button", { name: "Approve appointment for Taylor Visitor" }).click();
  const confirm = page.getByRole("dialog").getByRole("button", { name: "Approve appointment" });
  await confirm.evaluate((button) => {
    (button as HTMLButtonElement).click();
    (button as HTMLButtonElement).click();
  });
  await decisionStarted;
  expect(decisions).toEqual([true]);
  await expect(confirm).toBeDisabled();
  releaseDecision?.();
  await expect(page.getByText("Appointment approved.")).toBeVisible();
  expect(decisions).toEqual([true]);
});

test("appointment API failure shows retry instead of an empty result", async ({ page }) => {
  const { failNextPastAppointmentsRequest } = await installApiMocks(page);
  await signInAsAdmin(page);
  failNextPastAppointmentsRequest();
  await page.goto("/org/visitors?tab=past");
  await expect(page.getByText("Appointments couldn’t be loaded")).toBeVisible();
  await expect(page.getByText("No appointments to show for this view.")).toHaveCount(0);
  // Background query failures are rendered in-page and must not create a
  // second, transient global notification.
  await expect(page.locator("[data-sonner-toast]")).toHaveCount(0);
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(page.getByText("Taylor Visitor").first()).toBeVisible();
});

test("appointment loading and empty states are distinct", async ({ page }) => {
  await installApiMocks(page);
  await signInAsAdmin(page);
  let releaseResponse: (() => void) | undefined;
  let notifyRequestStarted: (() => void) | undefined;
  const requestStarted = new Promise<void>((resolve) => { notifyRequestStarted = resolve; });
  await page.route("**/api/v1/appointments/appointments**", async (route) => {
    notifyRequestStarted?.();
    await new Promise<void>((resolve) => { releaseResponse = resolve; });
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data: [], pagination: { total: 0, page: 1, limit: 10, totalPages: 1, hasNextPage: false, hasPrevPage: false } }),
    });
  });
  await page.goto("/org/visitors");
  await requestStarted;
  await expect(page.getByText("Loading appointments...")).toBeVisible();
  releaseResponse?.();
  await expect(page.getByText("No appointments to show for this view.")).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);
});

test("role dashboards remain responsive and sidebar stays absent on internal pages", async ({ page }) => {
  await installApiMocks(page);
  await signInAsAdmin(page);
  const dashboard = page.locator("main");
  await expect(dashboard.getByRole("link", { name: "Visitors" })).toBeVisible();
  await expect(dashboard.getByRole("link", { name: "Check In" })).toBeVisible();
  await expect(dashboard.getByRole("link", { name: "Analytics" })).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Workspace navigation" })).toHaveCount(0);

  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => document.activeElement?.matches(":focus-visible"))).toBe(true);

  for (const width of [360, 390, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(dashboard.getByRole("link", { name: "Check In" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Open navigation menu" })).toHaveCount(0);
    const noHorizontalOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(noHorizontalOverflow, `horizontal page overflow at ${width}px`).toBe(true);
  }

  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "test-results/reception-dashboard-mobile.png", fullPage: true });
  await page.goto("/org/visitors");
  await expect(page.getByRole("complementary", { name: "Workspace navigation" })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Main navigation" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Open navigation menu" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Visit MI" })).toHaveAttribute("href", "/org");
});

test("receptionist dashboard keeps its workspace links without an internal sidebar", async ({ page }) => {
  const receptionist = { ...admin, id: "41000000-0000-4000-8000-000000000012", role: "user" };
  await installApiMocks(page, receptionist);
  await signInAsAdmin(page, receptionist, "/user$");
  await expect(page.locator("main").getByRole("link", { name: "Vehicles" })).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Workspace navigation" })).toHaveCount(0);
  await page.goto("/user/visitors");
  await expect(page.getByRole("complementary", { name: "Workspace navigation" })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Main navigation" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Open navigation menu" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Visit MI" })).toHaveAttribute("href", "/user");
});

test("platform administrator dashboard keeps platform links without an internal sidebar", async ({ page }) => {
  const platformAdmin = { ...admin, id: "41000000-0000-4000-8000-000000000013", role: "super_admin" };
  await installApiMocks(page, platformAdmin);
  await signInAsAdmin(page, platformAdmin, "/admin$");
  await expect(page.locator("main").getByRole("link", { name: "Organizations" })).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Workspace navigation" })).toHaveCount(0);
  await page.goto("/admin/organizations");
  await expect(page.getByRole("complementary", { name: "Workspace navigation" })).toHaveCount(0);
  await expect(page.getByRole("navigation", { name: "Main navigation" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Open navigation menu" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Visit MI" })).toHaveAttribute("href", "/admin");
});

test("organization admin creation uses organization-scoped API authorization", async ({ page }) => {
  const { calls } = await installApiMocks(page);
  await signInAsAdmin(page);
  await page.goto("/org/team");
  await page.getByRole("button", { name: "Add Employee" }).first().click();
  await page.getByLabel("First Name").fill("Asha");
  await page.getByLabel("Last Name").fill("Rao");
  await page.getByLabel("Email").fill("asha.admin@example.com");
  await page.getByLabel("Phone").fill("9876543211");
  await page.locator("#role").click();
  await page.getByRole("option", { name: /Admin/ }).click();
  await page.getByRole("button", { name: "Add Employee" }).last().click();
  await expect.poll(() => calls.some((call) => call.method === "POST" && call.pathname === "/api/v1/admin/add")).toBe(true);
  expect(calls.some((call) => call.pathname === "/api/v1/super-admin/add-orgadmin")).toBe(false);
});

test("employee vehicle save, add-another and cancel reset form-local state", async ({ page }) => {
  const { calls } = await installApiMocks(page);
  let employeePayload: Record<string, unknown> | undefined;
  await page.route("**/api/v1/admin/add", async (route) => {
    employeePayload = route.request().postDataJSON() as Record<string, unknown>;
    await route.fulfill({
      status: 201,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data: { user_: { id: "41000000-0000-4000-8000-000000000099" }, emp: {} }, message: "Employee added" }),
    });
  });
  await signInAsAdmin(page);
  await page.goto("/org/team");
  await page.getByRole("button", { name: "Add Employee" }).first().click();

  await page.getByLabel("First Name").fill("1234");
  await page.getByLabel("Last Name").fill("@@@");
  await page.getByLabel("Email").fill("vehicle.employee@example.com");
  await page.getByLabel("Phone").fill("9876543212");
  await page.getByRole("button", { name: "Add Employee" }).last().click();
  await expect(page.getByText(/First name can contain letters/i)).toBeVisible();
  await expect(page.getByText(/Last name can contain letters/i)).toBeVisible();
  expect(calls.some((call) => call.method === "POST" && call.pathname === "/api/v1/admin/add")).toBe(false);

  await page.getByLabel("First Name").fill("Asha");
  await page.getByLabel("Last Name").fill("Rao");
  await page.getByRole("button", { name: "Add vehicle" }).click();
  await page.getByLabel("Vehicle registration number *").fill("not a plate");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText(/valid Indian registration/i);

  await page.getByLabel("Vehicle registration number *").fill("KA 01 AB 1234");
  await page.getByRole("button", { name: "Save & Add Another" }).click();
  await expect(page.getByRole("status")).toContainText(/queued and will be saved/i);
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByLabel("Vehicle registration number *").fill("MH 12 EF 1234");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(1);
  await expect(page.getByText("KA01AB1234", { exact: true })).toBeVisible();
  await expect(page.getByText("MH12EF1234", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Cancel" }).last().click();
  await page.getByRole("button", { name: "Add Employee" }).first().click();
  await expect(page.getByText(/queued and will be saved/i)).toHaveCount(0);
  await page.getByRole("button", { name: "Add vehicle" }).click();
  await expect(page.getByLabel("Vehicle registration number *")).toHaveValue("");
  await page.getByRole("button", { name: "Cancel" }).last().click();

  await page.getByLabel("First Name").fill("Asha");
  await page.getByLabel("Last Name").fill("Rao");
  await page.getByLabel("Email").fill("vehicle.employee@example.com");
  await page.getByLabel("Phone").fill("9876543212");
  await page.locator("#department").click();
  await page.getByRole("option", { name: "Engineering" }).click();
  await page.getByRole("button", { name: "Add Employee" }).last().click();
  await expect.poll(() => employeePayload).toBeDefined();
  expect(employeePayload?.department).toBe(departmentId);
  expect(employeePayload?.vehicles).toEqual([]);
  await expect(page.getByText("Employee added successfully")).toBeVisible();
});

test("vehicle page modal supports cancel, save and reopening to add another vehicle", async ({ page }) => {
  await installApiMocks(page);
  await page.route("**/api/v1/admin/vehicles/employees**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data: { data: [], pagination: { page: 1, limit: 50, total: 0, totalPages: 1 } }, message: "Synthetic employee vehicles" }),
    });
  });
  await page.route("**/api/v1/admin/vehicles/visitors**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data: { data: [], pagination: { page: 1, limit: 50, total: 0, totalPages: 1 } }, message: "Synthetic visitor vehicles" }),
    });
  });
  await page.route("**/api/v1/admin/employees**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ success: true, data: { data: [{ id: hostId, full_name: "Asha Host", email: host.email }], pagination: { page: 1, limit: 50, total: 1, totalPages: 1 } }, message: "Synthetic employees" }),
    });
  });
  await signInAsAdmin(page);
  const vehicleListLoaded = page.waitForResponse((response) =>
    new URL(response.url()).pathname === "/api/v1/admin/vehicles/employees" && response.ok(),
  );
  await page.goto("/org/vehicles");
  await vehicleListLoaded;
  await expect(page.getByRole("heading", { name: "Vehicle Management" })).toBeVisible();
  const addVehicleButton = page.getByRole("button", { name: /Add employee/ });
  await expect(addVehicleButton).toBeVisible();
  await addVehicleButton.click();
  await page.getByRole("dialog").locator('button[role="combobox"]').click();
  await page.getByRole("button", { name: /Asha Host/ }).click();
  await page.getByLabel("Vehicle registration number *").fill("bad");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("alert")).toContainText(/valid Indian registration/i);
  await page.getByLabel("Vehicle registration number *").fill("KA01AB1234");
  const saveButton = page.getByRole("button", { name: "Save", exact: true });
  await expect(saveButton).toBeEnabled();
  await saveButton.click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.getByRole("button", { name: /Add employee/ }).click();
  await expect(page.getByLabel("Vehicle registration number *")).toHaveValue("");
  await expect(page.getByRole("dialog").locator('button[role="combobox"]')).toContainText("Search and select an employee");
  await page.getByRole("dialog").locator('button[role="combobox"]').click();
  await page.getByRole("button", { name: /Asha Host/ }).click();
  await page.getByLabel("Vehicle registration number *").fill("MH12EF1234");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.getByRole("button", { name: /Add employee/ }).click();
  await expect(page.getByLabel("Vehicle registration number *")).toHaveValue("");
  await expect(page.getByRole("dialog").locator('button[role="combobox"]')).toContainText("Search and select an employee");
  await page.getByRole("button", { name: "Cancel" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("dashboard check-in with all mandatory rules submits successfully with photo and ID document", async ({ page }) => {
  const { calls, externalRequests } = await installApiMocks(page);
  await page.route("**/api/v1/admin/my-organization", (route) => json(route, {
    id: organizationId,
    name: "Synthetic Organization",
    slug: "example-org",
    email: "org@example.invalid",
    phone: "9876543210",
    address: "Road",
    city: "Pune",
    state: "Maharashtra",
    country: "India",
    pincode: "411001",
    gstin: "",
    plan_id: "41000000-0000-4000-8000-000000000031",
    features: { pre_schedule_check_in: true },
    links: [],
    checkin_form_config: {
      require_id_document: true,
      require_visitor_photo: true,
      require_company: true,
      require_laptop: true,
      require_vehicle: true,
      require_email: true,
      require_phone: true,
    },
  }));
  await signInAsAdmin(page);
  await page.goto("/org/check-in");
  const retakeButton = page.getByRole("button", { name: "Retake Photo" });
  await expect(retakeButton).toBeVisible();
  await retakeButton.click();
  await page.getByLabel("Choose a visitor photo").setInputFiles({
    name: "synthetic-visitor.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2Q==", "base64"),
  });
  await page.getByRole("button", { name: "Use this photo" }).click();
  await page.getByRole("combobox", { name: "Search and select a host" }).click();
  await page.getByPlaceholder("Search by name, email, or phone…").fill("Asha");
  await page.getByRole("option", { name: /Asha Host/ }).click();
  await page.getByLabel("First Name").fill("Morgan");
  await page.getByLabel("Last Name").fill("Checkin");
  await page.getByLabel("Phone Number").fill("9876543210");
  await page.getByLabel("Email Address").fill("morgan@example.com");
  await page.getByLabel("Company Name").fill("Mandatory Co");
  await page.getByPlaceholder("Meeting with local clients").fill("Annual review");
  await page.getByRole("button", { name: "Verify Email" }).click();
  for (let index = 0; index < 6; index += 1) {
    await page.locator(`#otp-${index}`).fill(String(index + 1));
  }
  await page.getByRole("button", { name: "Verify", exact: true }).click();
  await expect(page.getByText("Email verified.")).toBeVisible();

  // ID Document details
  await page.locator('select[name="id_document_type"]').selectOption("aadhaar");
  await page.locator('input[name="id_document_number"]').fill("123456789012");
  await page.locator('input[type="file"][accept*="pdf"]').setInputFiles({
    name: "aadhaar-card.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2Q==", "base64"),
  });

  // Laptop details
  await page.locator('input[name="make"]').fill("Dell");
  await page.locator('input[name="model"]').fill("Latitude 5420");
  await page.locator('input[name="serial_no"]').fill("DELL-SN-12345");

  // Vehicle details
  await page.locator('input[name="vehicle_no"]').fill("MH12AB1234");

  await page.locator("#walkin-platform-terms-checkbox").check();
  const createAppointment = page.getByRole("button", { name: "Create Appointment" });
  await createAppointment.click();
  await expect(page.getByText("Visitor check-in completed.")).toBeVisible();

  const checkInCall = calls.find((call) => call.pathname.startsWith("/api/v1/visitors/check-in/"));
  expect(checkInCall).toBeTruthy();
  expect(externalRequests).toEqual([]);
});

test("public check-in with all mandatory rules submits successfully with photo and ID document", async ({ page }) => {
  const { calls, externalRequests } = await installApiMocks(page);
  let submittedCheckInBody: string | null = null;
  await page.route("**/api/v1/appointments/check-slug/example-org", async (route) => json(route, {
    exists: true,
    organization: {
      id: organizationId,
      name: "Synthetic Organization",
      slug: "example-org",
      is_active: true,
      checkin_form_config: {
        require_id_document: true,
        require_visitor_photo: true,
        require_company: true,
        require_laptop: true,
        require_vehicle: true,
        require_email: true,
        require_phone: true,
      },
    },
  }));
  await page.route("**/api/v1/visitors/check-in/example-org", async (route) => {
    submittedCheckInBody = route.request().postDataBuffer()?.toString("utf8") ?? "";
    await json(route, { success: true, message: "Checked in", data: { appointment: [], visitor: [] } });
  });

  await page.goto("/visitor-check-in/example-org");
  await page.getByRole("button", { name: "Start Check-In" }).click();
  await page.getByLabel("Choose a visitor photo").setInputFiles({
    name: "synthetic-public-visitor.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2Q==", "base64"),
  });
  await page.getByRole("button", { name: "Use this photo" }).click();
  await page.getByRole("button", { name: /I’m a new visitor/ }).click();

  // Step 1: Host and Basic Details
  await page.getByRole("combobox", { name: "Search and select a host" }).click();
  await page.getByPlaceholder("Search by name, email, or phone…").fill("Asha");
  await page.getByRole("option", { name: /Asha Host/ }).click();
  await page.getByLabel(/Purpose of visit/i).fill("Client Meeting");
  await page.getByRole("button", { name: "Continue" }).click();

  // Step 1: Personal Contact Details & Email Verification
  await expect(page.getByRole("heading", { name: "Personal Information" })).toBeVisible();
  await page.getByLabel("First Name").fill("Alex");
  await page.getByLabel("Last Name").fill("Public");
  await page.getByLabel("Phone Number").fill("9876543210");
  await page.getByLabel("Email Address").fill("alex@example.com");
  await page.getByRole("button", { name: "Verify", exact: true }).click();
  for (let index = 0; index < 6; index += 1) await page.locator(`#otp-${index}`).fill(String(index + 1));
  await page.getByRole("button", { name: "Verify", exact: true }).click();
  await expect(page.getByText("Email verified.")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();

  // Step 2: Company Information
  await expect(page.getByRole("heading", { name: "Company Information" })).toBeVisible();
  await page.getByLabel("Company Name").fill("Acme Corp");
  await page.getByRole("button", { name: "Continue" }).click();

  // Step 3: Additional Details (ID Document, Laptop, Vehicle)
  await expect(page.getByRole("heading", { name: "Additional Details" })).toBeVisible();
  await page.locator('select[name="id_document_type"]').selectOption("aadhaar");
  await page.locator('input[name="id_document_number"]').fill("123456789012");
  await page.locator('input[type="file"][accept*="application/pdf"]').setInputFiles({
    name: "aadhaar-card.jpg",
    mimeType: "image/jpeg",
    buffer: Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2Q==", "base64"),
  });

  // Laptop details
  await page.locator('input[name="is_laptop"]').check();
  await page.locator('input[name="make"]').fill("HP");
  await page.locator('input[name="model"]').fill("EliteBook");
  await page.locator('input[name="serial_no"]').fill("HP-SN-9988");

  // Vehicle details
  await page.locator('input[name="is_vehicle"]').check();
  await page.locator('input[name="vehicle_no"]').fill("KA05CD5678");

  await page.locator("#visitor-platform-terms-checkbox").check();
  await page.getByRole("button", { name: "Complete check-in" }).click();
  await expect(page.getByText("Check-in request submitted")).toBeVisible();

  expect(submittedCheckInBody).toContain('name="id_document_photo"');
  expect(submittedCheckInBody).toContain('name="id_document_type"');
  expect(submittedCheckInBody).toContain('name="id_document_number"');
  expect(submittedCheckInBody).toContain('name="is_laptop"');
  expect(submittedCheckInBody).toContain('name="is_vehicle"');
  expect(externalRequests).toEqual([]);
});
