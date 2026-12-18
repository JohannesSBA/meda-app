import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

const signedInUser = vi.fn();
vi.mock("@/lib/auth/server", () => ({ getSignedInUser: signedInUser, SIGN_IN_PATH: "/auth/sign-in" }));
vi.mock("@/app/(signed-in)/settings/actions", () => ({
  updateNameAction: vi.fn(),
  changePasswordAction: vi.fn(),
  deleteAccountAction: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));

const { SettingsSections } = await import("@/app/(signed-in)/settings/_components/settings-sections");

describe("SettingsSections", () => {
  it("has a section for each setting, filled in for the person", async () => {
    signedInUser.mockResolvedValue({ id: "user-me", name: "Abebe Bikila", email: "abebe@example.com" });
    render(await SettingsSections());

    for (const name of ["Name", "Email", "Password", "Notifications", "Delete your account"]) {
      expect(screen.getByRole("region", { name })).toBeInTheDocument();
    }
    expect(screen.getByRole("textbox", { name: "Your name" })).toHaveValue("Abebe Bikila");
    expect(screen.getByText("abebe@example.com")).toBeInTheDocument();
  });

  it("sends someone whose session expired to sign in", async () => {
    signedInUser.mockResolvedValue(null);
    await expect(SettingsSections()).rejects.toThrow("redirect:/auth/sign-in");
  });
});
