import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";

test("local initialization and deployment apply the same transactional migrations before concurrent indexes", async () => {
  const init = await fs.readFile(new URL("../db/init.js", import.meta.url), "utf8");
  const workflow = await fs.readFile(new URL("../../.github/workflows/deploy.yml", import.meta.url), "utf8");
  const migrations = [
    "001_security_and_constraints.sql",
    "003_employee_vehicles.sql",
    "004_employee_tenant_backfill.sql",
    "005_validate_appointment_constraints.sql",
    "006_appointment_approval_tokens.sql",
    "007_tenant_relationship_constraints.sql",
  ];

  let lastInitIndex = -1;
  let lastWorkflowIndex = -1;
  for (const migration of migrations) {
    const initIndex = init.indexOf(migration);
    const workflowIndex = workflow.indexOf(migration);
    assert.ok(initIndex > lastInitIndex, `${migration} must be ordered in db/init.js`);
    assert.ok(workflowIndex > lastWorkflowIndex, `${migration} must be ordered in deploy.yml`);
    lastInitIndex = initIndex;
    lastWorkflowIndex = workflowIndex;
  }
  assert.ok(init.indexOf("applyConcurrentIndexes(client)") > lastInitIndex,
    "db/init.js must apply concurrent indexes after transactional migrations");
  assert.ok(workflow.indexOf("002_concurrent_indexes.sql") > lastWorkflowIndex,
    "deploy.yml must run migration 002 after transactional migrations");
});
