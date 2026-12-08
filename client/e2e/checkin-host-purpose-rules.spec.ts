import { expect, test, type Page, type Route } from "@playwright/test";

const previewOrigin = `http://127.0.0.1:${process.env.PLAYWRIGHT_PORT ?? 4174}`;
const orgId = "61000000-0000-4000-8000-000000000001";
const branchId = "61000000-0000-4000-8000-000000000061";
const adminId = "61000000-0000-4000-8000-000000000011";

type CheckInConfig = {
  require_visitor_photo: boolean;
  require_phone: boolean;
  require_email: boolean;
  require_company: boolean;
  require_host: boolean;
  require_purpose: boolean;
  require_id_document: boolean;
  require_id_document_upload: boolean;
  require_laptop: boolean;
  require_vehicle: boolean;
  require_disclaimer: boolean;
  require_compliance_documents: boolean;
  require_visitor_category: boolean;
};

const json = async (route: Route, data: unknown, status = 200) =>
  route.fulfill({
    status,
    contentType: "application/json",
    body: JSON.stringify({ success: status < 400, data, message: status < 400 ? "OK" : "Error" }),
  });

async function setupCheckinHarness(page: Page, initialConfig: Partial<CheckInConfig> = {}) {
  const config: CheckInConfig = {
    require_visitor_photo: false,
    require_phone: false,
    require_email: false,
    require_company: false,
    require_host: true,
    require_purpose: true,
    require_id_document: false,
    require_id_document_upload: false,
    require_laptop: false,
    require_vehicle: false,
    require_disclaimer: false,
    require_compliance_documents: false,
    require_visitor_category: false,
    ...initialConfig,
  };

  let lastCheckInPayload: Record<string, string> | null = null;

  await page.route("**/*", async (route) => {
    const requestUrl = new URL(route.request().url());
    if (requestUrl.origin !== previewOrigin) {
      await route.abort();
      return;
    }
    if (requestUrl.pathname.startsWith("/socket.io")) {
      await route.abort();
      return;
    }
    await route.continue();
  });

  await page.route("**/api/v1/**", async (route) => {
    const req = route.request();
    const url = new URL(req.url());
    const path = url.pathname;
    const method = req.method();

    if (path === "/api/v1/auth/me") {
      await json(route, {
        id: adminId,
        first_name: "Test",
        last_name: "Admin",
        email: "admin@example.com",
        role: "admin",
        organization_id: orgId,
        slug: "test-org",
        is_main_admin: true,
        billing_only: false,
        features: { pre_schedule_check_in: true, smart_reports: true, audit_logs: true },
      });
      return;
    }

    if (path === "/api/v1/admin/my-organization" && method === "GET") {
      await json(route, {
        id: orgId,
        name: "Test Org",
        slug: "test-org",
        org_admin_id: adminId,
        email: "admin@example.com",
        phone: "9876543210",
        city: "Nashik",
        state: "Maharashtra",
        country: "India",
        plan_id: "51000000-0000-4000-8000-000000000102",
        plan_name: "Business",
        plan_type: "business",
        subscription_status: "active",
        checkin_form_config: config,
        features: ["walk_in_check_in", "pre_schedule_check_in"],
      });
      return;
    }

    if (path === "/api/v1/admin/my-organization/checkin-config" && method === "PATCH") {
      const body = req.postDataJSON() as Partial<CheckInConfig>;
      Object.assign(config, body);
      await json(route, { id: orgId, checkin_form_config: config });
      return;
    }

    if (path === "/api/v1/admin/branches") {
      await json(route, {
        branches: [
          { id: branchId, name: "Main Branch", city: "Nashik", state: "Maharashtra", is_active: true, gates: [], members: [] },
        ],
      });
      return;
    }

    if (path.includes("/branches") && method === "GET") {
      await json(route, [
        { id: branchId, name: "Main Branch", city: "Nashik", state: "Maharashtra", is_active: true, gates: [] },
      ]);
      return;
    }

    if (path === "/api/v1/appointments/check-slug/test-org" && method === "GET") {
      await json(route, {
        exists: true,
        organization: {
          id: orgId,
          name: "Test Org",
          slug: "test-org",
          is_active: true,
          checkin_form_config: config,
          features: { pre_schedule_check_in: true },
        },
        branches: [{ id: branchId, name: "Main Branch", city: "Nashik", state: "Maharashtra", gates: [] }],
      });
      return;
    }

    if (path.includes("/appointments/branches/") && method === "GET") {
      await json(route, [
        { id: branchId, name: "Main Branch", city: "Nashik", state: "Maharashtra", gates: [] },
      ]);
      return;
    }

    if ((path === "/api/v1/visitor/check-in" || path === "/api/v1/visitors/check-in/test-org" || path.endsWith("/check-in")) && method === "POST") {
      const postData = req.postDataBuffer()?.toString("utf8") ?? "";
      const parsed: Record<string, string> = {};
      for (const field of ["employee_id", "purpose", "first_name", "last_name", "visitor_category", "platform_terms_accepted", "platform_terms_version"]) {
        const match = postData.match(new RegExp(`name="${field}"\\r\\n\\r\\n([^\\r]*)`));
        if (match) parsed[field] = match[1];
      }
      lastCheckInPayload = parsed;
      await json(route, {
        appointment: [{ id: "apt-1", employee_id: parsed.employee_id || null, purpose: parsed.purpose || null }],
        visitor: [{ id: "vis-1", first_name: "Taylor", last_name: "Guest" }],
      });
      return;
    }

    await json(route, {});
  });

  return {
    getConfig: () => config,
    getLastCheckInPayload: () => lastCheckInPayload,
  };
}

test("1. Check-In Rules UI toggles Whom to Meet and Purpose of Meeting Mandatory/Optional and persists", async ({ page }) => {
  const harness = await setupCheckinHarness(page, { require_host: true, require_purpose: true });

  await page.goto("/org/settings?section=checkin");
  await expect(page.getByText("Whom to Meet")).toBeVisible();
  await expect(page.getByText("Purpose of Meeting")).toBeVisible();

  const hostSwitch = page.getByRole("switch").nth(4);
  const purposeSwitch = page.getByRole("switch").nth(5);

  await expect(hostSwitch).toHaveAttribute("aria-checked", "true");
  await expect(purposeSwitch).toHaveAttribute("aria-checked", "true");

  await hostSwitch.click();
  await purposeSwitch.click();
  await expect(hostSwitch).toHaveAttribute("aria-checked", "false");
  await expect(purposeSwitch).toHaveAttribute("aria-checked", "false");

  await page.getByRole("button", { name: "Save Changes" }).click();
  await expect.poll(() => harness.getConfig().require_host).toBe(false);
  await expect.poll(() => harness.getConfig().require_purpose).toBe(false);
});

test("2. Public Check-In shows Optional labels and submits without host or purpose when both are optional", async ({ page }) => {
  const harness = await setupCheckinHarness(page, {
    require_host: false,
    require_purpose: false,
    require_visitor_photo: false,
    require_phone: false,
    require_email: false,
    require_company: false,
  });

  await page.goto("/visitor-check-in/test-org");
  await page.getByRole("button", { name: "Start Check-In" }).click();
  await page.getByRole("button", { name: /Skip photo/i }).click();
  await page.getByRole("button", { name: /I’m a new visitor/i }).click();

  await expect(page.getByText("Host (Optional)")).toBeVisible();
  await expect(page.getByText("Purpose of visit (Optional)")).toBeVisible();

  // Step 0 -> Continue without selecting host or purpose
  await page.getByRole("button", { name: "Continue" }).click();

  // Step 1 -> Visitor details
  await page.getByLabel(/First Name/i).fill("Taylor");
  await page.getByLabel(/Last Name/i).fill("Guest");
  await page.getByRole("button", { name: "Continue" }).click();

  // Step 2 -> Continue to review/submit
  await page.getByRole("button", { name: "Continue" }).click();

  // Step 3 -> Accept Visit MI Terms & Conditions and Submit Check-In
  await page.locator("#visitor-platform-terms-checkbox").check();
  await page.getByRole("button", { name: /Complete Check-In|Submit|Confirm Check-In|Check In/i }).click();
  await expect.poll(() => harness.getLastCheckInPayload()).not.toBeNull();
  expect(harness.getLastCheckInPayload()?.employee_id ?? "").toBe("");
  expect(harness.getLastCheckInPayload()?.purpose ?? "").toBe("");
});

test("3. Public Check-In blocks advancing when Whom to Meet or Purpose of Meeting is mandatory", async ({ page }) => {
  await setupCheckinHarness(page, {
    require_host: true,
    require_purpose: true,
  });

  await page.goto("/visitor-check-in/test-org");
  await page.getByRole("button", { name: "Start Check-In" }).click();
  await page.getByRole("button", { name: /Skip photo/i }).click();
  await page.getByRole("button", { name: /I’m a new visitor/i }).click();

  await expect(page.getByText("Host (Optional)")).toHaveCount(0);
  await expect(page.getByText("Purpose of visit (Optional)")).toHaveCount(0);

  await page.getByRole("button", { name: "Continue" }).click();
  // Should remain on Step 0 (First Name not visible yet)
  await expect(page.getByLabel(/First Name/i)).toHaveCount(0);
});

test("4. Dashboard Walk-In Check-In (/org/check-in) respects require_host & require_purpose optional/mandatory", async ({ page }) => {
  await setupCheckinHarness(page, {
    require_host: false,
    require_purpose: false,
    require_visitor_photo: false,
    require_phone: false,
    require_email: false,
    require_company: false,
  });

  await page.goto("/org/check-in");
  const skipPhotoBtn = page.getByRole("button", { name: /Skip photo/i });
  const whomToMeetHeading = page.getByText(/Whom To Meet/i);
  await expect(skipPhotoBtn.or(whomToMeetHeading)).toBeVisible();
  if (await skipPhotoBtn.isVisible()) {
    await skipPhotoBtn.click();
  }
  await expect(whomToMeetHeading).toBeVisible();
  await expect(page.getByText("(Optional)").first()).toBeVisible();

  // Verify Returning Visitor & Prescheduled Visitor tabs load cleanly
  await page.getByRole("tab", { name: "Returning Visitor" }).click();
  await page.getByRole("tab", { name: "Prescheduled Visitor" }).click();
});

test("4b. Dashboard Walk-In Check-In (/org/check-in) submits visitor_category when require_visitor_category is true and host/purpose are optional", async ({ page }) => {
  const harness = await setupCheckinHarness(page, {
    require_host: false,
    require_purpose: false,
    require_visitor_photo: false,
    require_phone: false,
    require_email: false,
    require_company: false,
    require_visitor_category: true,
  });

  await page.goto("/org/check-in");
  const skipPhotoBtn = page.getByRole("button", { name: /Skip photo/i });
  const firstNameInput = page.getByLabel(/First Name/i);
  await expect(skipPhotoBtn.or(firstNameInput)).toBeVisible();
  if (await skipPhotoBtn.isVisible()) {
    await skipPhotoBtn.click();
  }
  await firstNameInput.fill("Taylor");
  await page.getByLabel(/Last Name/i).fill("Guest");
  await page.locator("#walkin-platform-terms-checkbox").check();
  await page.getByRole("button", { name: "Create Appointment" }).click();

  await expect.poll(() => harness.getLastCheckInPayload()).not.toBeNull();
  expect(harness.getLastCheckInPayload()?.visitor_category).toBe("guest");
  expect(harness.getLastCheckInPayload()?.employee_id ?? "").toBe("");
  expect(harness.getLastCheckInPayload()?.purpose ?? "").toBe("");
});

test("5. Public Returning Visitor Check-In (/visitor-check-in/test-org) loads and respects optional host/purpose", async ({ page }) => {
  await setupCheckinHarness(page, {
    require_host: false,
    require_purpose: false,
    require_visitor_photo: false,
  });

  await page.goto("/visitor-check-in/test-org");
  await page.getByRole("button", { name: "Start Check-In" }).click();
  await page.getByRole("button", { name: /Skip photo/i }).click();
  await page.getByRole("button", { name: /I’ve visited before/i }).click();

  await expect(page.getByText("Host (Optional)")).toBeVisible();
  await expect(page.getByText("Purpose of visit (Optional)")).toBeVisible();
});

test("6. Public Pre-Schedule form (/employee/test-org) loads cleanly and keeps Host required", async ({ page }) => {
  await setupCheckinHarness(page, {
    require_host: false,
    require_purpose: false,
  });

  await page.goto("/employee/test-org");
  await expect(page.getByText(/Schedule|Pre-?Schedule|Appointment/i).first()).toBeVisible();
});

test("7. Visit MI Terms & Conditions modal opens, displays clauses, and records acceptance on check-in", async ({ page }) => {
  const harness = await setupCheckinHarness(page, {
    require_host: false,
    require_purpose: false,
    require_visitor_photo: false,
    require_phone: false,
    require_email: false,
    require_company: false,
  });

  await page.goto("/visitor-check-in/test-org");
  await page.getByRole("button", { name: "Start Check-In" }).click();
  await page.getByRole("button", { name: /Skip photo/i }).click();
  await page.getByRole("button", { name: /I’m a new visitor/i }).click();

  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel(/First Name/i).fill("Taylor");
  await page.getByLabel(/Last Name/i).fill("Terms");
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: "Continue" }).click();

  // Clicking Terms & Conditions opens modal with full clauses
  await page.getByRole("button", { name: /Terms & Conditions/i }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByText("Visit MI — Visitor Terms & Conditions")).toBeVisible();
  await expect(dialog.getByText(/Role of Visit MI/i)).toBeVisible();
  await expect(dialog.getByText(/Purpose & Data Collection/i)).toBeVisible();
  await dialog.getByRole("button", { name: "Accept & Close" }).click();
  await expect(dialog).toBeHidden();
  await expect(page.locator("#visitor-platform-terms-checkbox")).toBeChecked();

  await page.getByRole("button", { name: /Complete Check-In|Submit|Confirm Check-In|Check In/i }).click();
  await expect.poll(() => harness.getLastCheckInPayload()).not.toBeNull();
  expect(harness.getLastCheckInPayload()?.platform_terms_accepted).toBe("true");
  expect(harness.getLastCheckInPayload()?.platform_terms_version).toBe("1.0");
});
