import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const user = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/server", () => ({ AFTER_SIGN_IN_PATH: "/dashboard", SIGN_IN_PATH: "/auth/sign-in", getSignedInUser: user }));
vi.mock("@/lib/devices/service", () => ({ SIGNED_OUT_PARAM: "out", loadDeviceLimit: async () => 3 }));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => {
    throw new Error(`redirected to ${to}`);
  },
}));
vi.mock("@/app/_components/language-switch", () => ({ LanguageToggle: () => null }));

const { default: DeviceLimitPage } = await import("@/app/auth/device-limit/page");
const show = async (params: Record<string, string | string[]>) => render(await DeviceLimitPage({ params: Promise.resolve({}), searchParams: Promise.resolve(params) }));

describe("DeviceLimitPage", () => {
  beforeEach(() => void user.mockResolvedValue({ id: "me" }));

  it("says which device was signed out, and goes on to where the person was headed", async () => {
    await show({ out: "phone-chrome", next: "/my-events" });
    expect(screen.getByText(/up to 3 devices/)).toBeInTheDocument();
    expect(screen.getByRole("listitem")).toHaveTextContent("Phone, Chrome");
    expect(screen.getByRole("link", { name: "Continue" })).toHaveAttribute("href", "/my-events");
  });

  it("follows no address to another site, and shows none of its words", async () => {
    await show({ out: ["Call 0911", "computer-edge"], next: "https://evil.example" });
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual(["A device", "Computer, Edge"]);
    expect(screen.getByRole("link", { name: "Continue" })).toHaveAttribute("href", "/dashboard");
  });

  it("sends a signed-out visitor to sign in", async () => {
    user.mockResolvedValue(null);
    await expect(show({ out: "phone-chrome" })).rejects.toThrow("redirected to /auth/sign-in");
  });
});
