import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { PayoutFormState } from "@/app/(app)/settings/actions";
import { PayoutAccountForm } from "@/app/(app)/settings/_components/payout-account-form";
import { findToast, queryToast, renderWithToaster } from "@/tests/support/test-toasts";

const banks = [{ code: "946", name: "Commercial Bank of Ethiopia" }];
type Action = (previous: PayoutFormState, formData: FormData) => Promise<PayoutFormState>;

describe("PayoutAccountForm", () => {
  it("shows each wrong field beside it, not in a toast (issue #102)", async () => {
    const action = vi.fn<Action>(async () => ({
      error: "Choose your bank from the list. Enter the account number: 6 to 20 digits.",
      fieldErrors: { bankCode: "Choose your bank from the list.", accountNumber: "Enter the account number: 6 to 20 digits." },
    }));
    renderWithToaster(<PayoutAccountForm banks={banks} action={action} />);
    await userEvent.click(screen.getByRole("button", { name: "Save bank account" }));

    await vi.waitFor(() => expect(screen.getByLabelText("Bank")).toHaveAccessibleDescription("Choose your bank from the list."));
    expect(screen.getByLabelText("Account number")).toHaveAccessibleDescription(expect.stringContaining("Enter the account number: 6 to 20 digits."));
    expect(screen.getByLabelText("Account number")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Name on the account")).not.toHaveAttribute("aria-invalid");
    expect(queryToast("Choose your bank")).toBeNull();
  });

  it("ties a missing password to the password field, and toasts what Chapa says", async () => {
    const action = vi
      .fn<Action>()
      .mockResolvedValueOnce({ error: "Enter your password.", field: "password" })
      .mockResolvedValueOnce({ error: "Chapa refused that account." });
    renderWithToaster(<PayoutAccountForm banks={banks} action={action} />);
    await userEvent.click(screen.getByRole("button", { name: "Save bank account" }));
    await vi.waitFor(() => expect(screen.getByLabelText("Your Meda password")).toHaveAccessibleDescription(expect.stringContaining("Enter your password.")));

    await userEvent.click(screen.getByRole("button", { name: "Save bank account" }));
    expect(await findToast("Chapa refused that account.")).toBeInTheDocument();
    expect(screen.getByLabelText("Your Meda password")).not.toHaveAttribute("aria-invalid");
  });
});
