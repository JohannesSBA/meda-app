// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const signedInUser = vi.fn();
const markRead = vi.fn();
const refresh = vi.fn();
const redirect = vi.fn(() => {
  throw new Error("redirected");
});
/** Set to act as an admin viewing Meda as this person (issue #80). */
const blockedWhileViewingAs = vi.hoisted(() => vi.fn<() => Promise<string | null>>(async () => null));
vi.mock("@/lib/admin/viewing-as", () => ({ blockedWhileViewingAs }));
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/lib/db/client", () => ({ getDb: () => "db" }));
vi.mock("@/lib/notifications/queries", () => ({ markRead }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("next/cache", () => ({ refresh }));
vi.mock("next/navigation", () => ({ redirect }));

const { markAllNotificationsReadAction, markNotificationReadAction } = await import(
  "@/app/(app)/notifications/actions"
);

function form(entries: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(entries)) data.set(key, value);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  signedInUser.mockResolvedValue({ id: "user-me" });
  markRead.mockResolvedValue(1);
});

describe("markNotificationReadAction", () => {
  it("leaves them unread while an admin views Meda as the person (MED-50)", async () => {
    blockedWhileViewingAs.mockResolvedValueOnce("Viewing").mockResolvedValueOnce("Viewing");
    await markNotificationReadAction(form({ id: "6f1c9a52-4d7e-4b8a-9c3f-2a1b0c9d8e7f" }));
    await markAllNotificationsReadAction();
    expect(markRead).not.toHaveBeenCalled();
  });

  it("marks the one notification read for the signed-in person and refreshes", async () => {
    await markNotificationReadAction(form({ id: "6f1c9a52-4d7e-4b8a-9c3f-2a1b0c9d8e7f" }));
    expect(markRead).toHaveBeenCalledWith("db", {
      userId: "user-me",
      ids: ["6f1c9a52-4d7e-4b8a-9c3f-2a1b0c9d8e7f"],
      now: expect.any(Date),
    });
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("does nothing without an id", async () => {
    await markNotificationReadAction(form({}));
    expect(markRead).not.toHaveBeenCalled();
  });

  it("sends a signed-out person to sign in", async () => {
    signedInUser.mockResolvedValue(null);
    await expect(markNotificationReadAction(form({ id: "x" }))).rejects.toThrow("redirected");
    expect(markRead).not.toHaveBeenCalled();
  });
});

describe("markAllNotificationsReadAction", () => {
  it("marks every unread notification read and refreshes", async () => {
    await markAllNotificationsReadAction();
    expect(markRead).toHaveBeenCalledWith("db", { userId: "user-me", now: expect.any(Date) });
    expect(refresh).toHaveBeenCalledOnce();
  });
});
