import { screen } from "@testing-library/react";
import { renderWithToaster, findToast } from "@/tests/support/test-toasts";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AUTH_COPY } from "@/lib/auth/copy";
import { tooManyTriesMessage } from "@/lib/limits/answer";

const resend = vi.hoisted(() => vi.fn());
vi.mock("@/app/auth/actions", () => ({ resendVerificationCodeAction: resend }));

const { ResendCodeForm } = await import("@/app/auth/_components/resend-code-form");

describe("ResendCodeForm", () => {
  it("says when a new code is on its way", async () => {
    resend.mockResolvedValue({ notice: AUTH_COPY.en.verifyEmail.resent });
    renderWithToaster(<ResendCodeForm />);

    await userEvent.click(screen.getByRole("button", { name: AUTH_COPY.en.verifyEmail.resend }));

    expect(await findToast(AUTH_COPY.en.verifyEmail.resent)).toBeInTheDocument();
  });

  it("says when sending failed", async () => {
    resend.mockResolvedValue({ error: tooManyTriesMessage(15) });
    renderWithToaster(<ResendCodeForm />);

    await userEvent.click(screen.getByRole("button", { name: AUTH_COPY.en.verifyEmail.resend }));

    expect(await findToast(tooManyTriesMessage(15))).toBeInTheDocument();
  });
});
