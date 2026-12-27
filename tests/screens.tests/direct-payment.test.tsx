import { act, fireEvent, screen, within } from "@testing-library/react";
import { findToast, renderWithToaster } from "@/tests/support/test-toasts";
import { expect, it, vi } from "vitest";
import { DirectPayments } from "@/app/(partner)/partner/events/[eventId]/_components/direct-payment";
import type { RecordedPayment } from "@/lib/payments/direct-rules";

vi.mock("@/app/(partner)/partner/events/[eventId]/actions", () => ({}));

const submit = (button: HTMLElement) => act(async () => void fireEvent.click(button));
const props = { bookingId: "b1", name: "Kebede", dueSantim: 15_050, payments: [], markAction: vi.fn(), undoAction: vi.fn() };
const deposit: RecordedPayment = { id: "p1", amountSantim: 10_000, method: "bank_transfer", paidAt: "2026-12-24T12:00:00+00:00" };

it("offers the whole price to record, and says why it was refused", async () => {
  const markAction = vi.fn(async (_previous: unknown, formData: FormData) => ({ error: `Refused ${formData.get("amountEtb")} ${formData.get("method")}` }));
  renderWithToaster(<DirectPayments {...props} markAction={markAction} />);
  expect(screen.getByText("150.50 ETB to pay")).toBeInTheDocument();
  expect(screen.getByLabelText("Mark Kebede as paid")).toBeInTheDocument();
  expect(screen.getByLabelText("Amount (ETB)")).toHaveValue("150.50");
  fireEvent.change(screen.getByLabelText("Paid by"), { target: { value: "mobile_money" } });
  await submit(screen.getByRole("button", { name: "Save payment", hidden: true }));
  expect(await findToast("Refused 150.50 mobile_money")).toBeInTheDocument();
});

it("says what was paid, offers to record the rest, and undoes a payment", async () => {
  const undoAction = vi.fn(async () => ({ error: "This payment was already undone." }));
  const { rerender } = renderWithToaster(<DirectPayments {...props} payments={[deposit]} undoAction={undoAction} />);
  expect(screen.getByText("Paid 100 ETB by bank transfer. 50.50 ETB still to pay.")).toBeInTheDocument();
  expect(screen.getByLabelText("Add a payment from Kebede")).toBeInTheDocument();
  expect(screen.getByLabelText("Amount (ETB)")).toHaveValue("50.50");
  await submit(screen.getByRole("button", { name: "Undo Kebede's payment of 100 ETB" }));
  expect(undoAction).toHaveBeenCalledWith("p1");
  expect(await findToast("This payment was already undone.")).toBeInTheDocument();
  // Cancelled: nothing is due, and the partner still has the money.
  rerender(<DirectPayments {...props} dueSantim={0} payments={[deposit]} />);
  expect(screen.getByText("Paid 100 ETB by bank transfer. If you give it back, undo this.")).toBeInTheDocument();
});

it("lists several payments with their total, each to undo on its own (MED-62)", async () => {
  const undoAction = vi.fn(async () => null);
  renderWithToaster(<DirectPayments {...props} payments={[deposit, { id: "p2", amountSantim: 5_050, method: "other", paidAt: "2026-12-25T12:00:00+00:00" }]} undoAction={undoAction} />);
  expect(screen.getByText("Paid 150.50 ETB in all.")).toBeInTheDocument();
  expect(screen.queryByText("Add a payment")).not.toBeInTheDocument();
  const [, second] = screen.getAllByRole("listitem");
  expect(within(second).getByText("Paid 50.50 ETB.")).toBeInTheDocument();
  await submit(within(second).getByRole("button"));
  expect(undoAction).toHaveBeenCalledWith("p2");
});
