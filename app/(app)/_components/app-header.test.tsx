import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DASHBOARD_COPY } from "@/lib/dashboard-copy";
import { getLocale } from "@/lib/i18n/server";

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
const copy = DASHBOARD_COPY.en.header;

describe("AppHeader", () => {
  it("links the Meda name home, which sends signed-in people on to their dashboard", async () => {
    render(await AppHeader());
    expect(screen.getByRole("link", { name: copy.homeLabel })).toHaveAttribute("href", "/");
  });

  it("searches events with a GET form that works without JavaScript", async () => {
    render(await AppHeader());
    const search = screen.getByRole("search");
    expect(search).toHaveAttribute("action", "/events");
    expect(search).toHaveAttribute("method", "get");
    expect(screen.getByRole("searchbox", { name: copy.searchLabel })).toHaveAttribute("name", "q");
  });

  it("links the bell to notifications and holds the account menu", async () => {
    render(await AppHeader());
    expect(screen.getByRole("link", { name: "Notifications" })).toHaveAttribute("href", "/notifications");
    expect(screen.getByRole("button", { name: "Account menu" })).toBeInTheDocument();
  });

  it("offers Amharic, named in its own script, on English pages", async () => {
    render(await AppHeader());
    const toggle = screen.getByRole("button", { name: "Switch language to አማርኛ" });
    expect(toggle).toHaveTextContent("አማርኛ");
    expect(toggle).toHaveAttribute("lang", "am-ET");
    expect(toggle.closest("form")?.querySelector('input[name="locale"]')).toHaveValue("am");
  });

  it("speaks Amharic when that is the reader's language, and offers English back", async () => {
    vi.mocked(getLocale).mockResolvedValue("am");
    render(await AppHeader());
    expect(screen.getByRole("searchbox", { name: DASHBOARD_COPY.am.header.searchLabel })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: DASHBOARD_COPY.am.header.language("English") })).toHaveTextContent("English");
  });
});

afterEach(() => {
  vi.mocked(getLocale).mockResolvedValue("en");
});
