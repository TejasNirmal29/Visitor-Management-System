import test, { after } from "node:test";
import assert from "node:assert/strict";
import sql from "../db/database.js";

test("storage_used accurately tracks discrete bytes with bigint precision", async () => {
  const [org] = await sql`
    SELECT id, storage_used, plan_id 
    FROM "Organizations" 
    ORDER BY created_at ASC 
    LIMIT 1
  `;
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
  await sql.end({ timeout: 1 });
});
