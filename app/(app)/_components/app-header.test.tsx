import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DASHBOARD_COPY } from "@/lib/dashboard-copy";

// The account corner reads the session; the menu it renders has its own tests.
vi.mock("@/app/(app)/_components/header-account", () => ({
  HeaderAccount: () => <button type="button">Account menu</button>,
  HeaderAccountPlaceholder: () => null,
}));

// The bell reads the unread count; it has its own tests.
vi.mock("@/app/(app)/_components/notifications-bell", () => ({
  NotificationsBell: () => <a href="/notifications">Notifications</a>,
}));

const { AppHeader } = await import("@/app/(app)/_components/app-header");
const copy = DASHBOARD_COPY.header;

describe("AppHeader", () => {
  it("links the Meda name home, which sends signed-in people on to their dashboard", () => {
    render(<AppHeader />);
    expect(screen.getByRole("link", { name: copy.homeLabel })).toHaveAttribute("href", "/");
  });

  it("searches events with a GET form that works without JavaScript", () => {
    render(<AppHeader />);
    const search = screen.getByRole("search");
    expect(search).toHaveAttribute("action", "/events");
    expect(search).toHaveAttribute("method", "get");
    expect(screen.getByRole("searchbox", { name: copy.searchLabel })).toHaveAttribute("name", "q");
  });

  it("links the bell to notifications and holds the account menu", () => {
    render(<AppHeader />);
    expect(screen.getByRole("link", { name: "Notifications" })).toHaveAttribute("href", "/notifications");
    expect(screen.getByRole("button", { name: "Account menu" })).toBeInTheDocument();
  });
});
