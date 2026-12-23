import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DASHBOARD_COPY } from "@/lib/dashboard-copy";
import { getLocale } from "@/lib/i18n/server";

const canUsePublicSide = vi.hoisted(() => vi.fn(async () => true));
vi.mock("@/lib/public-side", () => ({ canUsePublicSide }));

const { HeaderSearch } = await import("@/app/(app)/_components/header-search");

describe("HeaderSearch", () => {
  it("searches events with a GET form that works without JavaScript", async () => {
    render(await HeaderSearch());
    const search = screen.getByRole("search");
    expect(search).toHaveAttribute("action", "/events");
    expect(search).toHaveAttribute("method", "get");
    expect(screen.getByRole("searchbox", { name: DASHBOARD_COPY.en.header.searchLabel })).toHaveAttribute("name", "q");
  });

  it("speaks Amharic when that is the reader's language", async () => {
    vi.mocked(getLocale).mockResolvedValueOnce("am");
    render(await HeaderSearch());
    expect(screen.getByRole("searchbox", { name: DASHBOARD_COPY.am.header.searchLabel })).toBeInTheDocument();
  });

  it("isn't there for someone who can't browse", async () => {
    canUsePublicSide.mockResolvedValueOnce(false);
    expect(await HeaderSearch()).toBeNull();
  });
});
