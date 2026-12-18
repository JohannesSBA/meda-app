import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const signedInUser = vi.fn();
const countUnread = vi.fn();
const reportError = vi.fn();
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser }));
vi.mock("@/lib/db/client", () => ({ getDb: () => ({}) }));
vi.mock("@/lib/notifications", () => ({ countUnread }));
vi.mock("@/lib/errors", () => ({ reportError }));

const { BellLink, NotificationsBell } = await import("@/app/(signed-in)/_components/notifications-bell");

beforeEach(() => {
  vi.clearAllMocks();
  signedInUser.mockResolvedValue({ id: "user-me" });
});

describe("BellLink", () => {
  it("is a plain link to notifications when nothing is unread", () => {
    render(<BellLink />);
    const link = screen.getByRole("link", { name: "Notifications" });
    expect(link).toHaveAttribute("href", "/notifications");
    expect(link).toHaveTextContent("");
  });

  it("shows the count and says it in the link's name", () => {
    render(<BellLink unread={3} />);
    const link = screen.getByRole("link", { name: "Notifications, 3 unread" });
    expect(link).toHaveTextContent("3");
  });

  it("caps the badge at 9+", () => {
    render(<BellLink unread={42} />);
    expect(screen.getByRole("link", { name: "Notifications, 42 unread" })).toHaveTextContent("9+");
  });
});

describe("NotificationsBell", () => {
  it("counts the signed-in person's unread notifications", async () => {
    countUnread.mockResolvedValue(2);
    render(await NotificationsBell());
    expect(countUnread).toHaveBeenCalledWith({}, "user-me");
    expect(screen.getByRole("link", { name: "Notifications, 2 unread" })).toBeInTheDocument();
  });

  it("reports a failed count and still shows the bell", async () => {
    const failure = new Error("database down");
    countUnread.mockRejectedValue(failure);
    render(await NotificationsBell());
    expect(reportError).toHaveBeenCalledWith(failure, { operation: "notifications.count_unread", userId: "user-me" });
    expect(screen.getByRole("link", { name: "Notifications" })).toBeInTheDocument();
  });

  it("reports a failed session lookup and still shows the bell", async () => {
    const failure = new Error("Neon Auth down");
    signedInUser.mockRejectedValue(failure);
    render(await NotificationsBell());
    expect(reportError).toHaveBeenCalledWith(failure, { operation: "notifications.count_unread", userId: undefined });
    expect(countUnread).not.toHaveBeenCalled();
    expect(screen.getByRole("link", { name: "Notifications" })).toBeInTheDocument();
  });

  it("shows the plain bell when nobody is signed in", async () => {
    signedInUser.mockResolvedValue(null);
    render(await NotificationsBell());
    expect(countUnread).not.toHaveBeenCalled();
    expect(screen.getByRole("link", { name: "Notifications" })).toBeInTheDocument();
  });

  it("passes Next's control-flow throws on without reporting them", async () => {
    const { redirect } = await import("next/navigation");
    signedInUser.mockImplementation(async () => redirect("/auth/sign-in"));
    await expect(NotificationsBell()).rejects.toThrow("NEXT_REDIRECT");
    expect(reportError).not.toHaveBeenCalled();
  });
});
