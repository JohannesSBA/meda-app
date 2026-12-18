import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { getLocale } from "@/lib/i18n/server";

const signedInUser = vi.fn();
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/app/(app)/settings/actions", () => ({
  updateNameAction: vi.fn(),
  changePasswordAction: vi.fn(),
  deleteAccountAction: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));

const { SettingsSections } = await import("@/app/(app)/settings/_components/settings-sections");

describe("SettingsSections", () => {
  it("has a section for each setting, filled in for the person", async () => {
    signedInUser.mockResolvedValue({ id: "user-me", name: "Abebe Bikila", email: "abebe@example.com" });
    render(await SettingsSections());

    for (const name of ["Name", "Email", "Password", "Language", "Notifications", "Delete your account"]) {
      expect(screen.getByRole("region", { name })).toBeInTheDocument();
    }
    expect(screen.getByRole("textbox", { name: "Your name" })).toHaveValue("Abebe Bikila");
    expect(screen.getByText("abebe@example.com")).toBeInTheDocument();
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

  it("sends someone whose session expired to sign in", async () => {
    signedInUser.mockResolvedValue(null);
    await expect(SettingsSections()).rejects.toThrow("redirect:/auth/sign-in");
  });
});
