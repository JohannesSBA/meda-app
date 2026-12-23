import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";
import { E2E_ADMIN_ID, E2E_DATABASE_URL, ensureTestDatabase } from "./database";
import { startFakeChapa } from "./fake-chapa";

/**
 * Before any test: make sure the e2e database exists and has every migration in `drizzle/`.
 * Needs a reachable Postgres: `npm run db:up` locally; CI starts one as a service.
 * Also starts the fake Chapa (e2e/fake-chapa.ts) and returns the teardown that stops it.
 */
export default async function globalSetup() {
  await ensureTestDatabase();

  const client = new Client({ connectionString: E2E_DATABASE_URL });
  await client.connect();
  try {
    await migrate(drizzle({ client }), { migrationsFolder: "./drizzle" });
    // Existing product specs model enabled payments. Production migration defaults remain off.
    await client.query("UPDATE feature_flags SET enabled = true WHERE key = 'chapa_payments'");
    await client.query(`INSERT INTO users (id, name, email, email_verified, role, two_factor_enabled) VALUES ($1, 'E2E admin', $2, true, 'admin', true)
      ON CONFLICT (id) DO UPDATE SET role = 'admin', two_factor_enabled = true`, [E2E_ADMIN_ID, `${E2E_ADMIN_ID}@example.com`]);
  } finally {
    await client.end();
  }

  const chapa = await startFakeChapa();
  return () => new Promise<void>((resolve) => chapa.close(() => resolve()));
}
