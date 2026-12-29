import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LegalPage } from "@/app/_components/legal-page";
import type { LegalDocument } from "@/lib/legal/types";

const doc: LegalDocument = {
  slug: "terms",
  title: "Sample terms",
  summary: "What you agree to.",
  sections: [
    { id: "refunds", heading: "Refunds", status: "live", blocks: [{ kind: "p", text: "You get your money back." }] },
    {
      id: "payouts",
      heading: "Payouts",
      status: "building",
      blocks: [
        { kind: "list", items: ["Hosts add a bank account.", "Meda takes a fee."] },
        { kind: "pending", text: "The fee." },
      ],
    },
  ],
};

describe("LegalPage", () => {
  it("shows the title, the date and each section", () => {
    render(<LegalPage doc={doc} locale="en" />);
    expect(screen.getByRole("heading", { level: 1, name: "Sample terms" })).toBeInTheDocument();
    expect(screen.getByText(/^Last updated \w+ \d+, \d{4}$/)).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Refunds" })).toHaveTextContent("You get your money back.");
    expect(within(screen.getByRole("region", { name: "Payouts" })).getAllByRole("listitem")).toHaveLength(2);
    expect(screen.queryByText("This page is in English only for now.")).not.toBeInTheDocument();
  });

  it("links each section from the contents", () => {
    render(<LegalPage doc={doc} locale="en" />);
    const contents = within(screen.getByRole("navigation", { name: "On this page" }));
    expect(contents.getByRole("link", { name: "Refunds" })).toHaveAttribute("href", "#refunds");
    expect(contents.getByRole("link", { name: "Payouts" })).toHaveAttribute("href", "#payouts");
  });

  it("marks what isn't live and what isn't decided", () => {
    render(<LegalPage doc={doc} locale="en" />);
    const payouts = within(screen.getByRole("region", { name: "Payouts" }));
    expect(payouts.getByText("Being built. Not live yet.")).toBeInTheDocument();
    expect(payouts.getByText("Not decided yet:")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: "Refunds" })).queryByText("Being built. Not live yet.")).not.toBeInTheDocument();
  });

  it("tells Amharic readers the text is English for now", () => {
    render(<LegalPage doc={doc} locale="am" />);
    expect(screen.getByText("ይህ ገጽ ለጊዜው በእንግሊዝኛ ብቻ ነው።")).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "በዚህ ገጽ ላይ" })).toBeInTheDocument();
  });
});
