import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const settlePayment = vi.fn();
vi.mock("@/lib/payments/service", () => ({ settlePayment }));

const { PaymentResult } = await import("@/app/(app)/payments/return/_components/payment-result");

const txRef = "meda-0123456789abcdef0123456789abcdef";
const eventId = "3f2b8c1e-9d4a-4b6e-8f00-1234567890ab";

async function show(params: Record<string, string>) {
  render(await PaymentResult({ searchParams: Promise.resolve(params) }));
}

beforeEach(() => {
  vi.clearAllMocks();
  document.body.innerHTML = "";
});

describe("PaymentResult", () => {
  it("confirms a verified payment and links to the event", async () => {
    settlePayment.mockResolvedValue({ outcome: "paid", eventId });
    await show({ tx_ref: txRef });
    expect(screen.getByRole("heading", { name: "Payment received" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open the event" })).toHaveAttribute("href", `/events/${eventId}`);
    expect(settlePayment).toHaveBeenCalledWith({ txRef, now: expect.any(Date) });
  });

  it("offers to check again while Chapa is still processing", async () => {
    settlePayment.mockResolvedValue({ outcome: "pending", eventId });
    await show({ tx_ref: txRef });
    expect(screen.getByRole("link", { name: "Check again" })).toHaveAttribute("href", `/payments/return?tx_ref=${txRef}`);
  });

  it("says a failed payment didn't go through", async () => {
    settlePayment.mockResolvedValue({ outcome: "failed", eventId });
    await show({ tx_ref: txRef });
    expect(screen.getByRole("heading", { name: "Your payment didn't go through" })).toBeInTheDocument();
  });

  it("doesn't ask Chapa about a reference Meda didn't make", async () => {
    await show({ tx_ref: "<script>" });
    expect(screen.getByRole("heading", { name: "We couldn't find that payment" })).toBeInTheDocument();
    expect(settlePayment).not.toHaveBeenCalled();
  });
});
