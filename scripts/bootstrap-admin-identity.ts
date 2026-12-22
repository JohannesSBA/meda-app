import { loadEnvConfig } from "@next/env";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";
import { bootstrapAdminIdentity } from "../lib/admin/bootstrap";
import { readAdminIds } from "../lib/admin/rules";
import { readDatabaseUrl } from "../lib/db/config";
import * as schema from "../lib/db/schema";

async function main() {
  loadEnvConfig(process.cwd());
  if (process.argv[2] !== "--apply") throw new Error("Review DATABASE_URL and ADMIN_USER_IDS, then pass --apply for the one-time cutover");
  const pool = new Pool({ connectionString: readDatabaseUrl(process.env) });
  try {
    const changed = await bootstrapAdminIdentity(drizzle({ client: pool, schema }), readAdminIds(), new Date());
    console.info(changed ? "Database admin identity bootstrapped." : "Bootstrap already completed; no access changed.");
  } finally {
    await pool.end();
  }
}

void main();
