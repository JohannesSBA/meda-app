import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";
import { assertTestDatabase, E2E_ADMIN_ID, E2E_DATABASE_URL } from "./database";
import { startFakeChapa } from "./fake-chapa";

/**
 * Before any test: make sure the e2e database exists and has every migration in `drizzle/`.
 * Needs a reachable Postgres: `npm run db:up` locally; CI starts one as a service.
 * Also starts the fake Chapa (e2e/fake-chapa.ts) and returns the teardown that stops it.
 */
export default async function globalSetup() {
  assertTestDatabase(E2E_DATABASE_URL);
  const target = new URL(E2E_DATABASE_URL);
  const name = target.pathname.slice(1);

  const admin = new URL(E2E_DATABASE_URL);
  admin.pathname = "/postgres";
  const adminClient = new Client({ connectionString: admin.toString() });
  try {
    await adminClient.connect();
  } catch (error) {
    throw new Error(
      `End-to-end tests need Postgres at ${target.host}. Start it with \`npm run db:up\` (or set E2E_DATABASE_URL).`,
      { cause: error },
    );
  }
  try {
    const { rowCount } = await adminClient.query("select 1 from pg_database where datname = $1", [name]);
    // The name was checked by assertTestDatabase and is quoted as an identifier.
    if (!rowCount) await adminClient.query(`create database "${name.replaceAll('"', '""')}"`);
  } finally {
    await adminClient.end();
  }

  const client = new Client({ connectionString: E2E_DATABASE_URL });
  await client.connect();
  try {
    await migrate(drizzle({ client }), { migrationsFolder: "./drizzle" });
    // Existing product specs model enabled payments. Production migration defaults remain off.
    await client.query("UPDATE feature_flags SET enabled = true WHERE key = 'chapa_payments'");
    await client.query(`INSERT INTO user_profiles (user_id, name, is_admin) VALUES ($1, 'E2E admin', true)
      ON CONFLICT (user_id) DO UPDATE SET is_admin = true`, [E2E_ADMIN_ID]);
  } finally {
    await client.end();
  }

  const chapa = await startFakeChapa();
  return () => new Promise<void>((resolve) => chapa.close(() => resolve()));
}
