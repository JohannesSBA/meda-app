import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import ContactPage from "@/app/(app)/contact/page";

afterEach(() => vi.unstubAllEnvs());

describe("ContactPage", () => {
  it("shows the configured address as an email link", async () => {
    vi.stubEnv("MEDA_CONTACT_EMAIL", "help@meda.example");
    render(await ContactPage());
    expect(screen.getByRole("heading", { level: 1, name: "Contact Meda" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "help@meda.example" })).toHaveAttribute("href", "mailto:help@meda.example");
  });

  it("says no address is set up instead of making one up", async () => {
    vi.stubEnv("MEDA_CONTACT_EMAIL", "");
    render(await ContactPage());
    expect(screen.getByText(/contact address isn't set up yet/)).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /@/ })).not.toBeInTheDocument();
  });
});
