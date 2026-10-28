import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";

test("public host lookup projects no employee contact details and keeps tenant filters", async () => {
  const service = await fs.readFile(new URL("../services/visitorService.js", import.meta.url), "utf8");
  const start = service.indexOf("const getEmployeesService =");
  const end = service.indexOf("const getPublicBranchHostsService =", start);
  const query = service.slice(start, end);

  assert.match(query, /e\.id, e\.position/);
  assert.match(query, /u\.first_name, u\.last_name/);
  assert.match(query, /u\.organization_id = \$\{organizationId\}/);
  assert.match(query, /d\.organization_id = \$\{organizationId\}/);
  assert.doesNotMatch(query, /u\.email|u\.phone/);
});

test("public calendar status is neutral and does not query email or OAuth state", async () => {
  const controller = await fs.readFile(new URL("../contollers/employeeController.js", import.meta.url), "utf8");
  const start = controller.indexOf("export const getGoogleCalendarStatus =");
  const end = controller.indexOf("\n};", start) + 3;
  const handler = controller.slice(start, end);

  assert.doesNotMatch(handler, /req\.query\.email|google_calendar_connected\s*FROM|Host account not found/);
  assert.match(handler, /data: \{ google_calendar_connected: null \}/);

  const publicForm = await fs.readFile(new URL("../../client/src/pages/employee/PreSchedule.tsx", import.meta.url), "utf8");
  assert.doesNotMatch(publicForm, /useGetGoogleCalendarStatusQuery/);
  assert.match(publicForm, /The host must be an active organization member assigned to this branch/);
});

test("runtime uploads are excluded from Git and the backend Docker build context", async () => {
  const gitignore = await fs.readFile(new URL("../../.gitignore", import.meta.url), "utf8");
  const dockerignore = await fs.readFile(new URL("../.dockerignore", import.meta.url), "utf8");
  assert.match(gitignore, /server\/uploads/);
  assert.match(dockerignore, /uploads\//);
  assert.match(dockerignore, /\*\*\/uploads\/\*\*/);
});
