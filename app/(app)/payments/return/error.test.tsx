import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import PaymentReturnError from "@/app/(app)/payments/return/error";

describe("PaymentReturnError", () => {
  it("says the check failed without scaring the payer, and retries", () => {
    const reset = vi.fn();
    render(<PaymentReturnError error={new Error("Chapa down")} reset={reset} />);
    expect(screen.getByRole("heading", { name: "We couldn't check your payment" })).toBeInTheDocument();
    expect(screen.getByText(/your spots are safe/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(reset).toHaveBeenCalled();
  });
});
