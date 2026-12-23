import { loadEnvConfig } from "@next/env";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { setAdmin } from "../lib/admin/grant";
import { readDatabaseUrl } from "../lib/db/config";
import * as schema from "../lib/db/schema";

const REFUSALS = {
  "no-account": "has no account in this database. Sign up first.",
  unconfirmed: "hasn't confirmed their email yet. Enter the emailed code first.",
};

/** `npm run admin -- grant <email>` or `npm run admin -- remove <email>`, on the database in DATABASE_URL. */
async function main() {
  const [action, email] = process.argv.slice(2);
  if ((action !== "grant" && action !== "remove") || !email) throw new Error("Usage: npm run admin -- grant|remove <email>");
  loadEnvConfig(process.cwd());
  const url = readDatabaseUrl(process.env);
  const { host, pathname } = new URL(url);
  const pool = new Pool({ connectionString: url });
  try {
    const result = await setAdmin(drizzle({ client: pool, schema }), { email, admin: action === "grant", now: new Date() });
    if (!result.ok) throw new Error(`${email} ${REFUSALS[result.reason]}`);
    console.info(`${email} is ${action === "grant" ? "now" : "no longer"} an admin in ${host}${pathname}.`);
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
