// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AUTH_COPY } from "@/lib/auth/copy";
import { SECOND_STEP_COPY } from "@/lib/auth/second-step-copy";

const step = vi.hoisted(() => ({ loadSecondStep: vi.fn(), startSecondStep: vi.fn(), confirmSecondStep: vi.fn(), renewBackupCodes: vi.fn(), turnOffSecondStep: vi.fn() }));
vi.mock("@/lib/auth/second-step", () => step);
const user = { id: "u1", name: "Hana", email: "hana@example.com", image: null };
const getSignedInUser = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/server", () => ({ getSignedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
const blockedWhileViewingAs = vi.hoisted(() => vi.fn());
vi.mock("@/lib/admin/viewing-as", () => ({ blockedWhileViewingAs }));
const tellAboutAccountChange = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/change-emails", () => ({ tellAboutAccountChange }));
vi.mock("@/lib/i18n/server", () => ({ getLocale: async () => "en" }));
vi.mock("next/cache", () => ({ refresh: vi.fn() }));
const reportError = vi.hoisted(() => vi.fn());
vi.mock("@/lib/errors", async () => {
  const { createWithErrorReporting } = await import("@/lib/errors/with-error-reporting");
  return { reportError, withErrorReporting: createWithErrorReporting(reportError) };
});

const { confirmSecondStepAction, renewBackupCodesAction, startSecondStepAction, turnOffSecondStepAction } = await import("@/app/auth/second-step/set-up/actions");

const copy = SECOND_STEP_COPY.en.setUp;
const errors = AUTH_COPY.en.errors;
const started = { appLink: "otpauth://x", key: "KEY", qrSvg: "<svg/>", backupCodes: ["a"] };
const wrongPassword = { ok: false, code: "INVALID_PASSWORD", status: 400 };

function form(fields: Record<string, string> = {}): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(fields)) data.set(key, value);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  getSignedInUser.mockResolvedValue(user);
  blockedWhileViewingAs.mockResolvedValue(null);
  step.loadSecondStep.mockResolvedValue({ isOn: false, use: "required" });
  step.startSecondStep.mockResolvedValue({ ok: true, data: started });
  step.confirmSecondStep.mockResolvedValue({ ok: true, data: {} });
  step.renewBackupCodes.mockResolvedValue({ ok: true, data: ["b"] });
  step.turnOffSecondStep.mockResolvedValue({ ok: true, data: {} });
});

describe("every second-step action", () => {
  it.each([startSecondStepAction, confirmSecondStepAction, renewBackupCodesAction, turnOffSecondStepAction])("needs the person themselves", async (action) => {
    const typed = form({ password: "secret", otp: "123456", code: "123456" });
    blockedWhileViewingAs.mockResolvedValue("Not while viewing");
    expect(await action(null, typed)).toEqual({ error: "Not while viewing" });
    getSignedInUser.mockResolvedValue(null);
    await expect(action(null, typed)).rejects.toMatchObject({ digest: expect.stringContaining(";/auth/sign-in;") });
    for (const change of [step.startSecondStep, step.confirmSecondStep, step.renewBackupCodes, step.turnOffSecondStep]) expect(change).not.toHaveBeenCalled();
  });
});

describe("startSecondStepAction", () => {
  it("answers the right password with what the app needs", async () => {
    expect(await startSecondStepAction(null, form({ password: "secret" }))).toEqual({ started });
    expect(step.startSecondStep).toHaveBeenCalledWith(user, "secret");
  });

  it("starts nothing for people it isn't for, who have it already, or without the password", async () => {
    expect(await startSecondStepAction(null, form())).toEqual({ error: errors.passwordRequired, field: "password" });
    step.loadSecondStep.mockResolvedValue({ isOn: true, use: "required" });
    expect(await startSecondStepAction(null, form({ password: "secret" }))).toEqual({ error: copy.already });
    step.loadSecondStep.mockResolvedValue({ isOn: false, use: "not-offered" });
    expect(await startSecondStepAction(null, form({ password: "secret" }))).toEqual({ error: copy.notOffered });
    expect(step.startSecondStep).not.toHaveBeenCalled();
  });

  it("explains a wrong password without reporting it, and reports what nobody can fix", async () => {
    step.startSecondStep.mockResolvedValue(wrongPassword);
    expect(await startSecondStepAction(null, form({ password: "wrong" }))).toHaveProperty("error");
    expect(reportError).not.toHaveBeenCalled();
    step.startSecondStep.mockResolvedValue({ ok: false, code: "SOMETHING_ELSE", status: 500 });
    expect(await startSecondStepAction(null, form({ password: "secret" }))).toEqual({ error: errors.unknown });
    expect(JSON.stringify(reportError.mock.calls)).not.toMatch(/secret|hana@example/);
  });
});

describe("confirmSecondStepAction", () => {
  it("turns it on with a right code and emails the person", async () => {
    expect(await confirmSecondStepAction(null, form({ code: "123456" }))).toEqual({ confirmed: true });
    expect(step.confirmSecondStep).toHaveBeenCalledWith(user, "123456");
    expect(tellAboutAccountChange).toHaveBeenCalledWith(user, "second-step-on");
  });

  it("leaves it off for a wrong or half-typed code", async () => {
    expect(await confirmSecondStepAction(null, form({ code: "12" }))).toEqual({ error: errors.secondStepWrong, field: "code" });
    expect(step.confirmSecondStep).not.toHaveBeenCalled();
    step.confirmSecondStep.mockResolvedValue({ ok: false, code: "INVALID_CODE", status: 401 });
    expect(await confirmSecondStepAction(null, form({ code: "123456" }))).toEqual({ error: errors.secondStepWrong });
    expect(tellAboutAccountChange).not.toHaveBeenCalled();
  });
});

describe("renewBackupCodesAction", () => {
  it("shows new codes for the right password only", async () => {
    expect(await renewBackupCodesAction(null, form({ password: "secret" }))).toEqual({ backupCodes: ["b"] });
    expect(await renewBackupCodesAction(null, form())).toEqual({ error: errors.passwordRequired, field: "password" });
    step.renewBackupCodes.mockResolvedValue(wrongPassword);
    expect(await renewBackupCodesAction(null, form({ password: "wrong" }))).toHaveProperty("error");
  });
});

describe("turnOffSecondStepAction", () => {
  it("never turns it off for an admin", async () => {
    step.loadSecondStep.mockResolvedValue({ isOn: true, use: "required" });
    expect(await turnOffSecondStepAction(null, form({ password: "secret" }))).toEqual({ error: copy.adminKeeps });
    expect(step.turnOffSecondStep).not.toHaveBeenCalled();
  });

  it("turns it off for an owner with their password, and emails them", async () => {
    step.loadSecondStep.mockResolvedValue({ isOn: true, use: "offered" });
    step.turnOffSecondStep.mockResolvedValueOnce(wrongPassword);
    expect(await turnOffSecondStepAction(null, form({ password: "wrong" }))).toHaveProperty("error");
    expect(tellAboutAccountChange).not.toHaveBeenCalled();
    expect(await turnOffSecondStepAction(null, form({ password: "secret" }))).toEqual({ off: true });
    expect(tellAboutAccountChange).toHaveBeenCalledWith(user, "second-step-off");
  });
});
