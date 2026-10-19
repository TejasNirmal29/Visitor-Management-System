import dotenv from "dotenv";
import { Pool } from "pg";
import bcrypt from "bcryptjs";
import { fileURLToPath } from "url";
import { dirname, join } from "path";

const seedDir = dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: join(seedDir, "..", process.env.NODE_ENV === "production" ? ".env.production" : ".env"), override: true });

if (process.env.NODE_ENV === "production") {
  throw new Error("This demo seed is for local development only.");
}

const connectionString = process.env.POSTGRES_URL || (() => {
  const host = process.env.POSTGRES_HOST || process.env.DB_HOST || "localhost";
  const port = process.env.POSTGRES_PORT || process.env.DB_PORT || "5432";
  const database = process.env.POSTGRES_DB || process.env.DB_NAME;
  const user = process.env.POSTGRES_USER || process.env.DB_USER;
  const password = process.env.POSTGRES_PASSWORD || process.env.DB_PASSWORD;
  if (!database || !user || !password) throw new Error("Database connection settings are incomplete.");
  return `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${port}/${database}`;
})();

const databaseHost = new URL(connectionString).hostname;
if (!["localhost", "127.0.0.1", "::1"].includes(databaseHost)) {
  throw new Error("This demo seed only runs against a local PostgreSQL database.");
}

const pool = new Pool({ connectionString });
const demoPassword = process.env.ABC_TECH_DEMO_PASSWORD || "VisitMI-Demo-2026!";

const branches = [
  {
    name: "Main Branch",
    address: "ABC Technologies, Main Office",
    city: "Bengaluru",
    state: "Karnataka",
    country: "India",
    pincode: "560001",
    gates: ["Main Entrance", "Staff Entrance"],
    people: [
      { first_name: "Aarav", last_name: "Sharma", email: "aarav.sharma@abc-technologies.test", phone: "919900001101", role: "employee", department: "Engineering", position: "Software Engineer" },
      { first_name: "Diya", last_name: "Nair", email: "diya.nair@abc-technologies.test", phone: "919900001102", role: "employee", department: "Human Resources", position: "HR Specialist" },
      { first_name: "Kabir", last_name: "Mehta", email: "kabir.mehta@abc-technologies.test", phone: "919900001103", role: "user", department: "Operations", position: "Operations Coordinator", access_role: "staff" },
      { first_name: "Neha", last_name: "Rao", email: "neha.rao@abc-technologies.test", phone: "919900001104", role: "user", department: "Security", position: "Gate Operator", access_role: "staff", gate: "Main Entrance" },
    ],
  },
  {
    name: "Pune Branch",
    address: "Baner Road, Business District",
    city: "Pune",
    state: "Maharashtra",
    country: "India",
    pincode: "411045",
    gates: ["Reception Gate", "Loading Bay"],
    people: [
      { first_name: "Ishaan", last_name: "Kulkarni", email: "ishaan.kulkarni@abc-technologies.test", phone: "919900002101", role: "employee", department: "Engineering", position: "QA Engineer" },
      { first_name: "Ananya", last_name: "Desai", email: "ananya.desai@abc-technologies.test", phone: "919900002102", role: "employee", department: "Finance", position: "Accountant" },
      { first_name: "Rohan", last_name: "Patil", email: "rohan.patil@abc-technologies.test", phone: "919900002103", role: "user", department: "Operations", position: "Office Coordinator", access_role: "staff" },
      { first_name: "Maya", last_name: "Joshi", email: "maya.joshi@abc-technologies.test", phone: "919900002104", role: "user", department: "Security", position: "Gate Operator", access_role: "staff", gate: "Reception Gate" },
    ],
  },
];

async function seed() {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const organizationResult = await client.query(
      `SELECT o.id, o.name, o.plan_id, p.no_of_users, p.no_of_branches
       FROM public."Organizations" o
       JOIN public."Users" admin ON admin.id = o.org_admin_id
       JOIN public."Plans" p ON p.id = o.plan_id
       WHERE (o.slug = $1 OR lower(o.name) LIKE lower($2))
         AND admin.role = 'admin' AND o.is_active IS TRUE AND p.is_active IS TRUE
       FOR UPDATE OF o`,
      ["abc-tech", "%ABC Technologies%"],
    );
    if (organizationResult.rowCount !== 1) {
      throw new Error("Expected exactly one active ABC Technologies organization with an organization admin.");
    }
    const organization = organizationResult.rows[0];

    // The organization admin can manage every branch without a branch membership.
    await client.query(
      `DELETE FROM public."BranchMemberships" bm
       USING public."Users" u
       WHERE bm.user_id = u.id AND bm.organization_id = $1
         AND u.organization_id = $1 AND u.role = 'admin'`,
      [organization.id],
    );

    const existingBranchesResult = await client.query(
      `SELECT id, name FROM public."Branches" WHERE organization_id = $1 AND is_active IS TRUE`,
      [organization.id],
    );
    const existingNames = new Set(existingBranchesResult.rows.map((branch) => branch.name.trim().toLowerCase()));
    const newBranchCount = branches.filter((branch) => !existingNames.has(branch.name.toLowerCase())).length;
    if (organization.no_of_branches != null && existingBranchesResult.rowCount + newBranchCount > organization.no_of_branches) {
      throw new Error(`The current plan allows ${organization.no_of_branches} active branch(es); this seed needs ${existingBranchesResult.rowCount + newBranchCount}. Upgrade the plan before seeding.`);
    }

    const allPeople = branches.flatMap((branch) => branch.people);
    const uniqueEmails = [...new Set(allPeople.map((person) => person.email.toLowerCase()))];
    const existingSeedUsersResult = await client.query(
      `SELECT lower(email) AS email FROM public."Users" WHERE organization_id = $1 AND lower(email) = ANY($2::text[])`,
      [organization.id, uniqueEmails],
    );
    const existingSeedEmails = new Set(existingSeedUsersResult.rows.map((row) => row.email));
    const projectedStaffCountResult = await client.query(
      `SELECT count(*)::int AS used FROM public."Users" u
       WHERE u.organization_id = $1 AND u.role IN ('employee', 'user') AND u.is_active IS TRUE
         AND NOT EXISTS (SELECT 1 FROM public."BranchMemberships" bm WHERE bm.user_id = u.id AND bm.access_role = 'branch_admin')`,
      [organization.id],
    );
    const projectedStaffCount = projectedStaffCountResult.rows[0].used + uniqueEmails.filter((email) => !existingSeedEmails.has(email)).length;
    if (organization.no_of_users != null && projectedStaffCount > organization.no_of_users) {
      throw new Error(`The current plan allows ${organization.no_of_users} staff account(s); this seed would use ${projectedStaffCount}. Upgrade the plan before seeding.`);
    }

    const departments = new Map();
    for (const person of allPeople) {
      const result = await client.query(
        `INSERT INTO public."Departments" (name, organization_id)
         VALUES ($1, $2)
         ON CONFLICT (organization_id, (LOWER(name)))
           WHERE organization_id IS NOT NULL AND name IS NOT NULL
         DO UPDATE SET name = EXCLUDED.name
         RETURNING id`,
        [person.department, organization.id],
      );
      departments.set(person.department, result.rows[0].id);
    }

    const passwordHash = await bcrypt.hash(demoPassword, 10);
    const totals = { branches: 0, employeeProfiles: 0, loginAccounts: 0, gateOperators: 0 };

    for (const branchSeed of branches) {
      const branchResult = await client.query(
        `INSERT INTO public."Branches" (organization_id, name, address, city, state, country, pincode, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, $7, true)
         ON CONFLICT (organization_id, (lower(btrim(name))))
         DO UPDATE SET address = EXCLUDED.address, city = EXCLUDED.city, state = EXCLUDED.state,
                       country = EXCLUDED.country, pincode = EXCLUDED.pincode, is_active = true, updated_at = now()
         RETURNING id, name`,
        [organization.id, branchSeed.name, branchSeed.address, branchSeed.city, branchSeed.state, branchSeed.country, branchSeed.pincode],
      );
      const branch = branchResult.rows[0];
      totals.branches += 1;

      const gates = new Map();
      for (const gateName of branchSeed.gates) {
        const gateResult = await client.query(
          `INSERT INTO public."Gates" (organization_id, branch_id, name, is_active)
           VALUES ($1, $2, $3, true)
           ON CONFLICT (branch_id, (lower(btrim(name))))
           DO UPDATE SET is_active = true, updated_at = now()
           RETURNING id, name`,
          [organization.id, branch.id, gateName],
        );
        gates.set(gateResult.rows[0].name, gateResult.rows[0].id);
      }

      for (const person of branchSeed.people) {
        const userResult = await client.query(
          `INSERT INTO public."Users" AS existing_user
             (first_name, last_name, email, phone, role, password, organization_id, is_active, is_verified)
           VALUES ($1, $2, $3, $4::bigint, $5, $6, $7, true, true)
           ON CONFLICT (email) DO UPDATE
             SET first_name = EXCLUDED.first_name, last_name = EXCLUDED.last_name,
                 phone = EXCLUDED.phone, password = EXCLUDED.password,
                 is_active = true, is_verified = true
           WHERE existing_user.organization_id = EXCLUDED.organization_id
             AND existing_user.role = EXCLUDED.role
           RETURNING id, role`,
          [person.first_name, person.last_name, person.email, person.phone, person.role, passwordHash, organization.id],
        );
        if (!userResult.rows[0]) throw new Error(`Refusing to repurpose an existing account: ${person.email}`);
        const user = userResult.rows[0];
        if (person.role === "user") totals.loginAccounts += 1;

        const employeeUpdate = await client.query(
          `UPDATE public."Employee"
           SET company = $1, department = $2, position = $3, organization_id = $5
           WHERE user_id = $4 AND organization_id = $5
           RETURNING id`,
          [organization.name, departments.get(person.department), person.position, user.id, organization.id],
        );
        if (employeeUpdate.rowCount === 0) {
          await client.query(
            `INSERT INTO public."Employee" (company, department, position, user_id, organization_id)
             VALUES ($1, $2, $3, $4, $5)`,
            [organization.name, departments.get(person.department), person.position, user.id, organization.id],
          );
        }
        totals.employeeProfiles += 1;

        const accessRole = person.access_role || "staff";
        await client.query(
          `INSERT INTO public."BranchMemberships" (user_id, organization_id, branch_id, access_role)
           VALUES ($1, $2, $3, $4)
           ON CONFLICT (user_id, branch_id) DO UPDATE
             SET access_role = EXCLUDED.access_role, updated_at = now()`,
          [user.id, organization.id, branch.id, accessRole],
        );

        await client.query(
          `DELETE FROM public."GateAssignments" WHERE user_id = $1 AND branch_id = $2`,
          [user.id, branch.id],
        );
        if (person.gate) {
          const gateId = gates.get(person.gate);
          if (!gateId) throw new Error(`Unknown gate ${person.gate} for ${person.email}`);
          await client.query(
            `INSERT INTO public."GateAssignments" (user_id, organization_id, branch_id, gate_id)
             VALUES ($1, $2, $3, $4)
             ON CONFLICT (user_id, gate_id) DO NOTHING`,
            [user.id, organization.id, branch.id, gateId],
          );
          totals.gateOperators += 1;
        }
      }
    }

    await client.query("COMMIT");
    console.log(`Seeded ${organization.name}: ${totals.branches} branches, ${totals.employeeProfiles} employee profiles, ${totals.loginAccounts} login-enabled team accounts, ${totals.gateOperators} gate operators.`);
    console.log("No branch manager account was created. The organization admin remains organization-wide.");
    console.log(`Shared local demo password for the seeded login-enabled users: ${demoPassword}`);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}

seed().catch((error) => {
  console.error(`ABC Technologies seed failed: ${error.message}`);
  process.exitCode = 1;
});
