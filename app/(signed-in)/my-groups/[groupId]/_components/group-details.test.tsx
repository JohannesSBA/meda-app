import { render, screen } from "@testing-library/react";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createTestDb } from "@/lib/db/test-db";
import type { Db } from "@/lib/db/types";
import { createGroup } from "@/lib/groups";

let db: Db;
let close: () => Promise<void>;
const signedInUser = vi.fn();
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
const notFound = vi.fn(() => {
  throw new Error("not found");
});
vi.mock("next/navigation", () => ({ notFound, redirect: vi.fn() }));

const { GroupDetails } = await import("@/app/(signed-in)/my-groups/[groupId]/_components/group-details");

beforeAll(async () => {
  ({ db, close } = await createTestDb());
});

afterAll(async () => {
  await close();
});

describe("GroupDetails", () => {
  it("shows the group to its members", async () => {
    signedInUser.mockResolvedValue({ id: "user-me" });
    const groupId = await createGroup(db, { userId: "user-me", input: { name: "Bole Lions", kind: "club", area: "Bole" } });

    render(await GroupDetails({ params: Promise.resolve({ groupId }) }));

    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Bole Lions");
    expect(screen.getByText("Club")).toBeInTheDocument();
    expect(screen.getByText("Plays in Bole")).toBeInTheDocument();
    expect(screen.getByText("1 member")).toBeInTheDocument();
    expect(screen.getByText("You organize this group")).toBeInTheDocument();
  });

  it("is a 404 for anyone outside the group", async () => {
    const groupId = await createGroup(db, { userId: "someone", input: { name: "Private", kind: "team", area: "" } });
    signedInUser.mockResolvedValue({ id: "user-me" });
    await expect(GroupDetails({ params: Promise.resolve({ groupId }) })).rejects.toThrow("not found");
  });
});
