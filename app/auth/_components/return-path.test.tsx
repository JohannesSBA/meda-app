import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const url = vi.hoisted(() => ({ query: "" }));
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(url.query) }));

const { AuthForm } = await import("@/app/auth/_components/auth-form");
const { EmailForm } = await import("@/app/auth/_components/email-form");
const { ReturnPathLink } = await import("@/app/auth/_components/return-path");

beforeEach(() => {
  url.query = "next=%2Fmy-events%3Fpage%3D2";
});

describe("the page to return to", () => {
  it.each([
    ["sign-in", <AuthForm key="form" mode="sign-in" action={vi.fn()} />],
    ["sign-up", <AuthForm key="form" mode="sign-up" action={vi.fn()} />],
    ["forgot-password", <EmailForm key="form" action={vi.fn()} submitLabel="Send code" pendingLabel="Sending…" />],
  ])("goes along with the %s form", (_name, form) => {
    const { container } = render(form);
    expect(container.querySelector('input[name="next"]')).toHaveValue("/my-events?page=2");
  });

  it("isn't sent when nobody asked for a page", () => {
    url.query = "";
    const { container } = render(<AuthForm mode="sign-in" action={vi.fn()} />);
    expect(container.querySelector('input[name="next"]')).toBeNull();
  });

  it("stays in the links between the screens, unless it leads to another site", () => {
    const { rerender } = render(<ReturnPathLink href="/auth/sign-up">Create an account</ReturnPathLink>);
    expect(screen.getByRole("link")).toHaveAttribute("href", "/auth/sign-up?next=%2Fmy-events%3Fpage%3D2");
    url.query = "next=https%3A%2F%2Fevil.example";
    rerender(<ReturnPathLink href="/auth/sign-up">Create account</ReturnPathLink>);
    expect(screen.getByRole("link")).toHaveAttribute("href", "/auth/sign-up");
  });
});
