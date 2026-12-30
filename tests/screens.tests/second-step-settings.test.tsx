import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { findToast, queryToast, renderWithToaster } from "@/tests/support/test-toasts";

const actions = vi.hoisted(() => ({ startSecondStepAction: vi.fn(), confirmSecondStepAction: vi.fn(), renewBackupCodesAction: vi.fn(), turnOffSecondStepAction: vi.fn() }));
vi.mock("@/app/auth/second-step/set-up/actions", () => actions);

const { SecondStepSettings } = await import("@/app/auth/second-step/set-up/_components/second-step-settings");
const { SECOND_STEP_COPY } = await import("@/lib/auth/second-step-copy");
const { LocaleProvider } = await import("@/lib/i18n/locale-context");

const started = { appLink: "otpauth://totp/Meda", key: "KEY234", qrSvg: "<svg></svg>", backupCodes: ["aaaaa-bbbbb", "ccccc-ddddd"] };
const show = (isOn: boolean, canTurnOff = false) =>
  renderWithToaster(
    <LocaleProvider locale="en">
      <SecondStepSettings isOn={isOn} canTurnOff={canTurnOff} doneHref="/admin" />
    </LocaleProvider>,
  );

beforeEach(() => vi.resetAllMocks());

describe("SecondStepSettings (MED-44)", () => {
  it("goes from the password to the app to the backup codes, which come only once it's on", async () => {
    const user = userEvent.setup();
    actions.startSecondStepAction.mockResolvedValueOnce({ error: "Wrong password" }).mockResolvedValue({ started });
    actions.confirmSecondStepAction.mockResolvedValueOnce({ error: "Wrong code" }).mockResolvedValue({ confirmed: true });
    show(false);
    await user.type(screen.getByLabelText("Your password"), "secret");
    await user.click(screen.getByRole("button", { name: "Start" }));
    expect(await findToast("Wrong password")).toBeInTheDocument();
    await user.type(screen.getByLabelText("Your password"), "secret");
    await user.click(screen.getByRole("button", { name: "Start" }));

    expect(await screen.findByRole("img", { name: "QR code to add Meda to an authenticator app" })).toBeInTheDocument();
    expect(screen.getByDisplayValue("KEY234")).toBeInTheDocument();
    expect(screen.queryByText("aaaaa-bbbbb")).toBeNull();
    await user.type(screen.getByLabelText("6-digit code the app shows"), "000000");
    await user.click(screen.getByRole("button", { name: "Turn on" }));
    expect(await findToast("Wrong code")).toBeInTheDocument();
    await user.type(screen.getByLabelText("6-digit code the app shows"), "123456");
    await user.click(screen.getByRole("button", { name: "Turn on" }));

    expect(await screen.findByText("aaaaa-bbbbb")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "I've saved them" })).toHaveAttribute("href", "/admin");
  });

  it("offers an admin new backup codes but no way to turn it off", async () => {
    const user = userEvent.setup();
    actions.renewBackupCodesAction.mockResolvedValue({ backupCodes: ["eeeee-fffff"] });
    show(true);
    expect(screen.getByText("Admins can't turn this off.")).toBeInTheDocument();
    expect(screen.queryByText("Turn it off")).toBeNull();
    await user.click(screen.getByText("Get new backup codes"));
    await user.type(screen.getByLabelText("Your password"), "secret");
    await user.click(screen.getByRole("button", { name: "Get new codes" }));
    expect(await screen.findByText("eeeee-fffff")).toBeInTheDocument();
  });

  it("lets a partner's owner turn it off, and says so", async () => {
    const user = userEvent.setup();
    actions.turnOffSecondStepAction.mockResolvedValueOnce({ error: "Type your password.", field: "password" }).mockResolvedValue({ off: true });
    show(true, true);
    expect(screen.queryByText("Admins can't turn this off.")).toBeNull();
    const turnOff = within(screen.getByText("Turn it off").closest("details")!);
    await user.click(screen.getByText("Turn it off"));
    await user.click(turnOff.getByRole("button", { name: SECOND_STEP_COPY.en.setUp.turnOffSubmit }));
    expect(await turnOff.findByText("Type your password.")).toBeInTheDocument();
    expect(turnOff.getByLabelText("Your password")).toHaveAccessibleDescription("Type your password.");
    expect(queryToast("Type your password.")).toBeNull();

    await user.type(turnOff.getByLabelText("Your password"), "secret");
    await user.click(turnOff.getByRole("button", { name: SECOND_STEP_COPY.en.setUp.turnOffSubmit }));
    expect(await findToast(SECOND_STEP_COPY.en.setUp.turnedOff)).toBeInTheDocument();
  });
});
