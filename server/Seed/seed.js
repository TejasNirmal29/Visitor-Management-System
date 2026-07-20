import dotenv from "dotenv";
import { Pool } from "pg";
import bcrypt from "bcryptjs";

dotenv.config({
  path: process.env.NODE_ENV === "production" ? "./.env.production" : "./.env",
  override: true,
});

const getConnectionString = () => {
  if (process.env.POSTGRES_URL) return process.env.POSTGRES_URL;
  // Do not use DATABASE_URL; prefer explicit POSTGRES_* env vars for security

  const host = process.env.POSTGRES_HOST || process.env.DB_HOST || "localhost";
  const port = process.env.POSTGRES_PORT || process.env.DB_PORT || "5432";
  const database = process.env.POSTGRES_DB || process.env.DB_NAME;
  const user = process.env.POSTGRES_USER || process.env.DB_USER;
  const password = process.env.POSTGRES_PASSWORD || process.env.DB_PASSWORD;

  if (!host || !port || !database || !user || !password) {
    throw new Error(
      "Database connection environment variables are not fully defined.",
    );
  }

  return `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${port}/${database}`;
};

const pool = new Pool({
  connectionString: getConnectionString(),
});

async function seed() {
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const defaultPassword = process.env.SEED_DEFAULT_PASSWORD || "Password123";
    const seedUsers = [
      {
        key: "superAdmin",
        first_name: process.env.SEED_SUPER_ADMIN_FIRST_NAME || "Platform",
        last_name: process.env.SEED_SUPER_ADMIN_LAST_NAME || "Admin",
        email:
          process.env.SEED_SUPER_ADMIN_EMAIL || "rupeshchincholkar07@gmail.com",
        phone: process.env.SEED_SUPER_ADMIN_PHONE || "9999999991",
        role: "super_admin",
        password: process.env.SEED_SUPER_ADMIN_PASSWORD || defaultPassword,
        birth_date: "1990-01-15",
        organization_id: null,
      },
      {
        key: "orgAdmin",
        first_name: process.env.SEED_ORG_ADMIN_FIRST_NAME || "Nimbus",
        last_name: process.env.SEED_ORG_ADMIN_LAST_NAME || "Admin",
        email:
          process.env.SEED_ORG_ADMIN_EMAIL || "rupeshchincholkar689@gmail.com",
        phone: process.env.SEED_ORG_ADMIN_PHONE || "9999999992",
        role: "admin",
        password: process.env.SEED_ORG_ADMIN_PASSWORD || defaultPassword,
        birth_date: "1992-08-20",
      },
      {
        key: "user",
        first_name: process.env.SEED_USER_FIRST_NAME || "Reception",
        last_name: process.env.SEED_USER_LAST_NAME || "User",
        email: process.env.SEED_USER_EMAIL || "rupeshchincholkar689@gmail.com",
        phone: process.env.SEED_USER_PHONE || "9999999993",
        role: "user",
        password: process.env.SEED_USER_PASSWORD || "Pass@123",
        birth_date: "1995-05-10",
      },
    ];

    const planResult = await client.query(
      `SELECT id FROM public."Plans" WHERE type = 'business' LIMIT 1`,
    );
    let planId = planResult.rows[0]?.id;

    if (!planId) {
      const insertedPlan = await client.query(
        `
          INSERT INTO public."Plans"
            (name, type, no_of_users, no_of_visitors, storage_gb, features, price, is_active)
          VALUES
            ($1, 'business', 25, 10000, 60, $2::jsonb, 2999, true)
          RETURNING id
        `,
        [
          "Business",
          JSON.stringify({
            walk_in_check_in: true,
            pre_schedule_check_in: true,
            email_notifications: true,
            audit_logs: true,
            role_based_access: true,
            mfa_security: true,
          }),
        ],
      );
      planId = insertedPlan.rows[0].id;
    }

    const orgResult = await client.query(
      `SELECT id FROM public."Organizations" WHERE slug = $1 LIMIT 1`,
      ["nimbus"],
    );
    let organizationId = orgResult.rows[0]?.id;

    if (!organizationId) {
      const insertedOrg = await client.query(
        `
          INSERT INTO public."Organizations"
            (
              plan_id, name, contact_person, phone, email, gstin, address,
              city, state, country, pincode, is_active, slug
            )
          VALUES
            ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, true, $12)
          RETURNING id
        `,
        [
          planId,
          "Nimbus Labs",
          "Nimbus Admin",
          "9123456780",
          "orgadmin@visitmi.local",
          "29AABCT1332L1ZV",
          "88 Tech Hub",
          "Bengaluru",
          "Karnataka",
          "India",
          "560001",
          "nimbus",
        ],
      );
      organizationId = insertedOrg.rows[0].id;
    } else {
      await client.query(
        `
          UPDATE public."Organizations"
          SET plan_id = $1, is_active = true
          WHERE id = $2
        `,
        [planId, organizationId],
      );
    }

    const seeded = {};

    for (const seedUser of seedUsers) {
      const password = await bcrypt.hash(seedUser.password, 10);
      const organization =
        seedUser.role === "super_admin" ? null : organizationId;
      const result = await client.query(
        `
          INSERT INTO public."Users"
            (
              first_name, last_name, email, phone, role, password,
              birth_date, organization_id
            )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
          ON CONFLICT (email) DO UPDATE
          SET first_name = EXCLUDED.first_name,
              last_name = EXCLUDED.last_name,
              phone = EXCLUDED.phone,
              role = EXCLUDED.role,
              password = EXCLUDED.password,
              birth_date = EXCLUDED.birth_date,
              organization_id = EXCLUDED.organization_id
          RETURNING id, email, role
        `,
        [
          seedUser.first_name,
          seedUser.last_name,
          seedUser.email.toLowerCase(),
          seedUser.phone,
          seedUser.role,
          password,
          seedUser.birth_date,
          organization,
        ],
      );
      seeded[seedUser.key] = result.rows[0];
    }

    await client.query(
      `
        UPDATE public."Organizations"
        SET org_admin_id = $1
        WHERE id = $2
      `,
      [seeded.orgAdmin.id, organizationId],
    );

    await client.query(
      `
        INSERT INTO public."Receptionist" (user_id)
        SELECT $1
        WHERE NOT EXISTS (
          SELECT 1 FROM public."Receptionist" WHERE user_id = $1
        )
      `,
      [seeded.user.id],
    );

    await client.query("COMMIT");
    console.log("✅ Authentication demo data seeded successfully");
    console.log(`   Super admin: ${seeded.superAdmin.email} / ${seedUsers[0].password}`);
    console.log(`   Org admin:   ${seeded.orgAdmin.email} / ${seedUsers[1].password}`);
    console.log(`   User:        ${seeded.user.email} / ${seedUsers[2].password}`);
    console.log("   MFA starts disabled; each user enrolls from Settings.");
  } catch (err) {
    await client.query("ROLLBACK");
    console.error("❌ Seed failed:", err);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

seed();
