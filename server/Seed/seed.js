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
console.log(
  "Using database connection string:",
  process.env.POSTGRES_URL || "constructed string",
);

async function seed() {
  try {
    const seedUsers = [
      {
        first_name: process.env.SEED_ADMIN1_FIRST_NAME || "Super",
        last_name: process.env.SEED_ADMIN1_LAST_NAME || "Admin",
        email: process.env.SEED_ADMIN1_EMAIL|| "manjusha.racca@gmail.com",
        phone: process.env.SEED_ADMIN1_PHONE || 9999999991,
        role: process.env.SEED_ADMIN1_ROLE || "super_admin",
        password: process.env.SEED_ADMIN1_PASSWORD || "Admin@123",
      },
      {
        first_name: process.env.SEED_ADMIN2_FIRST_NAME || "System",
        last_name: process.env.SEED_ADMIN2_LAST_NAME || "Admin",
        email: process.env.SEED_ADMIN2_EMAIL|| "mgkmovies.m@gmail.com",
        phone: process.env.SEED_ADMIN2_PHONE || 9999999992,
        role: process.env.SEED_ADMIN2_ROLE || "user",
        password: process.env.SEED_ADMIN2_PASSWORD || "Admin@123",
      },
    ];

    const hashedPasswords = await Promise.all(
      seedUsers.map((user) => bcrypt.hash(user.password, 10)),
    );

    await pool.query(
      `
      INSERT INTO public."Users"
      (
        first_name,
        last_name,
        email,
        phone,
        role,
        password
      )
      VALUES
      ($1,$2,$3,$4,$5,$6),
      ($7,$8,$9,$10,$11,$12)
      ON CONFLICT (email) DO UPDATE
      SET first_name = EXCLUDED.first_name,
          last_name = EXCLUDED.last_name,
          phone = EXCLUDED.phone,
          role = EXCLUDED.role,
          password = EXCLUDED.password;
      `,
      [
        seedUsers[0].first_name,
        seedUsers[0].last_name,
        seedUsers[0].email,
        seedUsers[0].phone,
        seedUsers[0].role,
        hashedPasswords[0],
        seedUsers[1].first_name,
        seedUsers[1].last_name,
        seedUsers[1].email,
        seedUsers[1].phone,
        seedUsers[1].role,
        hashedPasswords[1],
      ],
    );

    console.log("✅ Admin users seeded successfully");
  } catch (err) {
    console.error("❌ Seed failed:", err);
    process.exit(1);
  } finally {
    await pool.end();
    process.exit(0);
  }
}

seed();
