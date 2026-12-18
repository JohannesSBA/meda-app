import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const push = vi.fn();
vi.mock("next/navigation", () => ({ usePathname: () => "/events", useRouter: () => ({ push }) }));

const { SignInLink } = await import("@/app/(app)/_components/sign-in-link");

afterEach(() => {
  push.mockClear();
  window.history.replaceState(null, "", "/");
});

describe("SignInLink", () => {
  it("points at sign-in with the current page as the return path", () => {
    render(<SignInLink signInPath="/auth/sign-in" label="Sign in" />);
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/auth/sign-in?next=%2Fevents");
  });

  it("keeps the page's query string when pressed", () => {
    window.history.replaceState(null, "", "/events?q=bole&page=2");
    render(<SignInLink signInPath="/auth/sign-in" label="Sign in" />);
    fireEvent.click(screen.getByRole("link", { name: "Sign in" }));
    expect(push).toHaveBeenCalledWith("/auth/sign-in?next=%2Fevents%3Fq%3Dbole%26page%3D2");
  });
});
