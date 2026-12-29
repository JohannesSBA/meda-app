// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { organizationMembers, organizations, users } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { person } from "@/tests/support/test-people";

let test: Awaited<ReturnType<typeof createTestDb>>;
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/client", () => ({ getDb: () => test.db }));

const { findPasswordOwner, passwordProblem } = await import("@/lib/auth/password-rules");

const owner = { name: "Abebe Bikila", email: "abebe.b@example.com", minLength: 8 };

beforeAll(async () => void (test = await createTestDb()));
afterAll(() => test.close());

describe("passwordProblem", () => {
  it.each(["12345678", "password", "PASSWORD", "ethiopia123", "qwertyuiop"])("refuses %s, which many people use", (password) => {
    expect(passwordProblem(password, owner, "en")).toMatch(/one of the first guessed/);
    expect(passwordProblem(password, owner, "am")).toMatch(/ይገመታል/);
  });

  it.each(["abebebikila", "Abebe Bikila", "bikila1960", "abebe.b@example.com", "Abebe.B1234"])("refuses %s, the person's own name or email", (password) => {
    expect(passwordProblem(password, owner, "en")).toMatch(/name or email/);
  });

  it("refuses an Amharic name too", () => {
    expect(passwordProblem("አበበ ቢቂላ 2019", { ...owner, name: "አበበ ቢቂላ" }, "en")).toMatch(/name or email/);
  });

  it("asks for nothing else: no capitals or symbols, and digits alone are fine if few people use them", () => {
    for (const password of ["three green goats", "marathon-1960", "48201973645"]) expect(passwordProblem(password, owner, "en")).toBeNull();
  });

  it("says the length this account needs", () => {
    expect(passwordProblem("goats-19", { ...owner, minLength: 12 }, "en")).toBe("Use at least 12 characters for your password.");
  });
});

it("asks for 12 characters from admins and people in a partner, 8 from everyone else", async () => {
  await test.db.insert(users).values([person("regular"), { ...person("boss"), role: "admin" as const }, person("staff")]);
  const [partner] = await test.db.insert(organizations).values({ name: "Arena", dealAmountSantim: 100, dealPeriod: "month" }).returning();
  await test.db.insert(organizationMembers).values({ organizationId: partner.id, userId: "staff", role: "manager" });
  const lengths = await Promise.all(["regular", "boss", "staff"].map(async (id) => (await findPasswordOwner(` ${id}@Example.com`))?.minLength));
  expect(lengths).toEqual([8, 12, 12]);
  expect(await findPasswordOwner("nobody@example.com")).toBeNull();
});
