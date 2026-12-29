// @vitest-environment node
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const getSignedInSession = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/server", () => ({ getSignedInSession }));
vi.mock("@/app/(app)/_actions/viewing-as", () => ({ stopViewingAsAction: vi.fn() }));

const { ViewingAsBanner } = await import("@/app/(app)/_components/viewing-as-banner");

describe("ViewingAsBanner (issue #80)", () => {
  it("says whose account the admin is viewing, what is off, and offers to stop", async () => {
    getSignedInSession.mockResolvedValue({ user: { id: "guest", name: "Hana Guest" }, impersonatedBy: "admin-1" });
    const html = renderToStaticMarkup(await ViewingAsBanner());
    expect(html).toContain("You&#x27;re viewing Meda as Hana Guest.");
    expect(html).toContain("ends by itself within an hour");
    expect(html).toContain("Stop viewing");
  });

  it("shows nothing to people using their own account, or signed out", async () => {
    getSignedInSession.mockResolvedValue({ user: { id: "guest", name: "Hana Guest" }, impersonatedBy: null });
    expect(await ViewingAsBanner()).toBeNull();
    getSignedInSession.mockResolvedValue(null);
    expect(await ViewingAsBanner()).toBeNull();
  });
});
