# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: critical-journeys.spec.ts >> visitor check-in form verifies email and creates an appointment
- Location: e2e\critical-journeys.spec.ts:427:1

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('button', { name: 'Retake Photo' })
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" getByRole('button', { name: 'Retake Photo' }) with timeout 5000ms
  - waiting for getByRole('button', { name: 'Retake Photo' })

```

```yaml
- region "Notifications alt+T"
- navigation:
  - img "Visit MI logo"
  - link "Visit MI Powered by Iravya":
    - /url: /org
    - text: Visit MI
    - paragraph: Powered by Iravya
  - combobox "Filter by branch location": All Locations
  - button "Notifications"
  - button "Test Admin Synthetic Organization TA"
- main:
  - link "Back to previous page":
    - /url: /org
  - heading "Check-in" [level=1]
  - paragraph: Choose a new visitor, returning visitor, or an existing prescheduled appointment.
  - tablist "Visitor check-in type":
    - tab "New Visitor" [selected]
    - tab "Returning Visitor"
    - tab "Prescheduled Visitor"
  - heading "Capture Visitor Photo" [level=2]
  - paragraph: Take a clear photo for the visitor record.
  - text: Align face properly
  - alert:
    - paragraph: Camera access was blocked or is unavailable. Allow camera access, try again, or choose a photo file.
  - button "Capture" [disabled]
  - button "Try camera again"
  - text: Choose a photo
  - button "Choose a visitor photo"
  - paragraph: A visitor photo is required. If the camera is unavailable, choose a clear JPG, PNG or WebP photo (up to 5 MB).
```

# Test source

```ts
  347 |   await expect(page).toHaveURL(new RegExp(homePath));
  348 | }
  349 | 
  350 | test("authentication reaches the organization portal using only synthetic API fixtures", async ({ page }) => {
  351 |   const { externalRequests } = await installApiMocks(page);
  352 |   await signInAsAdmin(page);
  353 |   const dashboardCards = page.locator("main").getByRole("link");
  354 |   await expect(dashboardCards.getByText("Visitors")).toBeVisible();
  355 |   await expect(dashboardCards.getByText("Check In")).toBeVisible();
  356 |   await expect(dashboardCards.getByText("Analytics")).toBeVisible();
  357 |   await expect(page.getByRole("complementary", { name: "Workspace navigation" })).toHaveCount(0);
  358 |   await expect(page.getByRole("button", { name: "Open navigation menu" })).toHaveCount(0);
  359 |   await page.setViewportSize({ width: 390, height: 844 });
  360 |   await expect(page.getByRole("complementary", { name: "Workspace navigation" })).toHaveCount(0);
  361 |   await expect(page.getByRole("button", { name: "Open navigation menu" })).toHaveCount(0);
  362 |   expect(externalRequests).toEqual([]);
  363 | });
  364 | 
  365 | test("Times New Roman is inherited by page controls and Radix dialogs on desktop and mobile", async ({ page }) => {
  366 |   await installApiMocks(page);
  367 |   await signInAsAdmin(page);
  368 |   await page.goto("/org/visitors");
  369 |   const checkoutTrigger = page.getByRole("button", { name: "Check Out" });
  370 |   await expect(checkoutTrigger).toBeVisible();
  371 | 
  372 |   for (const width of [1440, 390]) {
  373 |     await page.setViewportSize({ width, height: 900 });
  374 |     const pageFonts = await page.evaluate(() =>
  375 |       [document.body, document.querySelector("h1"), document.querySelector("button"), document.querySelector("input")]
  376 |         .filter((element): element is HTMLElement => element instanceof HTMLElement)
  377 |         .map((element) => getComputedStyle(element).fontFamily),
  378 |     );
  379 |     expect(pageFonts.length).toBeGreaterThanOrEqual(3);
  380 |     expect(pageFonts.every((font) => font.includes("Times New Roman"))).toBe(true);
  381 |   }
  382 | 
  383 |   await checkoutTrigger.click();
  384 |   const dialogFonts = await page.getByRole("dialog").evaluate((dialog) => [
  385 |     getComputedStyle(dialog).fontFamily,
  386 |     getComputedStyle(dialog.querySelector("button")!).fontFamily,
  387 |   ]);
  388 |   expect(dialogFonts.every((font) => font.includes("Times New Roman"))).toBe(true);
  389 | });
  390 | 
  391 | test("appointment approval confirmation submits its one-time token", async ({ page }) => {
  392 |   const { calls, externalRequests } = await installApiMocks(page);
  393 |   await page.goto(`/api/v1/employee/is-approve/${appointmentId}?token=synthetic-one-time-token&decision=approve`);
  394 |   await page.getByRole("button", { name: "Confirm approve" }).click();
  395 |   await expect(page.getByRole("heading", { name: "Appointment approved" })).toBeVisible();
  396 |   expect(calls.some((call) => call.method === "POST" && call.pathname === `/api/v1/employee/is-approve/${appointmentId}`)).toBe(true);
  397 |   expect(externalRequests).toEqual([]);
  398 | });
  399 | 
  400 | test("pre-schedule workflow selects a host and schedules a synthetic visit", async ({ page }) => {
  401 |   const { calls, externalRequests } = await installApiMocks(page);
  402 |   await signInAsAdmin(page);
  403 |   await page.goto("/org/check-in");
  404 |   await page.getByRole("tab", { name: "Prescheduled Visitor" }).click();
  405 |   await page.getByRole("button", { name: "Create a future appointment" }).click();
  406 |   await expect(page.getByText("Select the visit date, time, branch, and gate.")).toBeVisible();
  407 |   await page.getByRole("button", { name: "Select visit date" }).click();
  408 |   await page.locator('[role="grid"] button:not([disabled])').nth(1).click();
  409 |   await page.getByText("Select time").click();
  410 |   await page.getByRole("option", { name: "09:00 AM" }).click();
  411 |   await page.getByRole("combobox", { name: "Search and select a host" }).click();
  412 |   await page.getByPlaceholder("Search by name, email, or phone…").fill("Asha");
  413 |   const hostOption = page.getByRole("option", { name: /Asha Host/ });
  414 |   await expect(hostOption).toBeVisible();
  415 |   await hostOption.click();
  416 |   await page.getByLabel("First Name").fill("Taylor");
  417 |   await page.getByLabel("Last Name").fill("Visitor");
  418 |   await page.getByLabel("Phone Number").fill("9000000002");
  419 |   await page.getByRole("textbox", { name: "Email *" }).fill("visitor@example.com");
  420 |   await page.getByLabel("Company").fill("Synthetic Co");
  421 |   await page.getByLabel("Position").fill("Guest");
  422 |   await page.getByRole("button", { name: "Schedule Visit" }).click();
  423 |   await expect.poll(() => calls.filter((call) => call.pathname === "/api/v1/employee/preschedule/portal/example-org").length).toBe(1);
  424 |   expect(externalRequests).toEqual([]);
  425 | });
  426 | 
  427 | test("visitor check-in form verifies email and creates an appointment", async ({ page }) => {
  428 |   const { calls, externalRequests } = await installApiMocks(page);
  429 |   await page.route("**/api/v1/visitors/verify-otp", (route) => json(route, {
  430 |     existingVisitor: {
  431 |       first_name: "Taylor",
  432 |       last_name: "Visitor",
  433 |       phone: "9000000002",
  434 |       position: "Guest",
  435 |       company: "Synthetic Co",
  436 |       is_laptop: false,
  437 |       laptop_make: null,
  438 |       laptop_model: null,
  439 |       laptop_serial_no: null,
  440 |       is_vehicle: false,
  441 |       vehicle_no: null,
  442 |     },
  443 |   }));
  444 |   await signInAsAdmin(page);
  445 |   await page.goto("/org/check-in");
  446 |   const retakeButton = page.getByRole("button", { name: "Retake Photo" });
> 447 |   await expect(retakeButton).toBeVisible();
      |                              ^ Error: expect(locator).toBeVisible() failed
  448 |   await retakeButton.click();
  449 |   await page.getByLabel("Choose a visitor photo").setInputFiles({
  450 |     name: "synthetic-visitor.jpg",
  451 |     mimeType: "image/jpeg",
  452 |     buffer: Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2Q==", "base64"),
  453 |   });
  454 |   await page.getByRole("button", { name: "Use this photo" }).click();
  455 |   await page.getByRole("combobox", { name: "Search and select a host" }).click();
  456 |   await page.getByPlaceholder("Search by name, email, or phone…").fill("Asha");
  457 |   await page.getByRole("option", { name: /Asha Host/ }).click();
  458 |   await page.getByLabel("Email Address").fill("visitor@example.com");
  459 |   await page.getByPlaceholder("Meeting with local clients").fill("Visit about a synthetic project");
  460 |   const createAppointment = page.getByRole("button", { name: "Create Appointment" });
  461 |   await expect(createAppointment).toBeDisabled();
  462 |   await page.getByRole("button", { name: "Verify Email" }).click();
  463 |   for (let index = 0; index < 6; index += 1) {
  464 |     await page.locator(`#otp-${index}`).fill(String(index + 1));
  465 |   }
  466 |   await page.getByRole("button", { name: "Verify", exact: true }).click();
  467 |   await expect(page.getByText(/Saved visitor details filled in/)).toBeVisible();
  468 |   await expect(page.getByLabel("First Name")).toHaveValue("Taylor");
  469 |   await expect(page.getByLabel("Last Name")).toHaveValue("Visitor");
  470 |   await expect(page.getByLabel("Company Name")).toHaveValue("Synthetic Co");
  471 |   await createAppointment.evaluate((button) => {
  472 |     (button as HTMLButtonElement).click();
  473 |     (button as HTMLButtonElement).click();
  474 |   });
  475 |   await expect.poll(() => calls.filter((call) => call.pathname.startsWith("/api/v1/visitors/check-in/")).length).toBe(1);
  476 |   expect(externalRequests).toEqual([]);
  477 | });
  478 | 
  479 | test("receptionist returning visitor search keeps shared-phone matches separate and requires profile confirmation plus OTP/photo", async ({ page }) => {
  480 |   const { externalRequests } = await installApiMocks(page);
  481 |   let visitorSearchRequested = false;
  482 |   const returningMatches = [
  483 |     { visitor_id: "41000000-0000-4000-8000-000000000041", first_name: "Taylor", last_name: "Visitor", phone_masked: "••••••0002", company: "Synthetic Co", position: "Guest", photo: null, last_visit_at: new Date().toISOString(), last_appointment_status: "checked_out" },
  484 |     { visitor_id: "41000000-0000-4000-8000-000000000042", first_name: "Jordan", last_name: "Visitor", phone_masked: "••••••0002", company: "Other Co", position: null, photo: null, last_visit_at: null, last_appointment_status: "no_visits" },
  485 |   ];
  486 |   await page.route("**/api/v1/receptionist/visitors/search**", (route) => {
  487 |     visitorSearchRequested = true;
  488 |     return json(route, {
  489 |       data: returningMatches,
  490 |       pagination: { total: 2, page: 1, limit: 10, totalPages: 1 },
  491 |     });
  492 |   });
  493 |   await signInAsAdmin(page);
  494 |   await page.goto("/org/check-in");
  495 |   await page.getByRole("tab", { name: "Returning Visitor" }).click();
  496 |   await page.getByLabel("Search by visitor name, phone, or visitor ID").fill("9000000002");
  497 |   await page.getByRole("button", { name: "Search", exact: true }).click();
  498 |   await expect(page.getByRole("button", { name: /Taylor Visitor/ })).toBeVisible();
  499 |   await expect(page.getByRole("button", { name: /Jordan Visitor/ })).toBeVisible();
  500 |   await page.getByRole("button", { name: /Taylor Visitor/ }).click();
  501 |   await expect(page.getByText("Phone ••••••0002")).toBeVisible();
  502 |   await page.getByLabel(/I confirm the visitor in front of me/).check();
  503 |   await page.getByRole("button", { name: "Send verification code" }).click();
  504 |   await expect(page.getByText("A code was sent to the saved email address. The address is not shown here.")).toBeVisible();
  505 |   for (let index = 0; index < 6; index += 1) await page.locator(`#otp-${index}`).fill(String(index + 1));
  506 |   await page.getByRole("button", { name: "Verify", exact: true }).click();
  507 |   await expect(page.getByRole("status").filter({ hasText: "Visitor email verified." })).toBeVisible();
  508 |   await expect(page.getByRole("button", { name: "Complete check-in" })).toBeDisabled();
  509 |   expect(visitorSearchRequested).toBe(true);
  510 |   expect(externalRequests).toEqual([]);
  511 | });
  512 | 
  513 | test("approved prescheduled visitor check-in uses existing appointment, OTP, photo and an idempotency key", async ({ page }) => {
  514 |   const { calls, externalRequests } = await installApiMocks(page);
  515 |   const prescheduled = {
  516 |     appointment_id: appointmentId,
  517 |     visitor_id: "41000000-0000-4000-8000-000000000041",
  518 |     date_time: new Date().toISOString(),
  519 |     is_approve: true,
  520 |     is_rejected: false,
  521 |     pass_id: "VIS-PRESCHEDULE-1",
  522 |     status: "approved",
  523 |     check_in_eligible: true,
  524 |     visitor_first_name: "Taylor",
  525 |     visitor_last_name: "Visitor",
  526 |     visitor_phone_masked: "••••••0002",
  527 |     visitor_photo: null,
  528 |     company: "Synthetic Co",
  529 |   };
  530 |   await page.route("**/api/v1/receptionist/appointments/lookup**", (route) => json(route, prescheduled));
  531 |   await signInAsAdmin(page);
  532 |   await page.goto("/org/check-in");
  533 |   await page.getByRole("tab", { name: "Prescheduled Visitor" }).click();
  534 |   await page.getByLabel("Visit pass ID").fill("VIS-PRESCHEDULE-1");
  535 |   await page.getByRole("button", { name: "Find appointment" }).click();
  536 |   await expect(page.getByText(/Pass VIS-PRESCHEDULE-1/)).toBeVisible();
  537 |   await page.getByLabel(/I confirm the visitor in front of me/).check();
  538 |   await page.getByRole("button", { name: "Send verification code" }).click();
  539 |   await expect(page.getByText("A code was sent to the saved email address. The address is not shown here.")).toBeVisible();
  540 |   for (let index = 0; index < 6; index += 1) await page.locator(`#otp-${index}`).fill(String(index + 1));
  541 |   await page.getByRole("button", { name: "Verify" }).click();
  542 |   await page.getByLabel("Choose a visitor photo").setInputFiles({
  543 |     name: "synthetic-arrival.jpg", mimeType: "image/jpeg", buffer: Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2Q==", "base64"),
  544 |   });
  545 |   await page.getByRole("button", { name: "Use this photo" }).click();
  546 |   await page.getByRole("button", { name: "Complete check-in" }).click();
  547 |   await expect(page.getByText("Prescheduled visitor checked in.")).toBeVisible();
```