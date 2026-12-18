import { render, screen, within } from "@testing-library/react";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { groupMembers, groups } from "@/lib/db/schema";
import { createTestDb } from "@/lib/db/test-db";
import type { Db } from "@/lib/db/types";
import { createGroup } from "@/lib/groups";

// A real (in-memory) database with every migration applied, and a signed-in person.
let db: Db;
let close: () => Promise<void>;
const signedInUser = vi.fn();
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));

const { MyGroupsList } = await import("@/app/(signed-in)/my-groups/_components/my-groups-list");

const ME = "user-me";

async function renderList(params: Record<string, string> = {}) {
  render(await MyGroupsList({ searchParams: Promise.resolve(params) }));
}

beforeAll(async () => {
  ({ db, close } = await createTestDb());
});

beforeEach(async () => {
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
    expect(links[0]).toHaveTextContent("Team · Bole · 1 member");
    expect(links[0]).toHaveTextContent("You organize this group");
    expect(links[1]).toHaveTextContent("Regular game · 2 members");
    expect(links[1]).toHaveTextContent("Member");
  });

  it("explains groups when the person has none", async () => {
    await renderList();
    expect(screen.getByRole("heading", { name: "You're not in a group yet" })).toBeInTheDocument();
    expect(screen.getByText(/ask its organizer to add you/)).toBeInTheDocument();
  });
});
