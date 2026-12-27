import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { ReaderSiteFooter, SiteFooter } from "@/app/_components/site-footer";
import { getLocale } from "@/lib/i18n/server";

describe("SiteFooter", () => {
  it("links to every policy page and contact", () => {
    render(<SiteFooter locale="en" />);
    const nav = within(screen.getByRole("navigation", { name: "Meda policies and contact" }));
    expect(nav.getByRole("link", { name: "How Meda works" })).toHaveAttribute("href", "/how-meda-works");
    expect(nav.getByRole("link", { name: "Terms" })).toHaveAttribute("href", "/terms");
    expect(nav.getByRole("link", { name: "Privacy" })).toHaveAttribute("href", "/privacy");
    expect(nav.getByRole("link", { name: "Security" })).toHaveAttribute("href", "/security");
    expect(nav.getByRole("link", { name: "Contact" })).toHaveAttribute("href", "/contact");
    expect(screen.getByText("Times shown in East Africa Time (UTC+3).")).toBeInTheDocument();
  });

  it("speaks the reader's language", async () => {
    vi.mocked(getLocale).mockResolvedValue("am");
    render(await ReaderSiteFooter());
    expect(screen.getByRole("link", { name: "ውሎች" })).toHaveAttribute("href", "/terms");
    expect(screen.getByRole("link", { name: "ያግኙን" })).toHaveAttribute("href", "/contact");
  });
});
