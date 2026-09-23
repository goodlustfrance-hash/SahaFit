/**
 * Applies the pending Prisma migrations to the Neon database through its DIRECT host (migrations must not go
 * through the "-pooler" connection). Reads DATABASE_URL from .env and never prints the password.
 *
 * Usage, from the repository folder (PowerShell or bash): node scripts/migrate-neon.mjs
 */
import fs from "node:fs";
import { execSync } from "node:child_process";

if (fs.existsSync(".env")) process.loadEnvFile(".env");
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is missing (.env).");
  process.exit(1);
}

const url = new URL(process.env.DATABASE_URL);
url.hostname = url.hostname.replace("-pooler", "");
// Neon puts the database to sleep: give it time to wake up
url.searchParams.set("connect_timeout", "30");

execSync("npx prisma migrate deploy", { stdio: "inherit", env: { ...process.env, DATABASE_URL: url.toString() } });
