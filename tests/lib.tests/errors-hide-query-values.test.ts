// @vitest-environment node
import { inspect } from "node:util";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Database } from "@/lib/db/client";
import { isUniqueViolation } from "@/lib/db/errors";
import { CONTACT_PHONE_UNIQUE_INDEX, organizationContacts, organizations } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { hideQueryValues } from "@/lib/errors/hide-query-values";

let db: Database;
let close: () => Promise<void>;
beforeAll(async () => {
  ({ db, close } = await createTestDb());
});
afterAll(async () => {
  await close();
});

const failure = (query: PromiseLike<unknown>) => Promise.resolve(query).then(() => Promise.reject(new Error("expected a failure")), (error: unknown) => error as Error);
const written = (error: Error) => [error.message, error.stack, inspect(error.cause && { ...error.cause, params: undefined })].join("\n");

describe("hideQueryValues", () => {
  it("takes a guest's name and phone out of a real failed insert, and keeps what explains it", async () => {
    const [{ id: organizationId }] = await db.insert(organizations).values({ name: "Pitch", dealAmountSantim: 1, dealPeriod: "month" }).returning({ id: organizations.id });
    const guest = { organizationId, name: "Tirunesh $& Bekele", phone: "+251911223344" };
    await db.insert(organizationContacts).values(guest);
    const error = await failure(db.insert(organizationContacts).values(guest));
    expect(written(error)).toContain(guest.name);
    expect(written(error)).toContain(guest.phone);

    hideQueryValues(error);
    expect(written(error)).not.toContain(guest.name);
    expect(written(error)).not.toContain(guest.phone);
    expect(error.message).toMatch(/^Failed query: insert into "organization_contacts"[\s\S]*params: \[hidden\]$/);
    expect(error.stack).toContain("hide-query-values.test.ts");
    expect(isUniqueViolation(error, CONTACT_PHONE_UNIQUE_INDEX)).toBe(true);
  });

  it("finds a failed query behind another error", async () => {
    const cause = await failure(db.select().from(organizations).where(eq(organizations.id, "Tirunesh")));
    const error = new Error("could not load guests", { cause });
    hideQueryValues(error);
    expect(cause.message).toMatch(/params: \[hidden\]$/);
    expect(error.message).toBe("could not load guests");
  });

  it("leaves other errors and values alone, and survives a loop of causes", () => {
    const loop = new Error("loop");
    loop.cause = loop;
    hideQueryValues(loop);
    hideQueryValues("text");
    expect(loop.message).toBe("loop");
  });
});
