import { render, screen } from "@testing-library/react";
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
    render(<ConfirmPasswordForm needed={false} asked={false} minutes={15} hasNotice={false} />);
    expect(screen.queryByLabelText("Your password")).toBeNull();
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("says nothing happened when an action was refused, then why the password was wrong", async () => {
    confirmPasswordAction.mockResolvedValue({ error: "That's not your current password." });
    render(<ConfirmPasswordForm needed asked minutes={15} hasNotice={false} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Nothing was done yet.");
    await submit("wrong");
    expect(await screen.findByText("That's not your current password.")).toHaveAttribute("role", "alert");
  });

  it("says when it worked, until another action has news", async () => {
    confirmPasswordAction.mockResolvedValue({ confirmed: true });
    const { rerender } = render(<ConfirmPasswordForm needed asked={false} minutes={15} hasNotice={false} />);
    await submit("secret");
    rerender(<ConfirmPasswordForm needed={false} asked={false} minutes={15} hasNotice={false} />);
    expect(await screen.findByText("Password confirmed. You can go ahead.")).toBeInTheDocument();
    rerender(<ConfirmPasswordForm needed={false} asked={false} minutes={15} hasNotice />);
    expect(screen.queryByText("Password confirmed. You can go ahead.")).toBeNull();
  });
});
