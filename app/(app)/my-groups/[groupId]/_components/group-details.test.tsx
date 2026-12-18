import { render, screen } from "@testing-library/react";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createTestDb } from "@/lib/db/test-db";
import type { Database } from "@/lib/db/client";
import { createGroup } from "@/lib/groups/queries";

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
const notFound = vi.fn(() => {
  throw new Error("not found");
});
vi.mock("next/navigation", () => ({ notFound, redirect: vi.fn(), unstable_rethrow: () => {} }));

const { GroupDetails } = await import("@/app/(app)/my-groups/[groupId]/_components/group-details");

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

  it("reports a failed load with the group and who asked, then rethrows", async () => {
    signedInUser.mockResolvedValue({ id: "user-me" });
    brokenDb = true;
    const groupId = "6f1c9a52-4d7e-4b8a-9c3f-2a1b0c9d8e7f";
    await expect(GroupDetails({ params: Promise.resolve({ groupId }) })).rejects.toThrow("database down");
    expect(report).toHaveBeenCalledWith(expect.any(Error), { operation: "groups.details", userId: "user-me", details: { groupId } });
    brokenDb = false;
  });
});
