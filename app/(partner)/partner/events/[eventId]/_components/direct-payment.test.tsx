import { act, fireEvent, screen } from "@testing-library/react";
import { findToast, renderWithToaster } from "@/lib/test-toasts";
import { expect, it, vi } from "vitest";
import { DirectPayment } from "@/app/(partner)/partner/events/[eventId]/_components/direct-payment";

vi.mock("@/app/(partner)/partner/events/[eventId]/actions", () => ({}));

const submit = (button: HTMLElement) => act(async () => void fireEvent.click(button));
const props = { bookingId: "b1", name: "Kebede", dueSantim: 15_050, markAction: vi.fn(), undoAction: vi.fn() };

it("offers the whole price to record, and says why it was refused", async () => {
  const markAction = vi.fn(async (_previous: unknown, formData: FormData) => ({ error: `Refused ${formData.get("amountEtb")} ${formData.get("method")}` }));
  renderWithToaster(<DirectPayment {...props} paid={null} markAction={markAction} />);
  expect(screen.getByText("150.50 ETB to pay")).toBeInTheDocument();
  expect(screen.getByLabelText("Mark Kebede as paid")).toBeInTheDocument();
  expect(screen.getByLabelText("Amount (ETB)")).toHaveValue("150.50");
  fireEvent.change(screen.getByLabelText("Paid by"), { target: { value: "mobile_money" } });
  await submit(screen.getByRole("button", { name: "Save payment", hidden: true }));
  expect(await findToast("Refused 150.50 mobile_money")).toBeInTheDocument();
});

it("says what was paid and what is left, and undoes it", async () => {
  const undoAction = vi.fn(async () => ({ error: "This payment was already undone." }));
  const paid = { id: "p1", amountSantim: 10_000, method: "bank_transfer" as const };
  const { rerender } = renderWithToaster(<DirectPayment {...props} paid={paid} undoAction={undoAction} />);
  expect(screen.getByText("Paid 100 ETB by bank transfer. 50.50 ETB still to pay.")).toBeInTheDocument();
  expect(screen.queryByText("Mark as paid")).not.toBeInTheDocument();
  await submit(screen.getByRole("button", { name: "Undo Kebede's payment" }));
  expect(await findToast("This payment was already undone.")).toBeInTheDocument();
  // Cancelled: nothing is due, and the partner still has the money.
  rerender(<DirectPayment {...props} dueSantim={0} paid={paid} />);
  expect(screen.getByText("Paid 100 ETB by bank transfer. If you give it back, undo this.")).toBeInTheDocument();
});
