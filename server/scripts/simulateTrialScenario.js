import sql from "../db/database.js";

const [action, targetName = "Tanishq04"] = process.argv.slice(2);

async function run() {
  if (!action || !["status", "expire", "inflate-seats", "reset-trial"].includes(action)) {
    console.log(`
Usage: node server/scripts/simulateTrialScenario.js <action> [organizationName]

Available actions:
  status         Check current organization status, limits, and dates
  expire         Expire the trial (subscription_ends_on = yesterday, cancels active subs)
  inflate-seats  Add extra staff and admin accounts to trigger quota violations for Basic
  reset-trial    Reset organization to active 30-day trial (+30 days from today)

Examples:
  node server/scripts/simulateTrialScenario.js status Tanishq04
  node server/scripts/simulateTrialScenario.js expire Tanishq04
  node server/scripts/simulateTrialScenario.js inflate-seats Tanishq04
  node server/scripts/simulateTrialScenario.js reset-trial Tanishq04
`);
    process.exit(0);
  }

  const [org] = await sql`
    SELECT id, name, plan_id, subscription_ends_on, is_active
    FROM "Organizations"
    WHERE name ILIKE ${targetName}
    LIMIT 1
  `;

  if (!org) {
    console.error(`❌ Organization "${targetName}" not found in database.`);
    const recent = await sql`SELECT name, created_at FROM "Organizations" ORDER BY created_at DESC LIMIT 5`;
    console.log("Recent organizations:", recent.map(r => r.name).join(", "));
    process.exit(1);
  }

  if (action === "status") {
    const [plan] = await sql`SELECT id, name, type, no_of_users, no_of_admins FROM "Plans" WHERE id = ${org.plan_id}`;
    const [staff] = await sql`SELECT COUNT(*)::int AS count FROM "Users" WHERE organization_id = ${org.id} AND role = 'employee' AND is_active IS TRUE`;
    const [admins] = await sql`SELECT COUNT(*)::int AS count FROM "Users" WHERE organization_id = ${org.id} AND role = 'admin' AND is_active IS TRUE`;
    const [subs] = await sql`SELECT status, razorpay_subscription_id, start_at FROM "OrganizationSubscriptions" WHERE organization_id = ${org.id} ORDER BY created_at DESC LIMIT 1`;

    const endsOnStr = org.subscription_ends_on ? new Date(org.subscription_ends_on).toISOString().slice(0, 10) : "N/A";
    const todayStr = new Date().toISOString().slice(0, 10);
    const isExpired = org.subscription_ends_on && endsOnStr < todayStr;

    console.log("\n=======================================================");
    console.log(`🏢 Organization:     ${org.name} (${org.id})`);
    console.log(`📦 Plan:             ${plan?.name ?? "Custom"} (${plan?.type})`);
    console.log(`📅 Subscription Ends: ${endsOnStr} ${isExpired ? "🔴 EXPIRED" : "🟢 ACTIVE"}`);
    console.log(`👥 Active Staff:     ${staff.count} (Basic limit: 5)`);
    console.log(`🛡️  Active Admins:    ${admins.count} (Basic limit: 1)`);
    console.log(`💳 Razorpay Status:  ${subs?.status ?? "None"} (${subs?.razorpay_subscription_id ?? "No Mandate"})`);
    console.log("=======================================================\n");
    process.exit(0);
  }

  if (action === "expire") {
    await sql`
      UPDATE "Organizations"
      SET subscription_ends_on = CURRENT_DATE - 1
      WHERE id = ${org.id}
    `;
    await sql`
      UPDATE "OrganizationSubscriptions"
      SET status = 'expired'
      WHERE organization_id = ${org.id}
    `;
    console.log(`\n✅ [EXPIRE SUCCESS]: ${org.name} has been placed into the Expired Paywall!`);
    console.log("   • subscription_ends_on is now yesterday.");
    console.log("   • Staff members are locked out.");
    console.log("   • Organization admin will be routed to /org/settings?section=billing on login.\n");
    process.exit(0);
  }

  if (action === "inflate-seats") {
    // Insert 6 test employees
    for (let i = 1; i <= 6; i++) {
      const email = `qa_staff_${i}_${Date.now()}@test.com`;
      await sql`
        INSERT INTO "Users" (id, organization_id, email, first_name, last_name, role, is_active, password)
        VALUES (gen_random_uuid(), ${org.id}, ${email}, ${"Staff" + i}, 'QA-Test', 'employee', true, '$2b$10$abcdefghijklmnopqrstuu')
        ON CONFLICT DO NOTHING
      `;
    }
    // Insert 1 extra admin
    const adminEmail = `qa_admin2_${Date.now()}@test.com`;
    await sql`
      INSERT INTO "Users" (id, organization_id, email, first_name, last_name, role, is_active, password)
      VALUES (gen_random_uuid(), ${org.id}, ${adminEmail}, 'QA-Admin2', 'QA-Test', 'admin', true, '$2b$10$abcdefghijklmnopqrstuu')
      ON CONFLICT DO NOTHING
    `;
    console.log(`\n✅ [INFLATE SUCCESS]: Added 6 staff and 1 extra admin to ${org.name}!`);
    console.log("   • Total active staff now exceeds 5.");
    console.log("   • Total active admins now exceeds 1.");
    console.log("   • Clicking [Choose Basic] will now trigger the 'Usage Exceeds Plan Limits' guardrail modal.\n");
    process.exit(0);
  }

  if (action === "reset-trial") {
    const [businessPlan] = await sql`SELECT id FROM "Plans" WHERE lower(type) = 'business' AND billing_interval = 'month' AND is_active IS TRUE AND is_public IS TRUE LIMIT 1`;
    await sql`
      UPDATE "Organizations"
      SET plan_id = ${businessPlan.id},
          subscription_ends_on = CURRENT_DATE + interval '30 days'
      WHERE id = ${org.id}
    `;
    await sql`
      DELETE FROM "OrganizationSubscriptions"
      WHERE organization_id = ${org.id}
    `;
    // Clean up any temporary QA test users created during inflation
    await sql`
      DELETE FROM "Users"
      WHERE organization_id = ${org.id}
        AND (email ILIKE '%qa_staff%' OR email ILIKE '%qa_admin%')
    `;
    console.log(`\n✅ [RESET SUCCESS]: ${org.name} reset to active 30-Day Business trial!`);
    console.log("   • Assigned to active public Business plan:", businessPlan.id);
    console.log("   • subscription_ends_on set to 30 days from today.");
    console.log("   • Workspace is fully unlocked in trial mode.\n");
    process.exit(0);
  }
}

run().catch((err) => {
  console.error("Error executing script:", err);
  process.exit(1);
});
