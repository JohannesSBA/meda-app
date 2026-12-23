// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";

const deleteOldSecurityLog = vi.hoisted(() => vi.fn(async () => ({ deleted: 3 })));
vi.mock("@/lib/security-log/service", () => ({ deleteOldSecurityLog }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, action: unknown) => action }));

const SECRET = "c".repeat(40);
const { GET } = await import("@/app/api/cron/delete-old-security-log/route");
const call = (authorization?: string) => GET(new Request("http://localhost/api/cron/delete-old-security-log", { headers: authorization ? { authorization } : {} }));

beforeEach(() => vi.stubEnv("CRON_SECRET", SECRET));

it("deletes only for the scheduler", async () => {
  expect((await call("Bearer wrong")).status).toBe(401);
  expect(deleteOldSecurityLog).not.toHaveBeenCalled();
  const response = await call(`Bearer ${SECRET}`);
  expect(await response.json()).toEqual({ deleted: 3 });
});
