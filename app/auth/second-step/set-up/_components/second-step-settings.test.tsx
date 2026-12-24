import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const actions = vi.hoisted(() => ({ startSecondStepAction: vi.fn(), confirmSecondStepAction: vi.fn(), renewBackupCodesAction: vi.fn(), turnOffSecondStepAction: vi.fn() }));
vi.mock("@/app/auth/second-step/set-up/actions", () => actions);

const { SecondStepSettings } = await import("@/app/auth/second-step/set-up/_components/second-step-settings");
const { LocaleProvider } = await import("@/lib/i18n/locale-context");

const started = { appLink: "otpauth://totp/Meda", key: "KEY234", qrSvg: "<svg></svg>", backupCodes: ["aaaaa-bbbbb", "ccccc-ddddd"] };
const show = (isOn: boolean, canTurnOff = false) =>
  render(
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
    expect(await screen.findByRole("alert")).toHaveTextContent("Wrong password");
    await user.type(screen.getByLabelText("Your password"), "secret");
    await user.click(screen.getByRole("button", { name: "Start" }));

    expect(await screen.findByRole("img", { name: "QR code to add Meda to an authenticator app" })).toBeInTheDocument();
    expect(screen.getByDisplayValue("KEY234")).toBeInTheDocument();
    expect(screen.queryByText("aaaaa-bbbbb")).toBeNull();
    await user.type(screen.getByLabelText("6-digit code the app shows"), "000000");
    await user.click(screen.getByRole("button", { name: "Turn on" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Wrong code");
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

  it("lets a partner's owner turn it off", () => {
    show(true, true);
    expect(screen.getByText("Turn it off")).toBeInTheDocument();
    expect(screen.queryByText("Admins can't turn this off.")).toBeNull();
  });
});
