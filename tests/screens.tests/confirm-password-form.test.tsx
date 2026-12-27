import { screen } from "@testing-library/react";
import { findToast, queryToast, renderWithToaster } from "@/tests/support/test-toasts";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

const confirmPasswordAction = vi.hoisted(() => vi.fn());
vi.mock("@/app/(app)/admin/confirm-password-action", () => ({ confirmPasswordAction }));

import { ConfirmPasswordForm } from "@/app/(app)/admin/_components/confirm-password-form";

beforeEach(() => vi.clearAllMocks());

async function submit(password: string) {
  await userEvent.type(screen.getByLabelText("Your password"), password);
  await userEvent.click(screen.getByRole("button", { name: "Confirm password" }));
}

describe("ConfirmPasswordForm (MED-45)", () => {
  it("shows nothing while a recent password still counts", () => {
    renderWithToaster(<ConfirmPasswordForm needed={false} asked={false} minutes={15} hasNotice={false} />);
    expect(screen.queryByLabelText("Your password")).toBeNull();
    expect(screen.queryByRole("list")).toBeNull();
  });

  it("says nothing happened when an action was refused, then why the password was wrong", async () => {
    confirmPasswordAction.mockResolvedValue({ error: "That's not your current password." });
    renderWithToaster(<ConfirmPasswordForm needed asked minutes={15} hasNotice={false} />);
    expect(screen.getByText(/^Nothing was done yet\./)).toBeInTheDocument();
    await submit("wrong");
    expect(await findToast("That's not your current password.")).toBeInTheDocument();
    expect(screen.queryByText(/^Nothing was done yet\./)).toBeNull();
  });

  it("says when it worked", async () => {
    confirmPasswordAction.mockResolvedValue({ confirmed: true });
    const { rerender } = renderWithToaster(<ConfirmPasswordForm needed asked={false} minutes={15} hasNotice={false} />);
    await submit("secret");
    rerender(<ConfirmPasswordForm needed={false} asked={false} minutes={15} hasNotice={false} />);
    expect(await findToast("Password confirmed. You can go ahead.")).toBeInTheDocument();
  });

  it("stays quiet about it when the screen already says how an action went", async () => {
    confirmPasswordAction.mockResolvedValue({ confirmed: true });
    renderWithToaster(<ConfirmPasswordForm needed asked={false} minutes={15} hasNotice />);
    await submit("secret");
    expect(confirmPasswordAction).toHaveBeenCalled();
    expect(queryToast("Password confirmed.")).toBeNull();
  });
});
