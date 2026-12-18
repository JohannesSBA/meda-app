import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AUTH_COPY } from "@/lib/auth/copy";

const resend = vi.hoisted(() => vi.fn());
vi.mock("@/app/auth/actions", () => ({ resendVerificationCodeAction: resend }));

const { ResendCodeForm } = await import("@/app/auth/_components/resend-code-form");

describe("ResendCodeForm", () => {
  it("says when a new code is on its way", async () => {
    resend.mockResolvedValue({ notice: AUTH_COPY.en.verifyEmail.resent });
    render(<ResendCodeForm />);

    await userEvent.click(screen.getByRole("button", { name: AUTH_COPY.en.verifyEmail.resend }));

    expect(await screen.findByText(AUTH_COPY.en.verifyEmail.resent)).toHaveAttribute("role", "status");
  });

  it("says when sending failed", async () => {
    resend.mockResolvedValue({ error: AUTH_COPY.en.errors.tooManyTries });
    render(<ResendCodeForm />);

    await userEvent.click(screen.getByRole("button", { name: AUTH_COPY.en.verifyEmail.resend }));

    expect(await screen.findByText(AUTH_COPY.en.errors.tooManyTries)).toBeInTheDocument();
  });
});
