import { defineConfig } from "drizzle-kit";

/**
 * drizzle-kit settings. `db:generate` and `db:check` work offline from the schema;
 * `db:migrate` and `db:studio` need DATABASE_URL to point at a Postgres database.
 */
export default defineConfig({
  dialect: "postgresql",
  schema: "./lib/db/schema.ts",
  out: "./drizzle",
  dbCredentials: { url: process.env.DATABASE_URL ?? "" },
  strict: true,
  verbose: true,
});
