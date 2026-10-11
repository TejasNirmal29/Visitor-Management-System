import { expect, test, type Page, type Route } from "@playwright/test";

const organizationId = "41000000-0000-4000-8000-000000000001";
const hostId = "41000000-0000-4000-8000-000000000021";
const appointmentId = "41000000-0000-4000-8000-000000000051";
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
  features: { pre_schedule_check_in: true },
};

const json = async (route: Route, data: unknown, status = 200) =>
  route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify({ success: status < 400, data, message: "Synthetic E2E response" }),
  });

async function installApiMocks(page: Page) {
  const externalRequests: string[] = [];
  const calls: Array<{ method: string; pathname: string }> = [];
  let authenticated = false;

  // Any attempted browser request outside the local preview host is blocked.
  // This prevents accidental Google OAuth, SMTP-backed service, or other live calls.
  await page.route("**/*", async (route) => {
    const requestUrl = new URL(route.request().url());
    if (requestUrl.origin !== "http://127.0.0.1:4174") {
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
    calls.push({ method: request.method(), pathname: url.pathname });

    if (url.pathname === "/api/v1/auth/me") {
      await json(route, authenticated ? admin : null, authenticated ? 200 : 401);
      return;
    }
    if (url.pathname === "/api/v1/auth/signin") {
      authenticated = true;
      await json(route, admin);
      return;
    }
    if (url.pathname === "/api/v1/admin/employee") {
      await json(route, [host]);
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
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          success: true,
          data: [{
          appointment_id: appointmentId,
          appointment_created_at: new Date().toISOString(),
          check_in: new Date().toISOString(),
          check_out: null,
          date_time: new Date().toISOString(),
          is_preschedule: false,
          is_approve: true,
          is_rejected: false,
          pass_id: "VIS-100",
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
          }],
          pagination: { total: 1, page: 1, limit: 10, totalPages: 1, hasNextPage: false, hasPrevPage: false },
        }),
      });
      return;
    }
    if (url.pathname === `/api/v1/receptionist/check-out/${appointmentId}`) {
      await json(route, { appointment_id: appointmentId });
      return;
    }

    // OTP, preschedule, and check-in calls are served by deterministic local
    // fixtures only. This exercises browser form behavior without real mail.
    await json(route, []);
  });

  return { calls, externalRequests };
}

async function signInAsAdmin(page: Page) {
  await page.goto("/");
  await page.getByLabel("Email").fill(admin.email);
  await page.getByLabel("Password").fill("synthetic-only-password");
  const signInResponse = page.waitForResponse((response) =>
    new URL(response.url()).pathname === "/api/v1/auth/signin",
  );
  await page.getByRole("button", { name: "Sign In" }).click();
  const response = await signInResponse;
  expect(response.status(), `sign-in fixture status; body=${await response.text()}`).toBe(200);
  await expect(page).toHaveURL(/\/org$/);
}

test("authentication reaches the organization portal using only synthetic API fixtures", async ({ page }) => {
  const { externalRequests } = await installApiMocks(page);
  await signInAsAdmin(page);
  expect(externalRequests).toEqual([]);
});

test("appointment approval confirmation submits its one-time token", async ({ page }) => {
  const { calls, externalRequests } = await installApiMocks(page);
  await page.goto(`/api/v1/employee/is-approve/${appointmentId}?token=synthetic-one-time-token&decision=approve`);
  await page.getByRole("button", { name: "Confirm approve" }).click();
  await expect(page.getByRole("heading", { name: "Appointment approved" })).toBeVisible();
  expect(calls).toContainEqual({ method: "POST", pathname: `/api/v1/employee/is-approve/${appointmentId}` });
  expect(externalRequests).toEqual([]);
});

test("pre-schedule workflow verifies the host and schedules a synthetic visit", async ({ page }) => {
  const { calls, externalRequests } = await installApiMocks(page);
  await signInAsAdmin(page);
  await page.goto("/org/check-in");
  await page.getByRole("button", { name: "Pre-Schedule" }).click();
  await expect(page.getByText("Select date, time, and employee to meet")).toBeVisible();
  await page.getByRole("button", { name: "Select visit date" }).click();
  await page.locator('[role="grid"] button:not([disabled])').first().click();
  await page.getByText("Select time").click();
  await page.getByRole("option", { name: "09:00 AM" }).click();
  await page.getByPlaceholder("Search employee by name or email").fill("Asha");
  await page.getByRole("button", { name: /Asha Host/ }).click();
  await page.getByLabel("First Name").fill("Taylor");
  await page.getByLabel("Last Name").fill("Visitor");
  await page.getByLabel("Phone Number").fill("9000000002");
  await page.getByLabel("Email").fill("visitor@example.com");
  await page.getByLabel("Company").fill("Synthetic Co");
  await page.getByLabel("Position").fill("Guest");
  await page.getByRole("button", { name: "Send OTP" }).click();
  for (let index = 0; index < 6; index += 1) {
    await page.locator(`#otp-${index}`).fill(String(index + 1));
  }
  await page.getByRole("button", { name: "Verify" }).click();
  await page.getByRole("button", { name: "Schedule Visit" }).click();
  await expect.poll(() => calls.filter((call) => call.pathname === "/api/v1/employee/preschedule/portal/example-org").length).toBe(1);
  expect(externalRequests).toEqual([]);
});

test("visitor check-in form verifies email and creates an appointment", async ({ page }) => {
  const { calls, externalRequests } = await installApiMocks(page);
  await signInAsAdmin(page);
  await page.goto("/org/check-in");
  await page.getByPlaceholder("Search employee by name or email").fill("Asha");
  await page.getByRole("button", { name: /Asha Host/ }).click();
  await page.getByLabel("First Name").fill("Taylor");
  await page.getByLabel("Last Name").fill("Visitor");
  await page.getByLabel("Phone Number").fill("9000000002");
  await page.getByLabel("Email Address").fill("visitor@example.com");
  await page.getByLabel("Company Name").fill("Synthetic Co");
  await page.getByPlaceholder("Meeting with local clients").fill("Visit about a synthetic project");
  await page.getByRole("button", { name: "Verify Email" }).click();
  for (let index = 0; index < 6; index += 1) {
    await page.locator(`#otp-${index}`).fill(String(index + 1));
  }
  await page.getByRole("button", { name: "Verify" }).click();
  await expect(page.getByText(/Email verified/)).toBeVisible();
  await page.getByRole("button", { name: "Create Appointment" }).click();
  await expect.poll(() => calls.filter((call) => call.pathname.startsWith("/api/v1/visitors/check-in/")).length).toBe(1);
  expect(externalRequests).toEqual([]);
});

test("approved appointment can be checked out from appointment management", async ({ page }) => {
  const { calls, externalRequests } = await installApiMocks(page);
  await signInAsAdmin(page);
  await page.goto("/org/visitors");
  await page.getByRole("button", { name: "Check Out" }).click();
  await expect.poll(() => calls.filter((call) => call.pathname === `/api/v1/receptionist/check-out/${appointmentId}`).length).toBe(1);
  expect(externalRequests).toEqual([]);
});
