import type { ReactNode } from "react";
import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getLocale } from "@/lib/i18n/server";

// These legacy screen fixtures model enabled payments; actual flag boundaries are tested separately.
vi.mock("@/components/feature-flags/provider", () => ({ FeatureGate: ({ children }: { children: ReactNode }) => children }));
const signedInUser = vi.fn();
const getSignedInSession = async () => {
  const user = await signedInUser();
  return user ? { id: "s-here", user } : null;
};
const devices = vi.hoisted(() => vi.fn());
const secondStep = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/second-step", () => ({ loadSecondStep: secondStep }));
vi.mock("@/lib/devices/service", () => ({ loadDevices: devices }));
vi.mock("@/lib/auth/server", () => ({ getSignedInSession, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/app/(app)/settings/actions", () => ({
  updateNameAction: vi.fn(),
  changePasswordAction: vi.fn(),
  deleteAccountAction: vi.fn(),
  addPayoutAccountAction: vi.fn(),
  acceptHostTermsAction: vi.fn(),
  signOutDevicesAction: vi.fn(),
}));
const hostTermsAcceptedAt = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/password-rules", () => ({ findPasswordOwner: async () => ({ minLength: 12 }) }));
vi.mock("@/lib/hosts/service", () => ({ loadHostTermsAcceptedAt: hostTermsAcceptedAt }));
const payoutSettings = vi.hoisted(() => vi.fn());
vi.mock("@/lib/payouts/service", () => ({ loadPayoutSettings: payoutSettings }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));

const { SettingsSections } = await import("@/app/(app)/settings/_components/settings-sections");

describe("SettingsSections", () => {
  beforeEach(() => {
    payoutSettings.mockResolvedValue({ paymentsOn: false });
    hostTermsAcceptedAt.mockResolvedValue(null);
    devices.mockResolvedValue({ devices: [], limit: 10 });
    secondStep.mockResolvedValue({ isOn: false, use: "not-offered" });
  });

  it("has a section for each setting, filled in for the person", async () => {
    signedInUser.mockResolvedValue({ id: "user-me", name: "Abebe Bikila", email: "abebe@example.com" });
    render(await SettingsSections());

    for (const name of ["Name", "Email", "Password", "Where you're signed in", "Getting paid", "Host terms", "Language", "Profile picture", "Delete your account"]) {
      expect(screen.getByRole("region", { name })).toBeInTheDocument();
    }
    expect(screen.getByRole("textbox", { name: "Your name" })).toHaveValue("Abebe Bikila");
    expect(screen.getAllByText("abebe@example.com")[0]).toBeInTheDocument();
    expect(screen.getByText(/^At least 12 characters/)).toBeInTheDocument();
  });

  it("shows and loads just one setting on a page of its own (MED-84)", async () => {
    signedInUser.mockResolvedValue({ id: "user-me", name: "Abebe Bikila", email: "abebe@example.com" });
    devices.mockClear();
    render(await SettingsSections({ only: "name" }));
    expect(screen.getAllByRole("region").map((region) => region.getAttribute("aria-labelledby"))).toEqual(["settings-name-title"]);
    expect(screen.getByRole("heading", { level: 1, name: "Name" })).toBeInTheDocument();
    expect(devices).not.toHaveBeenCalled();
  });

  it("lets the person pick a language, with the current one pressed", async () => {
    signedInUser.mockResolvedValue({ id: "user-me", name: "Abebe Bikila", email: "abebe@example.com" });
    render(await SettingsSections());

    expect(screen.getByRole("button", { name: "English" })).toHaveAttribute("aria-pressed", "true");
    const amharic = screen.getByRole("button", { name: "አማርኛ" });
    expect(amharic).toHaveAttribute("aria-pressed", "false");
    expect(amharic).toHaveAttribute("name", "locale");
    expect(amharic).toHaveAttribute("value", "am");
  });

  it("speaks Amharic when the person chose it", async () => {
    vi.mocked(getLocale).mockResolvedValueOnce("am");
    signedInUser.mockResolvedValue({ id: "user-me", name: "Abebe Bikila", email: "abebe@example.com" });
    render(await SettingsSections());

    expect(screen.getByRole("region", { name: "ቋንቋ" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "አማርኛ" })).toHaveAttribute("aria-pressed", "true");
  });

  it("offers the second step only to those who can have it (MED-44)", async () => {
    signedInUser.mockResolvedValue({ id: "user-me", name: "Abebe Bikila", email: "abebe@example.com" });
    const region = () => screen.queryByRole("region", { name: "Second step" });
    const { unmount } = render(await SettingsSections());
    expect(region()).not.toBeInTheDocument();
    unmount();
    secondStep.mockResolvedValue({ isOn: false, use: "offered" });
    const offered = render(await SettingsSections());
    expect(within(region()!).getByRole("link", { name: "Set it up" })).toHaveAttribute("href", "/auth/second-step/set-up");
    offered.unmount();
    // Someone who stopped owning a partner can still turn it off.
    secondStep.mockResolvedValue({ isOn: true, use: "not-offered" });
    render(await SettingsSections());
    expect(within(region()!).getByRole("link", { name: "Change" })).toBeInTheDocument();
  });

  it("lists where the person is signed in, with a way out of every other device (MED-43)", async () => {
    signedInUser.mockResolvedValue({ id: "user-me", name: "Abebe Bikila", email: "abebe@example.com" });
    const lastSeenAt = new Date("2026-12-23T09:00:00Z");
    const here = { id: "s-here", device: "computer-firefox", lastSeenAt };
    devices.mockResolvedValue({ limit: 3, devices: [here, { id: "s-phone", device: "phone-chrome", lastSeenAt }, { id: "s-old", device: null, lastSeenAt }] });
    const { unmount } = render(await SettingsSections());
    const region = within(screen.getByRole("region", { name: "Where you're signed in" }));
    expect(devices).toHaveBeenCalledWith("user-me");
    expect(region.getByText(/up to 3 devices/)).toBeInTheDocument();
    const [first, phone, unknown] = region.getAllByRole("listitem");
    expect(first).toHaveTextContent("Computer, FirefoxThis device");
    expect(within(first).queryByRole("button")).not.toBeInTheDocument();
    expect(within(phone).getByRole("button", { name: /^Sign out Phone, Chrome, Last used Wed, Dec 23, 12:00/ })).toHaveValue("s-phone");
    expect(unknown).toHaveTextContent("A device");
    expect(region.getByRole("button", { name: "Sign out all other devices" })).toBeInTheDocument();
    unmount();

    devices.mockResolvedValue({ limit: 3, devices: [here] });
    render(await SettingsSections());
    expect(screen.getByText("You're signed in only here.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Sign out/ })).not.toBeInTheDocument();
  });

  it("sends someone whose session expired to sign in", async () => {
    signedInUser.mockResolvedValue(null);
    await expect(SettingsSections()).rejects.toThrow("redirect:/auth/sign-in");
  });

  describe("Getting paid", () => {
    const banks = [
      { code: "128", name: "Commercial Bank of Ethiopia" },
      { code: "855", name: "telebirr" },
    ];
    const region = () => screen.getByRole("region", { name: "Getting paid" });

    it("says there's nothing to set up while payments are off", async () => {
      signedInUser.mockResolvedValue({ id: "user-me", name: "Abebe Bikila", email: "abebe@example.com" });
      render(await SettingsSections());
      expect(region()).toHaveTextContent("Online payment isn't switched on yet");
      expect(screen.queryByRole("combobox", { name: "Bank" })).not.toBeInTheDocument();
    });

    it("asks a host without an account for their bank details, with Meda's fee", async () => {
      payoutSettings.mockResolvedValue({ paymentsOn: true, account: null, banks, feeBasisPoints: 750 });
      signedInUser.mockResolvedValue({ id: "user-me", name: "Abebe Bikila", email: "abebe@example.com" });
      render(await SettingsSections());
      expect(region()).toHaveTextContent("Meda keeps 7.5% of each payment and the rest goes to your bank account.");
      expect(screen.getByRole("option", { name: "telebirr" })).toHaveValue("855");
      expect(screen.getByRole("textbox", { name: "Name on the account" })).toBeInTheDocument();
      expect(screen.getByRole("textbox", { name: "Account number" })).toBeInTheDocument();
      expect(screen.getByLabelText("Your Meda password")).toHaveAttribute("type", "password");
      expect(screen.getByRole("button", { name: "Save bank account" })).toBeInTheDocument();
    });

    it("shows the saved account by bank and last four digits, whether Meda holds the money, and a way to change it", async () => {
      payoutSettings.mockResolvedValue({
        paymentsOn: true,
        account: { bankName: "telebirr", accountLast4: "6789", accountName: "Abebe Bikila", splitApprovedAt: null, replacedAt: null },
        banks,
        feeBasisPoints: 500,
      });
      signedInUser.mockResolvedValue({ id: "user-me", name: "Abebe Bikila", email: "abebe@example.com" });
      render(await SettingsSections());
      expect(region()).toHaveTextContent("Paid to telebirr, account ending 6789");
      expect(region()).toHaveTextContent("In the name of Abebe Bikila");
      expect(region()).toHaveTextContent("Until Meda verifies you as a host, what guests pay stays with Meda");
      expect(screen.getByText("Use a different account")).toBeInTheDocument();
    });

    it("tells a verified host Chapa pays them at each payment", async () => {
      payoutSettings.mockResolvedValue({
        paymentsOn: true,
        account: { bankName: "telebirr", accountLast4: "6789", accountName: "Abebe Bikila", splitApprovedAt: new Date("2026-12-18T10:00:00Z"), replacedAt: new Date("2026-12-01T10:00:00Z") },
        banks,
        feeBasisPoints: 500,
      });
      signedInUser.mockResolvedValue({ id: "user-me", name: "Abebe Bikila", email: "abebe@example.com" });
      render(await SettingsSections());
      expect(region()).toHaveTextContent("You're a verified host, so Chapa sends your share straight to this account at each payment.");
      expect(region()).not.toHaveTextContent("Meda sends nothing to it until");
    });

    it("says until when nothing goes to an account that was just changed (MED-45)", async () => {
      const account = { bankName: "telebirr", accountLast4: "6789", accountName: "Abebe Bikila", splitApprovedAt: null, replacedAt: new Date() };
      payoutSettings.mockResolvedValue({ paymentsOn: true, account, banks, feeBasisPoints: 500 });
      signedInUser.mockResolvedValue({ id: "user-me", name: "Abebe Bikila", email: "abebe@example.com" });
      render(await SettingsSections());
      expect(region()).toHaveTextContent("This account is new, so Meda sends nothing to it until");
    });

    it("says so when Chapa's bank list couldn't be loaded", async () => {
      payoutSettings.mockResolvedValue({ paymentsOn: true, account: null, banks: null, feeBasisPoints: 500 });
      signedInUser.mockResolvedValue({ id: "user-me", name: "Abebe Bikila", email: "abebe@example.com" });
      render(await SettingsSections());
      expect(screen.getByRole("alert")).toHaveTextContent("We couldn't get the list of banks from Chapa");
    });
  });

  describe("Host terms (issue #87)", () => {
    it("asks a host who hasn't accepted them to read and accept, and links to them", async () => {
      signedInUser.mockResolvedValue({ id: "user-me", name: "Abebe Bikila", email: "abebe@example.com" });
      render(await SettingsSections());
      const section = screen.getByRole("region", { name: "Host terms" });
      expect(section).toHaveTextContent("Before you host your first paid event, read and accept Meda's host terms");
      expect(screen.getByRole("link", { name: "Read the host terms" })).toHaveAttribute("href", "/terms#host-terms");
      expect(screen.getByRole("button", { name: "I accept the host terms" })).toBeInTheDocument();
    });

    it("says when they were accepted, without the button", async () => {
      signedInUser.mockResolvedValue({ id: "user-me", name: "Abebe Bikila", email: "abebe@example.com" });
      hostTermsAcceptedAt.mockResolvedValue(new Date("2026-12-19T09:00:00Z"));
      render(await SettingsSections());
      expect(screen.getByText("You accepted the host terms on Sat, Dec 19.")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "I accept the host terms" })).not.toBeInTheDocument();
    });
  });
});
