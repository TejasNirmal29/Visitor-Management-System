import dotenv from "dotenv";
import { Pool } from "pg";
import bcrypt from "bcryptjs";
import { logSafeError } from "../utils/safeLogger.js";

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

    const requiredCredentials = [
      "SEED_ADMIN1_EMAIL",
      "SEED_ADMIN1_PASSWORD",
      "SEED_ADMIN2_EMAIL",
      "SEED_ADMIN2_PASSWORD",
    ];
    const missingCredentials = requiredCredentials.filter((key) => !process.env[key]?.trim());
    if (missingCredentials.length) {
      throw new Error(`Set explicit seed credentials before running db:seed: ${missingCredentials.join(", ")}`);
    }

    const seedUsers = [
      {
        key: "superAdmin",
        first_name: process.env.SEED_ADMIN1_FIRST_NAME || "Super",
        last_name: process.env.SEED_ADMIN1_LAST_NAME || "Admin",
        email: process.env.SEED_ADMIN1_EMAIL.trim().toLowerCase(),
        phone: process.env.SEED_ADMIN1_PHONE || 9999999991,
        role: "super_admin",
        password: process.env.SEED_ADMIN1_PASSWORD,
      },
      {
        key: "orgAdmin",
        first_name: process.env.SEED_ADMIN2_FIRST_NAME || "Organization",
        last_name: process.env.SEED_ADMIN2_LAST_NAME || "Admin",
        email: process.env.SEED_ADMIN2_EMAIL.trim().toLowerCase(),
        phone: process.env.SEED_ADMIN2_PHONE || 9999999992,
        role: "admin",
        password: process.env.SEED_ADMIN2_PASSWORD,
      },
    ];

    const demoPlans = [
      {
        type: "basic",
        name: "Basic",
        no_of_users: 5,
        no_of_admins: 1,
        no_of_visitors: 1000,
        storage_gb: null,
        price: 999,
        list_price: 1499,
        billing_interval: "month",
        trial_days: 30,
        support: "48/hrs Support",
        description: "Experience Visit MI firsthand with essential visitor management features before choosing the right plan for your organization.",
        features: {
          walk_in_check_in: true,
          pre_schedule_check_in: true,
          email_notifications: true,
          basic_visitor_reports: true,
          role_based_access: true,
          mfa_security: true,
        },
      },
      {
        type: "business",
        name: "Business",
        no_of_users: 25,
        no_of_admins: 5,
        no_of_visitors: 5000,
        storage_gb: null,
        price: 2499,
        list_price: null,
        billing_interval: "month",
        trial_days: 0,
        support: "24/hrs Support",
        description: "Advanced modules for growing organizations that need enhanced security, automation, and operational control.",
        features: {
          walk_in_check_in: true,
          pre_schedule_check_in: true,
          email_notifications: true,
          basic_visitor_reports: true,
          audit_logs: true,
          role_based_access: true,
          mfa_security: true,
          smart_reports: true,
          live_chat: true,
        },
      },
      {
        type: "enterprise",
        name: "Enterprise",
        no_of_users: null,
        no_of_admins: null,
        no_of_visitors: null,
        storage_gb: null,
        price: 4999,
        list_price: null,
        billing_interval: "month",
        trial_days: 0,
        support: "8/5 Dedicated Support",
        description: "A comprehensive, enterprise-grade solution with advanced integrations, analytics, customization, and maximum scalability.",
        features: {
          walk_in_check_in: true,
          pre_schedule_check_in: true,
          email_notifications: true,
          audit_logs: true,
          role_based_access: true,
          mfa_security: true,
          smart_reports: true,
          live_chat: true,
        },
      },
    ];

    let planId = null;

    for (const plan of demoPlans) {
      const planResult = await client.query(
        `SELECT id FROM public."Plans" WHERE lower(type) = lower($1) AND billing_interval = $2 AND is_public IS TRUE AND is_active IS TRUE LIMIT 1`,
        [plan.type, plan.billing_interval],
      );
      const existingPlanId = planResult.rows[0]?.id;

      if (!existingPlanId) {
        const insertedPlan = await client.query(
          `
            INSERT INTO public."Plans"
              (
                name, type, no_of_users, no_of_admins, no_of_visitors,
                storage_gb, features, description, support, price, list_price,
                billing_interval, trial_days, is_active, is_public
              )
            VALUES
              ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10, $11, $12, $13, true, true)
            ON CONFLICT (lower(type), billing_interval) WHERE is_public IS TRUE AND is_active IS TRUE
            DO UPDATE SET
              name = EXCLUDED.name,
              price = EXCLUDED.price,
              list_price = EXCLUDED.list_price,
              features = EXCLUDED.features,
              description = EXCLUDED.description,
              support = EXCLUDED.support
            RETURNING id
          `,
          [
            plan.name,
            plan.type,
            plan.no_of_users,
            plan.no_of_admins,
            plan.no_of_visitors,
            plan.storage_gb,
            JSON.stringify(plan.features),
            plan.description,
            plan.support,
            plan.price,
            plan.list_price,
            plan.billing_interval,
            plan.trial_days,
          ],
        );
        if (plan.type === "business") {
          planId = insertedPlan.rows[0].id;
        }
      } else {
        await client.query(
          `
            UPDATE public."Plans"
            SET
              name = $2,
              no_of_users = $3,
              no_of_admins = $4,
              no_of_visitors = $5,
              storage_gb = $6,
              features = $7::jsonb,
              description = $8,
              support = $9,
              price = $10,
              list_price = $11,
              billing_interval = $12,
              trial_days = $13,
              is_active = true
            WHERE id = $1
          `,
          [
            existingPlanId,
            plan.name,
            plan.no_of_users,
            plan.no_of_admins,
            plan.no_of_visitors,
            plan.storage_gb,
            JSON.stringify(plan.features),
            plan.description,
            plan.support,
            plan.price,
            plan.list_price,
            plan.billing_interval,
            plan.trial_days,
          ],
        );
        if (plan.type === "business") {
          planId = existingPlanId;
        }
      }
    }

    if (!planId) {
      throw new Error('Business plan could not be seeded.');
    }

    const orgResult = await client.query(
      `SELECT id FROM public."Organizations" WHERE slug = $1 LIMIT 1`,
      ["nimbus"],
    );
    let organizationId = orgResult.rows[0]?.id;
    let organizationCreated = false;

    if (!organizationId) {
      const insertedOrg = await client.query(
        `
          INSERT INTO public."Organizations"
            (
              plan_id, name, contact_person, phone, email, gstin, address,
              city, state, country, pincode, is_active, slug, storage_used,
              updated_at
            )
          VALUES
            ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, true, $12, 0, now())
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
      organizationCreated = true;
    } else {
      await client.query(
        `
          UPDATE public."Organizations"
          SET plan_id = $1, is_active = true, updated_at = now()
          WHERE id = $2
        `,
        [planId, organizationId],
      );
    }

    if (organizationCreated) {
      await client.query(
        `
          INSERT INTO public."Departments" (name, organization_id)
          SELECT department.name, $1
          FROM unnest($2::text[]) AS department(name)
          ON CONFLICT (organization_id, (LOWER(name)))
            WHERE organization_id IS NOT NULL AND name IS NOT NULL
          DO NOTHING
        `,
        [organizationId, ["HR", "Admin", "Sales", "Marketing", "IT", "Purchase / Procurement", "Services", "Logistics", "Accounts"]],
      );
    }

    const seeded = {};

    for (const seedUser of seedUsers) {
      const password = await bcrypt.hash(seedUser.password, 10);
      const organization =
        seedUser.role === "super_admin" ? null : organizationId;
      const result = await client.query(
        `
          INSERT INTO public."Users" AS existing_user
            (
              first_name, last_name, email, phone, role, password,
              birth_date, organization_id, is_active, is_verified
            )
          VALUES ($1, $2, $3, $4, $5, $6, $7, $8, true, true)
          ON CONFLICT (email) DO UPDATE
          SET first_name = EXCLUDED.first_name,
              last_name = EXCLUDED.last_name,
              phone = EXCLUDED.phone,
              role = EXCLUDED.role,
              password = EXCLUDED.password,
              birth_date = EXCLUDED.birth_date,
              organization_id = EXCLUDED.organization_id,
              is_active = EXCLUDED.is_active,
              is_verified = EXCLUDED.is_verified
          WHERE existing_user.role = EXCLUDED.role
            AND existing_user.organization_id IS NOT DISTINCT FROM EXCLUDED.organization_id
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
      if (!result.rows[0]) {
        throw new Error(`Refusing to change the existing account scope or role for ${seedUser.email}.`);
      }
      seeded[seedUser.key] = result.rows[0];
    }

    await client.query(
      `
        UPDATE public."Organizations"
        SET org_admin_id = $1, updated_at = now()
        WHERE id = $2
      `,
      [seeded.orgAdmin.id, organizationId],
    );

    await client.query("COMMIT");
    console.log("✅ Bootstrap accounts seeded successfully (passwords omitted).");
    console.log(`   Super admin: ${seeded.superAdmin.email}`);
    console.log(`   Organization admin: ${seeded.orgAdmin.email}`);
    console.log("   MFA starts disabled; each user enrolls from Settings.");
  } catch (err) {
    await client.query("ROLLBACK");
    logSafeError("seed_failed", err, { operation: "seed_database" });
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

seed();
