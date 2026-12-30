import { GROUPS_COPY } from "@/lib/groups-copy";
import { render, screen, within } from "@testing-library/react";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { groupMembers, groups } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";
import type { Database } from "@/lib/db/client";
import { createGroup } from "@/lib/groups/queries";

// A real (in-memory) database with every migration applied, and a signed-in person.
let db: Database;
let close: () => Promise<void>;
const signedInUser = vi.fn();
let brokenDb = false;
vi.mock("@/lib/db/client", () => ({
  getDb: () => (brokenDb ? { select: () => { throw new Error("database down"); } } : db),
}));
const report = vi.hoisted(() => vi.fn<(error: unknown, context: unknown) => Promise<void>>(async () => {}));
vi.mock("@/lib/errors", async () => {
  const { createWithErrorReporting } = await import("@/lib/errors/with-error-reporting");
  return { withErrorReporting: createWithErrorReporting(report as never) };
});
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));

const { MyGroupsList } = await import("@/app/(app)/my-groups/_components/my-groups-list");

const ME = "user-me";

async function renderList(params: Record<string, string> = {}) {
  render(await MyGroupsList({ searchParams: Promise.resolve(params) }));
}

beforeAll(async () => {
  ({ db, close } = await createTestDb());
  await addPeople(db, "user-me", "someone");
});

beforeEach(async () => {
  brokenDb = false;
  report.mockClear();
  await db.delete(groups);
  signedInUser.mockResolvedValue({ id: ME, name: "Abebe Bikila", email: "abebe@example.com" });
});

afterAll(async () => {
  await close();
});

describe("MyGroupsList", () => {
  it("links each group with its kind, area, size and the person's role", async () => {
    const lions = await createGroup(db, { userId: ME, input: { name: "Bole Lions", kind: "team", area: "Bole" } });
    const futsal = await createGroup(db, { userId: "someone", input: { name: "Tuesday futsal", kind: "pickup", area: "" } });
    await db.insert(groupMembers).values({ groupId: futsal, userId: ME });

    await renderList();

    const links = within(screen.getByRole("region", { name: "Your groups" })).getAllByRole("link");
    expect(links.map((link) => link.getAttribute("href"))).toEqual([`/my-groups/${lions}`, `/my-groups/${futsal}`]);
    expect(links[0]).toHaveTextContent("Bole Lions");
    const rows = within(screen.getByRole("region", { name: "Your groups" })).getAllByRole("listitem");
    expect(rows[0]).toHaveTextContent("Team · Bole · 1 member");
    expect(rows[0]).toHaveTextContent(GROUPS_COPY.en.organizing);
    expect(rows[1]).toHaveTextContent("Regular meetup · 2 members");
    expect(rows[1]).not.toHaveTextContent(GROUPS_COPY.en.organizing);
  });

  it("explains groups when the person has none", async () => {
    await renderList();
    expect(screen.getByRole("heading", { name: "Find your regulars" })).toBeInTheDocument();
    expect(screen.getByText(/ask a friend for their group's invite link/)).toBeInTheDocument();
  });

  it("says a page past the end is empty and links to the first page", async () => {
    await createGroup(db, { userId: ME, input: { name: "Bole Lions", kind: "club", area: "Bole" } });
    await renderList({ page: "3" });
    expect(screen.getByRole("heading", { name: "Nothing on page 3" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Back to the first page" })).toHaveAttribute("href", "/my-groups");
  });

  it("reports a failed load with whose list it was, then rethrows", async () => {
    brokenDb = true;
    await expect(renderList()).rejects.toThrow("database down");
    expect(report).toHaveBeenCalledWith(expect.any(Error), { operation: "groups.list", userId: ME, details: { page: 1 } });
  });
});
