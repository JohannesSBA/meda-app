import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { LEGAL_DOCUMENTS, LEGAL_UPDATED, readContactEmail } from "@/lib/legal/documents";
import { LEGAL_SLUGS } from "@/lib/legal/types";
import { LEGAL_PATHS, legalPath } from "@/lib/routes";

describe("LEGAL_DOCUMENTS", () => {
  it.each(LEGAL_SLUGS)("files the %s page under its own slug, with a page to show it", (slug) => {
    expect(LEGAL_DOCUMENTS[slug].slug).toBe(slug);
    expect(legalPath(slug)).toBe(`/${slug}`);
    expect(existsSync(join(process.cwd(), "app", "(app)", slug, "page.tsx"))).toBe(true);
  });

  it("lists every page's path as public", () => {
    expect(LEGAL_PATHS).toEqual(LEGAL_SLUGS.map((slug) => `/${slug}`));
  });

  it.each(LEGAL_SLUGS)("gives the %s page sections with unique anchors and no empty text", (slug) => {
    const { title, summary, sections } = LEGAL_DOCUMENTS[slug];
    expect(title.trim()).not.toBe("");
    expect(summary.trim()).not.toBe("");
    expect(sections.length).toBeGreaterThan(0);
    const ids = sections.map((section) => section.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const section of sections) {
      expect(section.id).toMatch(/^[a-z][a-z0-9-]*$/);
      expect(section.blocks.length).toBeGreaterThan(0);
      for (const block of section.blocks) {
        const texts = block.kind === "list" ? block.items : [block.text];
        expect(texts.length).toBeGreaterThan(0);
        for (const text of texts) expect(text.trim()).not.toBe("");
      }
    }
  });

  it("covers what the owner asked the overview to explain", () => {
    const ids = LEGAL_DOCUMENTS["how-meda-works"].sections.map((section) => section.id);
    expect(ids).toEqual(expect.arrayContaining(["refunds", "admins", "account-deletion", "host-payouts", "groups", "booking", "payments"]));
  });

  it("marks the undecided fee as pending, not as a promise", () => {
    const payouts = LEGAL_DOCUMENTS["how-meda-works"].sections.find((section) => section.id === "host-payouts");
    expect(payouts?.status).toBe("live");
    expect(payouts?.blocks).toContainEqual(expect.objectContaining({ kind: "pending", text: expect.stringContaining("5%") }));
  });

  it("has a real last-updated date", () => {
    expect(LEGAL_UPDATED).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(Number.isNaN(new Date(`${LEGAL_UPDATED}T00:00:00Z`).getTime())).toBe(false);
  });
});

describe("readContactEmail", () => {
  it("returns the configured address, trimmed", () => {
    expect(readContactEmail({ MEDA_CONTACT_EMAIL: " help@meda.example " })).toBe("help@meda.example");
  });

  it("returns null while no address is set", () => {
    expect(readContactEmail({})).toBeNull();
    expect(readContactEmail({ MEDA_CONTACT_EMAIL: "  " })).toBeNull();
  });

  it("refuses something that isn't an email address", () => {
    expect(() => readContactEmail({ MEDA_CONTACT_EMAIL: "help at meda" })).toThrow(/MEDA_CONTACT_EMAIL/);
  });
});

describe("claims that must match the code", () => {
  const text = (slug: (typeof LEGAL_SLUGS)[number], status: "live" | "building") =>
    LEGAL_DOCUMENTS[slug].sections
      .filter((section) => section.status === status)
      .flatMap((section) => section.blocks.flatMap((block) => (block.kind === "list" ? block.items : [block.text])))
      .join(" ");

  it("states the admin audit log as live now the admin page has shipped (#80)", () => {
    expect(text("how-meda-works", "live")).toMatch(/every admin action is recorded/i);
    expect(text("security", "live")).toMatch(/every admin action is recorded/i);
  });

  it("states the limits on admins viewing Meda as someone, now that it has shipped (#80, part 2)", () => {
    expect(text("how-meda-works", "live")).toMatch(/view Meda as a person sees it/);
    expect(text("security", "live")).toMatch(/can look but can't change anything: they can't pay, book, check guests in/);
  });

  it("doesn't promise that a copied ticket code won't scan: only the first check-in is stopped from repeating", () => {
    for (const slug of LEGAL_SLUGS) expect(text(slug, "live")).not.toMatch(/copied (or edited )?code won't scan/i);
    expect(text("security", "live")).toMatch(/copy of a valid code works until the ticket is first checked in/);
  });

  it("says a members-only event's page still opens from its link: only discovery and booking are limited", () => {
    expect(text("how-meda-works", "live")).not.toMatch(/only its members see it/i);
    expect(text("how-meda-works", "live")).toMatch(/Anyone who has its link can still open its page/);
  });

  it("limits the after-start cutoff to cancelling, so refunds for payments that couldn't be confirmed still stand", () => {
    expect(text("terms", "live")).not.toMatch(/no refunds once the event has started/i);
    expect(text("terms", "live")).toMatch(/That limit applies only to cancelling/);
  });

  it("tells people the limits on how often (MED-40)", () => {
    expect(text("how-meda-works", "live")).toMatch(/hold unpaid spots at up to 3 events at once/);
    expect(text("how-meda-works", "live")).toMatch(/Meda says how long to wait/);
  });
});
