# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: critical-journeys.spec.ts >> dashboard check-in with all mandatory rules submits successfully with photo and ID document
- Location: e2e\critical-journeys.spec.ts:1094:1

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
  1024 |   await page.getByLabel("Phone").fill("9876543212");
  1025 |   await page.locator("#department").click();
  1026 |   await page.getByRole("option", { name: "Engineering" }).click();
  1027 |   await page.getByRole("button", { name: "Add Employee" }).last().click();
  1028 |   await expect.poll(() => employeePayload).toBeDefined();
  1029 |   expect(employeePayload?.department).toBe(departmentId);
  1030 |   expect(employeePayload?.vehicles).toEqual([]);
  1031 |   await expect(page.getByText("Employee added successfully")).toBeVisible();
  1032 | });
  1033 | 
  1034 | test("vehicle page modal supports cancel, save and reopening to add another vehicle", async ({ page }) => {
  1035 |   await installApiMocks(page);
  1036 |   await page.route("**/api/v1/admin/vehicles/employees**", async (route) => {
  1037 |     await route.fulfill({
  1038 |       status: 200,
  1039 |       contentType: "application/json",
  1040 |       body: JSON.stringify({ success: true, data: { data: [], pagination: { page: 1, limit: 50, total: 0, totalPages: 1 } }, message: "Synthetic employee vehicles" }),
  1041 |     });
  1042 |   });
  1043 |   await page.route("**/api/v1/admin/vehicles/visitors**", async (route) => {
  1044 |     await route.fulfill({
  1045 |       status: 200,
  1046 |       contentType: "application/json",
  1047 |       body: JSON.stringify({ success: true, data: { data: [], pagination: { page: 1, limit: 50, total: 0, totalPages: 1 } }, message: "Synthetic visitor vehicles" }),
  1048 |     });
  1049 |   });
  1050 |   await page.route("**/api/v1/admin/employees**", async (route) => {
  1051 |     await route.fulfill({
  1052 |       status: 200,
  1053 |       contentType: "application/json",
  1054 |       body: JSON.stringify({ success: true, data: { data: [{ id: hostId, full_name: "Asha Host", email: host.email }], pagination: { page: 1, limit: 50, total: 1, totalPages: 1 } }, message: "Synthetic employees" }),
  1055 |     });
  1056 |   });
  1057 |   await signInAsAdmin(page);
  1058 |   const vehicleListLoaded = page.waitForResponse((response) =>
  1059 |     new URL(response.url()).pathname === "/api/v1/admin/vehicles/employees" && response.ok(),
  1060 |   );
  1061 |   await page.goto("/org/vehicles");
  1062 |   await vehicleListLoaded;
  1063 |   await expect(page.getByRole("heading", { name: "Vehicle Management" })).toBeVisible();
  1064 |   const addVehicleButton = page.getByRole("button", { name: /Add employee/ });
  1065 |   await expect(addVehicleButton).toBeVisible();
  1066 |   await addVehicleButton.click();
  1067 |   await page.getByRole("dialog").locator('button[role="combobox"]').click();
  1068 |   await page.getByRole("button", { name: /Asha Host/ }).click();
  1069 |   await page.getByLabel("Vehicle registration number *").fill("bad");
  1070 |   await page.getByRole("button", { name: "Save", exact: true }).click();
  1071 |   await expect(page.getByRole("alert")).toContainText(/valid Indian registration/i);
  1072 |   await page.getByLabel("Vehicle registration number *").fill("KA01AB1234");
  1073 |   const saveButton = page.getByRole("button", { name: "Save", exact: true });
  1074 |   await expect(saveButton).toBeEnabled();
  1075 |   await saveButton.click();
  1076 |   await expect(page.getByRole("dialog")).toHaveCount(0);
  1077 | 
  1078 |   await page.getByRole("button", { name: /Add employee/ }).click();
  1079 |   await expect(page.getByLabel("Vehicle registration number *")).toHaveValue("");
  1080 |   await expect(page.getByRole("dialog").locator('button[role="combobox"]')).toContainText("Search and select an employee");
  1081 |   await page.getByRole("dialog").locator('button[role="combobox"]').click();
  1082 |   await page.getByRole("button", { name: /Asha Host/ }).click();
  1083 |   await page.getByLabel("Vehicle registration number *").fill("MH12EF1234");
  1084 |   await page.getByRole("button", { name: "Save", exact: true }).click();
  1085 |   await expect(page.getByRole("dialog")).toHaveCount(0);
  1086 | 
  1087 |   await page.getByRole("button", { name: /Add employee/ }).click();
  1088 |   await expect(page.getByLabel("Vehicle registration number *")).toHaveValue("");
  1089 |   await expect(page.getByRole("dialog").locator('button[role="combobox"]')).toContainText("Search and select an employee");
  1090 |   await page.getByRole("button", { name: "Cancel" }).click();
  1091 |   await expect(page.getByRole("dialog")).toHaveCount(0);
  1092 | });
  1093 | 
  1094 | test("dashboard check-in with all mandatory rules submits successfully with photo and ID document", async ({ page }) => {
  1095 |   const { calls, externalRequests } = await installApiMocks(page);
  1096 |   await page.route("**/api/v1/admin/my-organization", (route) => json(route, {
  1097 |     id: organizationId,
  1098 |     name: "Synthetic Organization",
  1099 |     slug: "example-org",
  1100 |     email: "org@example.invalid",
  1101 |     phone: "9876543210",
  1102 |     address: "Road",
  1103 |     city: "Pune",
  1104 |     state: "Maharashtra",
  1105 |     country: "India",
  1106 |     pincode: "411001",
  1107 |     gstin: "",
  1108 |     plan_id: "41000000-0000-4000-8000-000000000031",
  1109 |     features: { pre_schedule_check_in: true },
  1110 |     links: [],
  1111 |     checkin_form_config: {
  1112 |       require_id_document: true,
  1113 |       require_visitor_photo: true,
  1114 |       require_company: true,
  1115 |       require_laptop: true,
  1116 |       require_vehicle: true,
  1117 |       require_email: true,
  1118 |       require_phone: true,
  1119 |     },
  1120 |   }));
  1121 |   await signInAsAdmin(page);
  1122 |   await page.goto("/org/check-in");
  1123 |   const retakeButton = page.getByRole("button", { name: "Retake Photo" });
> 1124 |   await expect(retakeButton).toBeVisible();
       |                              ^ Error: expect(locator).toBeVisible() failed
  1125 |   await retakeButton.click();
  1126 |   await page.getByLabel("Choose a visitor photo").setInputFiles({
  1127 |     name: "synthetic-visitor.jpg",
  1128 |     mimeType: "image/jpeg",
  1129 |     buffer: Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2Q==", "base64"),
  1130 |   });
  1131 |   await page.getByRole("button", { name: "Use this photo" }).click();
  1132 |   await page.getByRole("combobox", { name: "Search and select a host" }).click();
  1133 |   await page.getByPlaceholder("Search by name, email, or phone…").fill("Asha");
  1134 |   await page.getByRole("option", { name: /Asha Host/ }).click();
  1135 |   await page.getByLabel("First Name").fill("Morgan");
  1136 |   await page.getByLabel("Last Name").fill("Checkin");
  1137 |   await page.getByLabel("Phone Number").fill("9876543210");
  1138 |   await page.getByLabel("Email Address").fill("morgan@example.com");
  1139 |   await page.getByLabel("Company Name").fill("Mandatory Co");
  1140 |   await page.getByPlaceholder("Meeting with local clients").fill("Annual review");
  1141 |   await page.getByRole("button", { name: "Verify Email" }).click();
  1142 |   for (let index = 0; index < 6; index += 1) {
  1143 |     await page.locator(`#otp-${index}`).fill(String(index + 1));
  1144 |   }
  1145 |   await page.getByRole("button", { name: "Verify", exact: true }).click();
  1146 |   await expect(page.getByText("Email verified.")).toBeVisible();
  1147 | 
  1148 |   // ID Document details
  1149 |   await page.locator('select[name="id_document_type"]').selectOption("aadhaar");
  1150 |   await page.locator('input[name="id_document_number"]').fill("123456789012");
  1151 |   await page.locator('input[type="file"][accept*="pdf"]').setInputFiles({
  1152 |     name: "aadhaar-card.jpg",
  1153 |     mimeType: "image/jpeg",
  1154 |     buffer: Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2Q==", "base64"),
  1155 |   });
  1156 | 
  1157 |   // Laptop details
  1158 |   await page.locator('input[name="make"]').fill("Dell");
  1159 |   await page.locator('input[name="model"]').fill("Latitude 5420");
  1160 |   await page.locator('input[name="serial_no"]').fill("DELL-SN-12345");
  1161 | 
  1162 |   // Vehicle details
  1163 |   await page.locator('input[name="vehicle_no"]').fill("MH12AB1234");
  1164 | 
  1165 |   const createAppointment = page.getByRole("button", { name: "Create Appointment" });
  1166 |   await createAppointment.click();
  1167 |   await expect(page.getByText("Visitor check-in completed.")).toBeVisible();
  1168 | 
  1169 |   const checkInCall = calls.find((call) => call.pathname.startsWith("/api/v1/visitors/check-in/"));
  1170 |   expect(checkInCall).toBeTruthy();
  1171 |   expect(externalRequests).toEqual([]);
  1172 | });
  1173 | 
  1174 | test("public check-in with all mandatory rules submits successfully with photo and ID document", async ({ page }) => {
  1175 |   const { calls, externalRequests } = await installApiMocks(page);
  1176 |   let submittedCheckInBody: string | null = null;
  1177 |   await page.route("**/api/v1/appointments/check-slug/example-org", async (route) => json(route, {
  1178 |     exists: true,
  1179 |     organization: {
  1180 |       id: organizationId,
  1181 |       name: "Synthetic Organization",
  1182 |       slug: "example-org",
  1183 |       is_active: true,
  1184 |       checkin_form_config: {
  1185 |         require_id_document: true,
  1186 |         require_visitor_photo: true,
  1187 |         require_company: true,
  1188 |         require_laptop: true,
  1189 |         require_vehicle: true,
  1190 |         require_email: true,
  1191 |         require_phone: true,
  1192 |       },
  1193 |     },
  1194 |   }));
  1195 |   await page.route("**/api/v1/visitors/check-in/example-org", async (route) => {
  1196 |     submittedCheckInBody = route.request().postDataBuffer()?.toString("utf8") ?? "";
  1197 |     await json(route, { success: true, message: "Checked in", data: { appointment: [], visitor: [] } });
  1198 |   });
  1199 | 
  1200 |   await page.goto("/visitor-check-in/example-org");
  1201 |   await page.getByRole("button", { name: "Start Check-In" }).click();
  1202 |   await page.getByLabel("Choose a visitor photo").setInputFiles({
  1203 |     name: "synthetic-public-visitor.jpg",
  1204 |     mimeType: "image/jpeg",
  1205 |     buffer: Buffer.from("/9j/4AAQSkZJRgABAQAAAQABAAD/2Q==", "base64"),
  1206 |   });
  1207 |   await page.getByRole("button", { name: "Use this photo" }).click();
  1208 |   await page.getByRole("button", { name: /I’m a new visitor/ }).click();
  1209 | 
  1210 |   // Step 1: Host and Basic Details
  1211 |   await page.getByRole("combobox", { name: "Search and select a host" }).click();
  1212 |   await page.getByPlaceholder("Search by name, email, or phone…").fill("Asha");
  1213 |   await page.getByRole("option", { name: /Asha Host/ }).click();
  1214 |   await page.getByLabel(/Purpose of visit/i).fill("Client Meeting");
  1215 |   await page.getByRole("button", { name: "Continue" }).click();
  1216 | 
  1217 |   // Step 1: Personal Contact Details & Email Verification
  1218 |   await expect(page.getByRole("heading", { name: "Personal Information" })).toBeVisible();
  1219 |   await page.getByLabel("First Name").fill("Alex");
  1220 |   await page.getByLabel("Last Name").fill("Public");
  1221 |   await page.getByLabel("Phone Number").fill("9876543210");
  1222 |   await page.getByLabel("Email Address").fill("alex@example.com");
  1223 |   await page.getByRole("button", { name: "Verify", exact: true }).click();
  1224 |   for (let index = 0; index < 6; index += 1) await page.locator(`#otp-${index}`).fill(String(index + 1));
```