// import postgres from "postgres";
// import dotenv from "dotenv";
// dotenv.config({
//   path: process.env.NODE_ENV === "production" ? "./.env.production" : "./.env",
//   override: true,
// });

// // console.log("process.env.DATABASE_URL", process.env.DATABASE_URL)
// const connectionString = process.env.DATABASE_URL;
// if (!connectionString) {
//   console.error("❌ DATABASE_URL is not set in environment variables.");
//   process.exit(1);
// }
// // console.log(connectionString)
// const sql = postgres(connectionString);

// export default sql;

import postgres from "postgres";
import dotenv from "dotenv";
dotenv.config({
  path: process.env.NODE_ENV === "production" ? "./.env.production" : "./.env",
  override: true,
});

const getConnectionString = () => {
  if (process.env.POSTGRES_URL) return process.env.POSTGRES_URL;
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;

  const host = process.env.POSTGRES_HOST || process.env.DB_HOST || "localhost";
  const port = process.env.POSTGRES_PORT || process.env.DB_PORT || "5432";
  const database = process.env.POSTGRES_DB || process.env.DB_NAME;
  const user = process.env.POSTGRES_USER || process.env.DB_USER;
  const password = process.env.POSTGRES_PASSWORD || process.env.DB_PASSWORD;

  if (!host || !port || !database || !user || !password) {
    console.error(
      "❌ Database connection environment variables are not fully defined.",
    );
    process.exit(1);
  }

  return `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${port}/${database}`;
};

const connectionString = getConnectionString();
const sql = postgres(connectionString);

export default sql;
