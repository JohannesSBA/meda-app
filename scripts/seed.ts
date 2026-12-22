/** `npm run db:seed`: fills the local database with made-up test data (lib/db/seeds). */
import { loadEnvConfig } from "@next/env";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { readDatabaseUrl } from "@/lib/db/config";
import * as schema from "@/lib/db/schema";
import { assertLocalDatabase, seedDatabase } from "@/lib/db/seeds";

async function main() {
  loadEnvConfig(process.cwd());
  const url = readDatabaseUrl(process.env);
  assertLocalDatabase(url);
  const pool = new Pool({ connectionString: url });
  try {
    await seedDatabase(drizzle({ client: pool, schema }), new Date());
    console.info(`Test data is in ${new URL(url).pathname.slice(1)}.`);
  } finally {
    await pool.end();
  }
}

void main();
