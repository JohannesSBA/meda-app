import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DASHBOARD_COPY } from "@/lib/dashboard-copy";

// The account corner reads the session; the menu it renders has its own tests.
vi.mock("@/app/(signed-in)/_components/header-account", () => ({
  HeaderAccount: () => <button type="button">Account menu</button>,
  HeaderAccountPlaceholder: () => null,
}));

// The bell reads the unread count; it has its own tests.
vi.mock("@/app/(signed-in)/_components/notifications-bell", () => ({
  NotificationsBell: () => <a href="/notifications">Notifications</a>,
  BellLink: () => null,
}));

const { AppHeader } = await import("@/app/(signed-in)/_components/app-header");
const copy = DASHBOARD_COPY.header;

describe("AppHeader", () => {
  it("links the Meda name to the dashboard", () => {
    render(<AppHeader />);
    expect(screen.getByRole("link", { name: copy.homeLabel })).toHaveAttribute("href", "/dashboard");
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
