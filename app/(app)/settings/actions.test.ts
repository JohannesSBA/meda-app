// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const signedInUser = vi.fn();
const account = { renameAccount: vi.fn(), changeAccountPassword: vi.fn(), deleteAccount: vi.fn() };
const reportError = vi.fn();
const refresh = vi.fn();
const deleteAccountData = vi.fn();
const rememberPerson = vi.fn();
const addPayoutAccount = vi.fn();
const acceptHostTerms = vi.fn();
vi.mock("@/lib/hosts/service", () => ({ acceptHostTerms }));
vi.mock("@/lib/account/queries", () => ({ deleteAccountData }));
vi.mock("server-only", () => ({}));
const loadMembership = vi.fn();
vi.mock("@/lib/organizations/workspace", () => ({ loadMembership }));
vi.mock("@/lib/payouts/service", () => ({ addPayoutAccount }));
vi.mock("@/lib/people/queries", () => ({ rememberPerson }));
vi.mock("@/lib/db/client", () => ({ getDb: () => "db" }));
/** Set to an admin's id to act as if that admin were viewing Meda as the person (issue #80). */
const viewing = vi.hoisted(() => ({ by: null as string | null }));
vi.mock("@/lib/auth/server", () => ({
  getSignedInUser: signedInUser,
  getSignedInSession: async () => {
    const user = await signedInUser();
    return user ? { user, impersonatedBy: viewing.by } : null;
  },
  SIGN_IN_PATH: "/auth/sign-in",
}));
vi.mock("@/lib/auth/account-settings", () => account);
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn, reportError }));
vi.mock("next/cache", () => ({ refresh }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));

const { acceptHostTermsAction, addPayoutAccountAction, changePasswordAction, deleteAccountAction, updateNameAction } = await import("@/app/(app)/settings/actions");

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

beforeEach(() => {
  viewing.by = null;
  vi.clearAllMocks();
  loadMembership.mockResolvedValue(null);
  signedInUser.mockResolvedValue({ id: "user-me", name: "Abebe", email: "abebe@example.com" });
  for (const fn of Object.values(account)) fn.mockResolvedValue({ ok: true });
  deleteAccountData.mockResolvedValue({ refundDue: [] });
});

describe("updateNameAction", () => {
  it("renames and refreshes the page", async () => {
    expect(await updateNameAction(null, form({ name: " Abebe  Bikila " }))).toEqual({ notice: "Name saved." });
    expect(account.renameAccount).toHaveBeenCalledWith("Abebe Bikila");
    expect(rememberPerson).toHaveBeenCalledWith("db", { userId: "user-me", name: "Abebe Bikila", now: expect.any(Date) });
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("keeps what was typed when the name is refused", async () => {
    expect(await updateNameAction(null, form({ name: "   " }))).toEqual({ error: "Enter your name.", values: { name: "   " } });
    expect(account.renameAccount).not.toHaveBeenCalled();
  });

  it("reports a Neon failure nobody can fix by retyping", async () => {
    account.renameAccount.mockResolvedValue({ ok: false, code: "NETWORK_DNS", status: 502 });
    expect(await updateNameAction(null, form({ name: "Abebe" }))).toMatchObject({ error: expect.stringContaining("couldn't reach") });
    expect(reportError).toHaveBeenCalledWith(expect.any(Error), expect.objectContaining({ operation: "settings.update_name", userId: "user-me" }));
  });

  it("sends a signed-out person to sign in before reading the form", async () => {
    signedInUser.mockResolvedValue(null);
    await expect(updateNameAction(null, form({ name: "Abebe" }))).rejects.toThrow("redirect:/auth/sign-in");
    expect(account.renameAccount).not.toHaveBeenCalled();
  });
});

describe("changePasswordAction", () => {
  it("changes the password", async () => {
    expect(await changePasswordAction(null, form({ currentPassword: "old-secret", newPassword: "new-secret" }))).toEqual({
      notice: "Password changed. Your other devices are signed out.",
    });
  });

  it("says when the current password is wrong, without reporting it", async () => {
    account.changeAccountPassword.mockResolvedValue({ ok: false, code: "invalid_password", status: 400 });
    expect(await changePasswordAction(null, form({ currentPassword: "nope-nope", newPassword: "new-secret" }))).toEqual({
      error: "That's not your current password.",
    });
    expect(reportError).not.toHaveBeenCalled();
  });
});

describe("deleteAccountAction", () => {
  it("deletes and goes to the home page", async () => {
    await expect(deleteAccountAction(null, form({ confirm: "yes", password: "secret" }))).rejects.toThrow("redirect:/");
    expect(account.deleteAccount).toHaveBeenCalledWith("user-me", "secret");
    expect(deleteAccountData).toHaveBeenCalledWith("db", { userId: "user-me", now: expect.any(Date) });
    expect(reportError).not.toHaveBeenCalled();
  });

  it("alerts the owner about paid bookings the deletion left owed back (issue #88)", async () => {
    deleteAccountData.mockResolvedValue({ refundDue: ["meda-1", "meda-2"] });
    await expect(deleteAccountAction(null, form({ confirm: "yes", password: "secret" }))).rejects.toThrow("redirect:/");
    expect(reportError).toHaveBeenCalledWith(expect.any(Error), {
      operation: "payments.refund_due",
      userId: "user-me",
      details: { reason: "account-deleted", txRefs: ["meda-1", "meda-2"] },
    });
  });

  it("keeps the person's data when the password is wrong", async () => {
    account.deleteAccount.mockResolvedValue({ ok: false, code: "invalid_password", status: 400 });
    await deleteAccountAction(null, form({ confirm: "yes", password: "wrong" }));
    expect(deleteAccountData).not.toHaveBeenCalled();
  });

  it("reports a failed data cleanup and still leaves, since the account is gone", async () => {
    const failure = new Error("database down");
    deleteAccountData.mockRejectedValue(failure);
    await expect(deleteAccountAction(null, form({ confirm: "yes", password: "secret" }))).rejects.toThrow("redirect:/");
    expect(reportError).toHaveBeenCalledWith(failure, { operation: "settings.delete_account_data", userId: "user-me" });
  });

  it("does nothing until the box is ticked", async () => {
    expect(await deleteAccountAction(null, form({ password: "secret" }))).toEqual({
      error: "Tick the box to confirm you want to delete your account.",
    });
    expect(account.deleteAccount).not.toHaveBeenCalled();
  });

  it("reports an unexpected Neon refusal", async () => {
    account.deleteAccount.mockResolvedValue({ ok: false, code: "feature_not_supported", status: 404 });
    expect(await deleteAccountAction(null, form({ confirm: "yes", password: "secret" }))).toEqual({ error: "Something went wrong. Try again." });
    expect(reportError).toHaveBeenCalledOnce();
  });

  it("explains and reports when the account couldn't be deleted, keeping the person's data", async () => {
    const failure = new Error("Neon API refused to delete the auth user: HTTP 500");
    account.deleteAccount.mockRejectedValue(failure);
    expect(await deleteAccountAction(null, form({ confirm: "yes", password: "secret" }))).toEqual({
      error: "We couldn't delete your account, so nothing was removed. We've been told about it. Try again later.",
    });
    expect(reportError).toHaveBeenCalledWith(failure, { operation: "settings.delete_account", userId: "user-me" });
    expect(deleteAccountData).not.toHaveBeenCalled();
  });
});

describe("addPayoutAccountAction", () => {
  const details = { bankCode: "128", accountName: "Abebe Bikila", accountNumber: "1000123456789" };

  it("registers the host's bank account and refreshes", async () => {
    addPayoutAccount.mockResolvedValue({ ok: true });
    expect(await addPayoutAccountAction(null, form(details))).toEqual({ notice: "Bank account saved. Your share of new payments goes there." });
    expect(addPayoutAccount).toHaveBeenCalledWith({ host: { id: "user-me", name: "Abebe" }, raw: details, now: expect.any(Date) });
    expect(refresh).toHaveBeenCalled();
  });

  it("refuses a partner's staff, because only its owner is paid", async () => {
    loadMembership.mockResolvedValue({ role: "staff" });
    expect(await addPayoutAccountAction(null, form(details))).toEqual({ error: expect.stringContaining("owner") });
    expect(addPayoutAccount).not.toHaveBeenCalled();
    loadMembership.mockResolvedValue({ role: "owner" });
    addPayoutAccount.mockResolvedValue({ ok: true });
    expect(await addPayoutAccountAction(null, form(details))).toMatchObject({ notice: expect.any(String) });
  });

  it("explains each wrong field and never echoes the account number", async () => {
    addPayoutAccount.mockResolvedValue({ ok: false, reason: "invalid", fields: ["bankCode", "accountNumber"] });
    const state = await addPayoutAccountAction(null, form(details));
    expect(state).toEqual({ error: "Choose your bank from the list. Enter the account number: 6 to 20 digits." });
    expect(JSON.stringify(state)).not.toContain("1000123456789");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("says when Chapa refused the account", async () => {
    addPayoutAccount.mockResolvedValue({ ok: false, reason: "chapa-refused" });
    expect(await addPayoutAccountAction(null, form(details))).toMatchObject({ error: expect.stringContaining("Chapa didn't accept that account") });
  });

  it("sends a signed-out visitor to sign in", async () => {
    signedInUser.mockResolvedValue(null);
    await expect(addPayoutAccountAction(null, form(details))).rejects.toThrow("redirect:/auth/sign-in");
    expect(addPayoutAccount).not.toHaveBeenCalled();
  });
});

describe("while a Meda admin views Meda as the person (issue #80)", () => {
  it("refuses the password, account deletion and payout account, but still lets the name change", async () => {
    viewing.by = "admin-1";
    const blocked = { error: "That's off while a Meda admin is viewing Meda as this person." };
    expect(await changePasswordAction(null, form({ currentPassword: "old-secret", newPassword: "new-secret" }))).toEqual(blocked);
    expect(await deleteAccountAction(null, form({ confirm: "yes", password: "secret" }))).toEqual(blocked);
    expect(await addPayoutAccountAction(null, form({ bankCode: "1", accountName: "A", accountNumber: "1000" }))).toEqual(blocked);
    expect(account.changeAccountPassword).not.toHaveBeenCalled();
    expect(account.deleteAccount).not.toHaveBeenCalled();
    expect(addPayoutAccount).not.toHaveBeenCalled();
  });
});

describe("acceptHostTermsAction (issue #87)", () => {
  it("records the person's acceptance and refreshes", async () => {
    expect(await acceptHostTermsAction()).toEqual({ notice: "Thanks. You can host paid events now." });
    expect(acceptHostTerms).toHaveBeenCalledWith({ userId: "user-me", name: "Abebe", now: expect.any(Date) });
    expect(refresh).toHaveBeenCalled();
  });

  it("can't be done by an admin viewing as the person", async () => {
    viewing.by = "admin-1";
    expect(await acceptHostTermsAction()).toMatchObject({ error: expect.any(String) });
    expect(acceptHostTerms).not.toHaveBeenCalled();
  });

  it("sends a signed-out visitor to sign in", async () => {
    signedInUser.mockResolvedValue(null);
    await expect(acceptHostTermsAction()).rejects.toThrow("redirect:/auth/sign-in");
    expect(acceptHostTerms).not.toHaveBeenCalled();
  });
});
