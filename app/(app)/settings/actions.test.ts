// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const signedInUser = vi.fn();
const account = { renameAccount: vi.fn(), changeAccountPassword: vi.fn(), confirmPassword: vi.fn(), signOut: vi.fn() };
const reportError = vi.fn();
const refresh = vi.fn();
const deleteAccountData = vi.fn();
const addPayoutAccount = vi.fn();
const acceptHostTerms = vi.fn();
const tellAboutAccountChange = vi.fn();
const findPasswordOwner = vi.fn();
vi.mock("@/lib/auth/password-rules", async (original) => ({ ...(await original<typeof import("@/lib/auth/password-rules")>()), findPasswordOwner }));
const rememberBrowser = vi.fn();
vi.mock("@/lib/auth/known-browser", () => ({ rememberBrowser }));
vi.mock("@/lib/auth/change-emails", () => ({ tellAboutAccountChange }));
vi.mock("@/lib/hosts/service", () => ({ acceptHostTerms }));
vi.mock("@/lib/account/queries", () => ({ deleteAccountData }));
const endDevices = vi.fn();
vi.mock("@/lib/devices/service", () => ({ endDevices }));
vi.mock("server-only", () => ({}));
const loadMembership = vi.fn();
vi.mock("@/lib/organizations/workspace", () => ({ loadMembership }));
vi.mock("@/lib/payouts/service", () => ({ addPayoutAccount }));
vi.mock("@/lib/db/client", () => ({ getDb: () => "db" }));
/** Set to an admin's id to act as if that admin were viewing Meda as the person (issue #80). */
const viewing = vi.hoisted(() => ({ by: null as string | null }));
vi.mock("@/lib/auth/server", () => ({
  getSignedInUser: signedInUser,
  getSignedInSession: async () => {
    const user = await signedInUser();
    return user ? { id: "s-here", user, impersonatedBy: viewing.by } : null;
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

const { acceptHostTermsAction, addPayoutAccountAction, changePasswordAction, deleteAccountAction, signOutDevicesAction, updateNameAction } = await import("@/app/(app)/settings/actions");

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}

beforeEach(() => {
  viewing.by = null;
  vi.clearAllMocks();
  loadMembership.mockResolvedValue(null);
  findPasswordOwner.mockResolvedValue({ name: "Abebe", email: "abebe@example.com", minLength: 8 });
  signedInUser.mockResolvedValue({ id: "user-me", name: "Abebe", email: "abebe@example.com" });
  for (const fn of Object.values(account)) fn.mockResolvedValue({ ok: true });
  deleteAccountData.mockResolvedValue({ refundDue: [] });
});

describe("updateNameAction", () => {
  it("renames and refreshes the page", async () => {
    expect(await updateNameAction(null, form({ name: " Abebe  Bikila " }))).toEqual({ notice: "Name saved." });
    expect(account.renameAccount).toHaveBeenCalledWith("Abebe Bikila");
    expect(refresh).toHaveBeenCalledOnce();
  });

  it("keeps what was typed when the name is refused", async () => {
    expect(await updateNameAction(null, form({ name: "   " }))).toEqual({ error: "Enter your name.", field: "name", values: { name: "   " } });
    expect(account.renameAccount).not.toHaveBeenCalled();
  });

  it("reports a failure nobody can fix by retyping", async () => {
    account.renameAccount.mockResolvedValue({ ok: false, code: "FAILED_TO_UPDATE_USER", status: 500 });
    expect(await updateNameAction(null, form({ name: "Abebe" }))).toMatchObject({ error: "Something went wrong. Try again." });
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
    expect(tellAboutAccountChange).toHaveBeenCalledWith(expect.objectContaining({ id: "user-me", email: "abebe@example.com" }), "password");
    // The new password ended the old mark, so this browser gets a new one (MED-42).
    expect(rememberBrowser).toHaveBeenCalledWith("abebe@example.com");
  });

  it("refuses a new password that is easy to guess, or too short for this account (MED-46)", async () => {
    expect(await changePasswordAction(null, form({ currentPassword: "old-secret", newPassword: "ethiopia123" }))).toMatchObject({ error: expect.stringContaining("first guessed") });
    findPasswordOwner.mockResolvedValue({ name: "Abebe", email: "abebe@example.com", minLength: 12 });
    expect(await changePasswordAction(null, form({ currentPassword: "old-secret", newPassword: "new-secret" }))).toEqual({ error: "Use at least 12 characters for your password.", field: "newPassword" });
    expect(account.changeAccountPassword).not.toHaveBeenCalled();
  });

  it("says when the current password is wrong, without reporting it", async () => {
    account.changeAccountPassword.mockResolvedValue({ ok: false, code: "INVALID_PASSWORD", status: 400 });
    expect(await changePasswordAction(null, form({ currentPassword: "nope-nope", newPassword: "new-secret" }))).toEqual({
      error: "That's not your current password.",
    });
    expect(tellAboutAccountChange).not.toHaveBeenCalled();
    expect(reportError).not.toHaveBeenCalled();
  });
});

describe("deleteAccountAction", () => {
  it("deletes and goes to the home page", async () => {
    await expect(deleteAccountAction(null, form({ confirm: "yes", password: "secret" }))).rejects.toThrow("redirect:/");
    expect(account.confirmPassword).toHaveBeenCalledWith(expect.objectContaining({ id: "user-me" }), "secret");
    expect(deleteAccountData).toHaveBeenCalledWith("db", { userId: "user-me", now: expect.any(Date) });
    expect(account.signOut).toHaveBeenCalledOnce();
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
    account.confirmPassword.mockResolvedValue({ ok: false, code: "INVALID_PASSWORD", status: 400 });
    await deleteAccountAction(null, form({ confirm: "yes", password: "wrong" }));
    expect(deleteAccountData).not.toHaveBeenCalled();
  });

  it("does nothing until the box is ticked", async () => {
    expect(await deleteAccountAction(null, form({ password: "secret" }))).toEqual({
      error: "Tick the box to confirm you want to delete your account.",
      field: "confirm",
    });
    expect(account.confirmPassword).not.toHaveBeenCalled();
  });

  it("reports an unexpected refusal", async () => {
    account.confirmPassword.mockResolvedValue({ ok: false, code: "SOMETHING_NEW", status: 500 });
    expect(await deleteAccountAction(null, form({ confirm: "yes", password: "secret" }))).toEqual({ error: "Something went wrong. Try again." });
    expect(reportError).toHaveBeenCalledOnce();
  });

  it("explains and reports when the account couldn't be deleted, and keeps the person signed in", async () => {
    const failure = new Error("database down");
    deleteAccountData.mockRejectedValue(failure);
    expect(await deleteAccountAction(null, form({ confirm: "yes", password: "secret" }))).toEqual({
      error: "We couldn't delete your account, so nothing was removed. We've been told about it. Try again later.",
    });
    expect(reportError).toHaveBeenCalledWith(failure, { operation: "settings.delete_account", userId: "user-me" });
    expect(account.signOut).not.toHaveBeenCalled();
  });
});

describe("addPayoutAccountAction", () => {
  it("says how long to wait after too many bank account changes", async () => {
    addPayoutAccount.mockResolvedValue({ ok: false, reason: "too-many-tries", waitMinutes: 1440 });
    expect(await addPayoutAccountAction(null, form({ password: "secret", bankCode: "946", accountName: "Abebe", accountNumber: "1000" }))).toEqual({ error: "Too many tries. Wait 24 hours, then try again." });
    expect(tellAboutAccountChange).not.toHaveBeenCalled();
  });

  const details = { bankCode: "128", accountName: "Abebe Bikila", accountNumber: "1000123456789" };
  const typed = { ...details, password: "secret" };

  it("registers the host's bank account and refreshes", async () => {
    addPayoutAccount.mockResolvedValue({ ok: true, replaced: false });
    expect(await addPayoutAccountAction(null, form(typed))).toEqual({ notice: "Bank account saved. Your share of new payments goes there." });
    expect(account.confirmPassword).toHaveBeenCalledWith(expect.objectContaining({ id: "user-me" }), "secret");
    expect(tellAboutAccountChange).toHaveBeenCalledWith(expect.objectContaining({ email: "abebe@example.com" }), "bank-added");
    expect(addPayoutAccount).toHaveBeenCalledWith({ host: { id: "user-me", name: "Abebe" }, raw: details, now: expect.any(Date) });
    expect(refresh).toHaveBeenCalled();
  });

  it("says how long the money waits after a change, and emails about it (MED-45)", async () => {
    addPayoutAccount.mockResolvedValue({ ok: true, replaced: true });
    expect(await addPayoutAccountAction(null, form(typed))).toEqual({ notice: expect.stringContaining("nothing is sent to it for 72 hours") });
    expect(tellAboutAccountChange).toHaveBeenCalledWith(expect.anything(), "bank-replaced");
  });

  it("saves nothing without the right password (MED-45)", async () => {
    expect(await addPayoutAccountAction(null, form(details))).toEqual({ error: "Enter your password.", field: "password" });
    expect(account.confirmPassword).not.toHaveBeenCalled();
    account.confirmPassword.mockResolvedValue({ ok: false, code: "INVALID_PASSWORD", status: 400 });
    expect(await addPayoutAccountAction(null, form(typed))).toEqual({ error: "That's not your current password." });
    expect(addPayoutAccount).not.toHaveBeenCalled();
    expect(tellAboutAccountChange).not.toHaveBeenCalled();
  });

  it("refuses a partner's staff, because only its owner is paid", async () => {
    loadMembership.mockResolvedValue({ role: "manager" });
    expect(await addPayoutAccountAction(null, form(typed))).toEqual({ error: expect.stringContaining("owner") });
    expect(addPayoutAccount).not.toHaveBeenCalled();
    loadMembership.mockResolvedValue({ role: "owner" });
    addPayoutAccount.mockResolvedValue({ ok: true, replaced: false });
    expect(await addPayoutAccountAction(null, form(typed))).toMatchObject({ notice: expect.any(String) });
  });

  it("explains each wrong field and never echoes the account number", async () => {
    addPayoutAccount.mockResolvedValue({ ok: false, reason: "invalid", fields: ["bankCode", "accountNumber"] });
    const state = await addPayoutAccountAction(null, form(typed));
    expect(state).toEqual({
      error: "Choose your bank from the list. Enter the account number: 6 to 20 digits.",
      fieldErrors: { bankCode: "Choose your bank from the list.", accountNumber: "Enter the account number: 6 to 20 digits." },
    });
    expect(JSON.stringify(state)).not.toContain("1000123456789");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("says when Chapa refused the account", async () => {
    addPayoutAccount.mockResolvedValue({ ok: false, reason: "chapa-refused" });
    expect(await addPayoutAccountAction(null, form(typed))).toMatchObject({ error: expect.stringContaining("Chapa didn't accept that account") });
  });

  it("sends a signed-out visitor to sign in", async () => {
    signedInUser.mockResolvedValue(null);
    await expect(addPayoutAccountAction(null, form(details))).rejects.toThrow("redirect:/auth/sign-in");
    expect(addPayoutAccount).not.toHaveBeenCalled();
  });
});

describe("while a Meda admin views Meda as the person (issue #80)", () => {
  it("refuses the password, account deletion and payout account and name", async () => {
    viewing.by = "admin-1";
    const blocked = { error: "That's off while a Meda admin is viewing Meda as this person." };
    expect(await changePasswordAction(null, form({ currentPassword: "old-secret", newPassword: "new-secret" }))).toEqual(blocked);
    expect(await deleteAccountAction(null, form({ confirm: "yes", password: "secret" }))).toEqual(blocked);
    expect(await addPayoutAccountAction(null, form({ bankCode: "1", accountName: "A", accountNumber: "1000" }))).toEqual(blocked);
    expect(await updateNameAction(null, form({ name: "Someone Else" }))).toMatchObject(blocked);
    expect(account.renameAccount).not.toHaveBeenCalled();
    expect(account.changeAccountPassword).not.toHaveBeenCalled();
    expect(account.confirmPassword).not.toHaveBeenCalled();
    expect(addPayoutAccount).not.toHaveBeenCalled();
  });
});

describe("signOutDevicesAction (MED-43)", () => {
  it("signs out the chosen device, or every other one", async () => {
    expect(await signOutDevicesAction(null, form({ device: "s-phone" }))).toEqual({ notice: "Signed out." });
    expect(endDevices).toHaveBeenLastCalledWith({ userId: "user-me", currentId: "s-here", deviceId: "s-phone" });
    expect(await signOutDevicesAction(null, form({}))).toEqual({ notice: "Your other devices are signed out." });
    expect(endDevices).toHaveBeenLastCalledWith({ userId: "user-me", currentId: "s-here", deviceId: undefined });
    expect(refresh).toHaveBeenCalledTimes(2);
  });

  it("does nothing for a visitor, or an admin viewing as the person", async () => {
    viewing.by = "admin-1";
    expect(await signOutDevicesAction(null, form({}))).toMatchObject({ error: expect.any(String) });
    signedInUser.mockResolvedValue(null);
    await expect(signOutDevicesAction(null, form({}))).rejects.toThrow("redirect:/auth/sign-in");
    expect(endDevices).not.toHaveBeenCalled();
  });
});

describe("acceptHostTermsAction (issue #87)", () => {
  it("records the person's acceptance and refreshes", async () => {
    expect(await acceptHostTermsAction()).toEqual({ notice: "Thanks. You can host paid events now." });
    expect(acceptHostTerms).toHaveBeenCalledWith({ userId: "user-me", now: expect.any(Date) });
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
