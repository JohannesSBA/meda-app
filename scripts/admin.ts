import { loadEnvConfig } from "@next/env";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { resetSecondStep, setAdmin } from "../lib/admin/grant";
import { readDatabaseUrl } from "../lib/db/config";
import * as schema from "../lib/db/schema";

const REFUSALS = {
  "no-account": "has no account in this database. Sign up first.",
  unconfirmed: "hasn't confirmed their email yet. Enter the emailed code first.",
};

const ACTIONS = ["grant", "remove", "reset-second-step"] as const;

/** `npm run admin -- grant|remove|reset-second-step <email>`, on the database in DATABASE_URL. */
async function main() {
  const [typed, email] = process.argv.slice(2);
  const action = ACTIONS.find((known) => known === typed);
  if (!action || !email) throw new Error(`Usage: npm run admin -- ${ACTIONS.join("|")} <email>`);
  loadEnvConfig(process.cwd());
  const url = readDatabaseUrl(process.env);
  const { host, pathname } = new URL(url);
  const pool = new Pool({ connectionString: url });
  try {
    const db = drizzle({ client: pool, schema });
    const now = new Date();
    const result = action === "reset-second-step" ? await resetSecondStep(db, { email, now }) : await setAdmin(db, { email, admin: action === "grant", now });
    if (!result.ok) throw new Error(`${email} ${REFUSALS[result.reason]}`);
    const done = {
      grant: "is now an admin, and must set up the second step at /admin",
      remove: "is no longer an admin",
      "reset-second-step": "was signed out everywhere and signs in with the password alone",
    };
    console.info(`${email} ${done[action]} (${host}${pathname}).`);
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
