// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const signedInUser = vi.fn();
const service = { addPartner: vi.fn(), changePartner: vi.fn(), inviteOwner: vi.fn() };
vi.mock("@/lib/admin/access", () => ({ isAdmin: async (id: string) => id === "admin-1" }));
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser }));
vi.mock("@/lib/organizations/service", () => service);
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirected to ${to}`);
  },
  notFound: () => {
    throw new Error("not found");
  },
}));

const { addPartnerAction, changePartnerAction, editPartnerAction, inviteOwnerAction } = await import("@/app/(app)/admin/partners/actions");

const ID = "6f1c9a52-4d7e-4b8a-9c3f-2a1b0c9d8e7f";
const SEEN = "2026-12-22T09:00:00.000Z";
const DEAL = { name: "Bole pitch", amountEtb: "5000", period: "month", paidUntil: "", notes: "" };
const PARSED = { name: "Bole pitch", dealAmountSantim: 500_000, dealPeriod: "month", paidUntil: null, notes: null };

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  signedInUser.mockResolvedValue({ id: "admin-1" });
});

describe("partner actions", () => {
  it("adds a partner and opens its page, saying whether the email went out", async () => {
    service.addPartner.mockResolvedValueOnce({ ok: true, organizationId: ID, emailed: true }).mockResolvedValueOnce({ ok: true, organizationId: ID, emailed: false });
    const data = form({ ...DEAL, email: "owner@pitch.et" });
    await expect(addPartnerAction(null, data)).rejects.toThrow(`redirected to /admin/partners/${ID}?notice=created`);
    expect(service.addPartner).toHaveBeenCalledWith({ adminId: "admin-1", input: { ...PARSED, email: "owner@pitch.et" }, now: expect.any(Date) });
    await expect(addPartnerAction(null, data)).rejects.toThrow("notice=created-no-email");
  });

  it("gives the form back with what was typed when a field or the address is refused", async () => {
    expect(await addPartnerAction(null, form({ ...DEAL, amountEtb: "lots", email: "owner@pitch.et" }))).toMatchObject({
      formError: "fields",
      errors: { amountEtb: "amount" },
      values: { amountEtb: "lots", name: "Bole pitch" },
    });
    expect(service.addPartner).not.toHaveBeenCalled();
    service.addPartner.mockResolvedValue({ ok: false, reason: "email-used" });
    expect(await addPartnerAction(null, form({ ...DEAL, email: "owner@pitch.et" }))).toMatchObject({ formError: "fields", errors: { email: "email-used" } });
    service.addPartner.mockResolvedValue({ ok: false, reason: "feature-disabled" });
    expect(await addPartnerAction(null, form({ ...DEAL, email: "owner@pitch.et" }))).toMatchObject({ formError: "feature-disabled", errors: {} });
  });

  it("edits the version of the deal the admin saw", async () => {
    service.changePartner.mockResolvedValueOnce({ ok: true }).mockResolvedValueOnce({ ok: false, reason: "changed" });
    await expect(editPartnerAction(ID, SEEN, null, form(DEAL))).rejects.toThrow("notice=saved");
    expect(service.changePartner).toHaveBeenCalledWith(expect.objectContaining({ organizationId: ID, seen: SEEN, change: { kind: "edit", input: PARSED } }));
    expect(await editPartnerAction(ID, SEEN, null, form(DEAL))).toMatchObject({ formError: "changed", values: { name: "Bole pitch" } });
  });

  it("sends the invite again, or says what is wrong with the address", async () => {
    service.inviteOwner.mockResolvedValueOnce({ ok: true, emailed: true }).mockResolvedValueOnce({ ok: false, reason: "email-invited" });
    await expect(inviteOwnerAction(ID, SEEN, null, form({ email: "Owner@pitch.et" }))).rejects.toThrow("notice=invited");
    expect(service.inviteOwner).toHaveBeenCalledWith(expect.objectContaining({ seen: SEEN, email: "owner@pitch.et" }));
    expect(await inviteOwnerAction(ID, SEEN, null, form({ email: "owner@pitch.et" }))).toMatchObject({ errors: { email: "email-invited" } });
    expect(await inviteOwnerAction(ID, SEEN, null, form({ email: "nope" }))).toMatchObject({ errors: { email: "email" } });
  });

  it.each([
    ["payment", "paid"],
    ["pause", "paused"],
    ["resume", "resumed"],
  ])("runs the %s button", async (change, notice) => {
    service.changePartner.mockResolvedValue({ ok: true });
    await expect(changePartnerAction(form({ organizationId: ID, seen: SEEN, change }))).rejects.toThrow(`redirected to /admin/partners/${ID}?notice=${notice}`);
    expect(service.changePartner).toHaveBeenCalledWith(expect.objectContaining({ seen: SEEN, change: { kind: change } }));
  });

  it("shows the partner as it is now when it changed, and the list when it is gone", async () => {
    const data = form({ organizationId: ID, seen: SEEN, change: "payment" });
    service.changePartner.mockResolvedValueOnce({ ok: false, reason: "changed" }).mockResolvedValueOnce({ ok: false, reason: "no-partner" });
    await expect(changePartnerAction(data)).rejects.toThrow("notice=changed");
    await expect(changePartnerAction(data)).rejects.toThrow("redirected to /admin/partners?notice=no-partner");
    await expect(changePartnerAction(form({ organizationId: ID, seen: SEEN, change: "delete" }))).rejects.toThrow("doesn't know");
  });

  it("is a 404 for everyone else", async () => {
    for (const user of [null, { id: "organizer" }]) {
      signedInUser.mockResolvedValue(user);
      await expect(addPartnerAction(null, form(DEAL))).rejects.toThrow("not found");
      await expect(editPartnerAction(ID, SEEN, null, form(DEAL))).rejects.toThrow("not found");
      await expect(inviteOwnerAction(ID, SEEN, null, form({}))).rejects.toThrow("not found");
      await expect(changePartnerAction(form({ change: "pause" }))).rejects.toThrow("not found");
    }
    for (const call of Object.values(service)) expect(call).not.toHaveBeenCalled();
  });
});
