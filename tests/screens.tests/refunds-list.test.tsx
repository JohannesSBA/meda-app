import { screen, within } from "@testing-library/react";
import { renderWithToaster, findToast } from "@/tests/support/test-toasts";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/db/client";
import { events, payments, users } from "@/lib/db/schema";
import { person } from "@/tests/support/test-people";
import { createTestDb } from "@/tests/support/test-db";

// A real (in-memory) database with every migration applied, and whoever is signed in.
let db: Database;
let close: () => Promise<void>;
const signedInUser = vi.fn();
vi.mock("@/lib/db/client", () => ({ getDb: () => db }));
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
const hasRecentPassword = vi.fn();
vi.mock("@/lib/auth/recent-password", () => ({ hasRecentPassword, RECENT_PASSWORD_MINUTES: 15 }));
vi.mock("@/app/(app)/admin/confirm-password-action", () => ({ confirmPasswordAction: vi.fn() }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("next/navigation", () => ({
  redirect: () => {
    throw new Error("redirected");
  },
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
// The forms post to server actions; only their wiring matters here.
vi.mock("@/app/(app)/admin/refunds/actions", () => ({
  refundWithChapaAction: vi.fn(),
  retryRefundAction: vi.fn(),
  checkRefundAction: vi.fn(),
  markRefundedAction: vi.fn(),
}));

const { RefundsList } = await import("@/app/(app)/admin/refunds/_components/refunds-list");

async function show(params: Record<string, string> = {}) {
  renderWithToaster(await RefundsList({ searchParams: Promise.resolve(params) }));
}

beforeAll(async () => {
  ({ db, close } = await createTestDb());
});

beforeEach(async () => {
  hasRecentPassword.mockResolvedValue(true);
  document.body.innerHTML = "";
  await db.delete(payments);
  await db.delete(events);
  await db.delete(users);
  await db.delete(users);
  await db.insert(users).values({ id: "admin-1", name: "Owner", email: "o@example.com", role: "admin", twoFactorEnabled: true });
  signedInUser.mockResolvedValue({ id: "admin-1", name: "Owner", email: "o@example.com" });
});

afterAll(async () => {
  await close();
});

async function seed() {
  const [{ id: eventId }] = await db
    .insert(events)
    .values({
      title: "Sunday run club",
      kind: "Run club",
      venue: "Meskel Square",
      area: "Kirkos",
      latitude: 9.0107,
      longitude: 38.7613,
      startsAt: new Date("2099-12-20T04:00:00Z"),
      durationMinutes: 90,
      priceSantim: 15000,
      capacity: 10,
      organizerId: "host",
    })
    .returning({ id: events.id });
  await db.insert(users).values(person("guest", "Derartu Tulu"));
  await db.insert(payments).values([
    {
      txRef: "meda-00000000000000000000000000000001",
      eventId,
      userId: "guest",
      payerEmail: "d@example.com",
      amountSantim: 30000,
      spots: 2,
      status: "refund_due",
      chapaReference: "APx81",
      createdAt: new Date("2026-12-10T08:00:00Z"),
      verifiedAt: new Date("2026-12-10T08:05:00Z"),
    },
    {
      txRef: "meda-00000000000000000000000000000002",
      amountSantim: 15000,
      spots: 1,
      status: "refund_pending",
      refundReference: "RF-1",
      refundRequestedAt: new Date("2026-12-11T09:00:00Z"),
      createdAt: new Date("2026-12-11T08:00:00Z"),
    },
    { txRef: "meda-00000000000000000000000000000003", eventId, userId: "guest", amountSantim: 15000, spots: 1, status: "paid" },
    {
      txRef: "meda-00000000000000000000000000000005",
      payerEmail: "lost@example.com",
      amountSantim: 7000,
      spots: 1,
      chapaReference: "APx85",
      status: "refund_pending",
      refundMethod: "chapa",
      refundRequestedAt: new Date("2026-12-13T09:00:00Z"),
      createdAt: new Date("2026-12-13T08:00:00Z"),
    },
    { txRef: "meda-00000000000000000000000000000004", payerEmail: "noref@example.com", amountSantim: 5000, spots: 1, status: "refund_due", createdAt: new Date("2026-12-12T08:00:00Z") },
  ]);
}

describe("RefundsList", () => {
  it("lists what is owed with guest, event, amount, date and references, and the ways to refund each", async () => {
    await seed();
    await show();

    const owed = screen.getByRole("listitem", { name: "Derartu Tulu, 300 ETB" });
    expect(within(owed).getAllByText("Sunday run club")[0]).toBeInTheDocument();
    expect(within(owed).getByText("APx81")).toBeInTheDocument();
    expect(within(owed).getByText("meda-00000000000000000000000000000001")).toBeInTheDocument();
    expect(within(owed).getByText(/Dec 10/)).toBeInTheDocument();
    expect(within(owed).getByRole("button", { name: "Refund with Chapa" })).toBeInTheDocument();
    expect(within(owed).getByRole("button", { name: "Mark refunded" })).toBeInTheDocument();

    const waiting = screen.getByRole("listitem", { name: "Deleted account, 150 ETB" });
    expect(within(waiting).getByText("Deleted event")).toBeInTheDocument();
    expect(within(waiting).getByText(/^Sent to Chapa .+ Waiting for Chapa to finish\.$/)).toBeInTheDocument();
    expect(within(waiting).getByRole("button", { name: "Check with Chapa" })).toBeInTheDocument();
    expect(within(waiting).queryByRole("button", { name: "Refund with Chapa" })).not.toBeInTheDocument();

    // Chapa's refund API needs Chapa's own reference; without it, only refunding by hand is offered.
    const noReference = screen.getByRole("listitem", { name: "noref@example.com, 50 ETB" });
    expect(within(noReference).getByText("Not given")).toBeInTheDocument();
    expect(within(noReference).queryByRole("button", { name: "Refund with Chapa" })).not.toBeInTheDocument();
    expect(within(noReference).getByRole("button", { name: "Mark refunded" })).toBeInTheDocument();

    // Sent, but Chapa's answer was lost: offer a retry, not a check.
    const lost = screen.getByRole("listitem", { name: "lost@example.com, 70 ETB" });
    expect(within(lost).getByText(/^Sent to Chapa .+, but Chapa didn't confirm it\.$/)).toBeInTheDocument();
    expect(within(lost).getByRole("button", { name: "Try again with Chapa" })).toBeInTheDocument();
    expect(within(lost).queryByRole("button", { name: "Check with Chapa" })).not.toBeInTheDocument();

    expect(screen.getAllByRole("listitem")).toHaveLength(4);
  });

  it("says what the last action did, ignoring notices it doesn't know", async () => {
    window.history.replaceState(null, "", "/admin/refunds?notice=chapa-refused");
    await show({ notice: "chapa-refused" });
    expect(await findToast("Chapa refused that refund.")).toBeInTheDocument();
    // A failed refund is an error, announced as an alert (issue #102).
    expect(screen.getByRole("alert")).toHaveTextContent("Chapa refused that refund.");
    expect(window.location.search).toBe("");
    document.body.innerHTML = "";
    window.history.replaceState(null, "", "/admin/refunds?notice=%3Cb%3Ehi%3C%2Fb%3E");
    await show({ notice: "<b>hi</b>" });
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("says nothing is owed when the list is empty", async () => {
    await show();
    expect(screen.getByRole("heading", { name: "Nothing owed" })).toBeInTheDocument();
  });

  it("is a 404 for anyone who isn't an admin, signed out too", async () => {
    signedInUser.mockResolvedValue({ id: "someone", name: "S", email: "s@example.com" });
    await expect(show()).rejects.toThrow("NOT_FOUND");
    signedInUser.mockResolvedValue(null);
    await expect(show()).rejects.toThrow("NOT_FOUND");
  });

  it("asks for the admin's password up front when it wasn't typed recently (MED-45)", async () => {
    await seed();
    await show();
    expect(screen.queryByLabelText("Your password")).toBeNull();
    document.body.innerHTML = "";
    hasRecentPassword.mockResolvedValue(false);
    await show();
    expect(screen.getByLabelText("Your password")).toHaveAttribute("autocomplete", "current-password");
    expect(screen.queryByText(/^Nothing was done yet\./)).toBeNull();
    document.body.innerHTML = "";
    await show({ notice: "password" });
    expect(screen.getByText(/^Nothing was done yet\./)).toBeInTheDocument();
  });
});
