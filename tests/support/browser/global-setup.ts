import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { Client } from "pg";
import { E2E_ADMIN_ID, E2E_DATABASE_URL, ensureTestDatabase } from "./database";
import { startFakeChapa } from "./fake-chapa";
import { startFakeMailbox } from "./fake-mailbox";

/**
 * Before any test: make sure the e2e database exists and has every migration in `drizzle/`.
 * Needs a reachable Postgres: `npm run db:up` locally; CI starts one as a service.
 * Also starts the fake Chapa and mailbox (tests/support/browser/fake-chapa.ts, tests/support/browser/fake-mailbox.ts) and returns the
 * teardown that stops them.
 */
export default async function globalSetup() {
  await ensureTestDatabase();

  const client = new Client({ connectionString: E2E_DATABASE_URL });
  await client.connect();
  try {
    await migrate(drizzle({ client }), { migrationsFolder: "./drizzle" });
    // Existing product specs model enabled payments and an open public side. Production migration defaults remain off.
    await client.query("UPDATE feature_flags SET enabled = true WHERE key IN ('chapa_payments', 'public_marketplace')");
    await client.query(`INSERT INTO users (id, name, email, email_verified, role, two_factor_enabled) VALUES ($1, 'E2E admin', $2, true, 'admin', true)
      ON CONFLICT (id) DO UPDATE SET role = 'admin', two_factor_enabled = true`, [E2E_ADMIN_ID, `${E2E_ADMIN_ID}@example.com`]);
    // Sign-ups and codes are limited per address, and every run comes from this one.
    await client.query("DELETE FROM limit_counts");
  } finally {
    await client.end();
  }

  const servers = [await startFakeChapa(), await startFakeMailbox()];
  return async () => {
    await Promise.all(servers.map((server) => new Promise<void>((resolve) => server.close(() => resolve()))));
  };
}
