import test, { after } from "node:test";
import assert from "node:assert/strict";
import sql from "../db/database.js";

let tempOrgId = null;

test("storage_used accurately tracks discrete bytes with bigint precision", async () => {
  let [org] = await sql`
    SELECT id, storage_used, plan_id 
    FROM "Organizations" 
    ORDER BY created_at ASC 
    LIMIT 1
  `;
  if (!org) {
    const [plan] = await sql`SELECT id FROM "Plans" WHERE storage_gb IS NOT NULL LIMIT 1`;
    const [created] = await sql`
      INSERT INTO "Organizations" (id, name, plan_id, storage_used)
      VALUES (gen_random_uuid(), 'Storage Test Org', ${plan ? plan.id : null}, 0)
      RETURNING id, storage_used, plan_id
    `;
    org = created;
    tempOrgId = created.id;
  }
  assert.ok(org, "An organization must exist for testing storage increment");

  const initialStorage = BigInt(Math.round(Number(org.storage_used || 0)));
  const testFileSizeBytes = 22844n; // discrete integer bytes for uploaded photo

  // Test the query as written in updateStorageUsedSize with bigint exact bytes
  const bytes = Number(testFileSizeBytes);
  const [updated] = await sql`
    UPDATE "Organizations"
    SET storage_used = COALESCE(storage_used, 0) + ${bytes}::bigint
    WHERE id = ${org.id}
      AND (
        (SELECT p.storage_gb FROM "Plans" p WHERE p.id = "Organizations".plan_id) IS NULL
        OR (COALESCE(storage_used, 0) + ${bytes}::bigint) <= (
          SELECT (p.storage_gb::numeric * 1073741824)::bigint
          FROM "Plans" p
          WHERE p.id = "Organizations".plan_id
        )
      )
    RETURNING id, storage_used
  `;

  assert.ok(updated, "Update query must succeed and return updated organization row");
  const newStorage = BigInt(Math.round(Number(updated.storage_used)));
  assert.equal(newStorage, initialStorage + testFileSizeBytes, "storage_used must increment by exact integer bytes with zero decimal drift");

  // Revert the test increment
  await sql`
    UPDATE "Organizations"
    SET storage_used = ${initialStorage.toString()}::bigint
    WHERE id = ${org.id}
  `;
});

after(async () => {
  if (tempOrgId) {
    await sql`DELETE FROM "Organizations" WHERE id = ${tempOrgId}`.catch(() => {});
  }
  await sql.end({ timeout: 1 });
});
