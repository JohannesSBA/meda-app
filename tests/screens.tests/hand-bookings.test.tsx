import { act, fireEvent, screen, within } from "@testing-library/react";
import { renderWithToaster, findToast } from "@/tests/support/test-toasts";
import { expect, it, vi } from "vitest";
import { AttendeeList } from "@/app/(app)/events/[eventId]/manage/_components/attendee-list";
import { AddBookingForm } from "@/app/(partner)/partner/events/[eventId]/_components/add-booking-form";
import { ChangeBooking } from "@/app/(partner)/partner/events/[eventId]/_components/change-booking";
import type { Attendee } from "@/lib/events/manage";

vi.mock("@/app/(partner)/partner/events/[eventId]/actions", () => ({}));

const NOW = new Date("2026-12-22T12:00:00Z");
const submit = (button: HTMLElement) => act(async () => void fireEvent.click(button));

it("shows what's wrong beside each field and keeps what was typed", async () => {
  const typed = { name: "Kebede", phone: "12", spots: "2", email: "", notes: "Far pitch" };
  const action = vi.fn().mockResolvedValueOnce({ error: "Check the marked fields.", errors: { phone: true }, values: typed }).mockResolvedValueOnce({ notice: "Kebede is booked for 2 spots." });
  renderWithToaster(<AddBookingForm action={action} />);
  expect(screen.getByLabelText("Spots")).toHaveValue(1);
  await submit(screen.getByRole("button", { name: "Add booking" }));
  expect(await findToast("Check the marked fields")).toBeInTheDocument();
  expect(screen.getByLabelText("Phone (optional)")).toHaveAccessibleDescription(/same guest next time.*0911 234 567/);
  expect(screen.getByLabelText("Phone (optional)")).toBeInvalid();
  expect(screen.getByLabelText("Guest's name")).toHaveValue("Kebede");
  expect(screen.getByLabelText("Notes (optional)")).toHaveValue("Far pitch");
  await submit(screen.getByRole("button", { name: "Add booking" }));
  expect(await findToast("Kebede is booked for 2 spots.")).toBeInTheDocument();
  expect(screen.getByLabelText("Guest's name")).toHaveValue("");
});

it("names guests added by hand, with a number to call, and gives each row its controls", () => {
  const row: Attendee = { bookingId: "b1", userId: null, name: "Kebede", contact: { id: "c1", phone: "+251911234567", email: "k@example.com", notes: "Far pitch" }, spots: 2, status: "confirmed", holdExpiresAt: null, paid: false, direct: [], checkedInAt: null };
  const attendees: Attendee[] = [row, { ...row, bookingId: "b2", name: "Almaz", status: "cancelled" }, { ...row, bookingId: "b3", name: "Zeritu", userId: "guest", contact: null }];
  renderWithToaster(
    <AttendeeList
      attendees={attendees}
      now={NOW}
      renderControls={({ bookingId, name, spots, contact }) => contact && <ChangeBooking bookingId={bookingId} name={name ?? ""} spots={spots} canCancel changeAction={vi.fn()} cancelAction={vi.fn()} />}
    />,
  );
  const [byHand, cancelled, online] = screen.getAllByRole("listitem");
  expect(within(byHand).getByRole("link", { name: "0911 234 567" })).toHaveAttribute("href", "tel:+251911234567");
  expect(byHand).toHaveTextContent(/^Kebede2 spots · Added by handConfirmed.*Far pitch/);
  expect(within(byHand).getByLabelText("Change Kebede's booking")).toBeInTheDocument();
  expect(cancelled).toHaveTextContent("Cancelled");
  expect(online).not.toHaveTextContent("Added by hand");
  expect(within(online).queryByText("Change")).not.toBeInTheDocument();
  expect(within(online).queryByRole("group")).not.toBeInTheDocument();
});

it("says on each row what is left to pay, or how the booking stands", () => {
  const row: Attendee = { bookingId: "b1", userId: "u1", name: "Kebede", contact: null, spots: 1, status: "confirmed", holdExpiresAt: null, paid: false, direct: [], checkedInAt: null };
  const attendees: Attendee[] = [row, { ...row, bookingId: "b2", paid: true }, { ...row, bookingId: "b3", checkedInAt: NOW }, { ...row, bookingId: "b4", checkedInAt: NOW }];
  renderWithToaster(<AttendeeList attendees={attendees} now={NOW} leftSantim={({ bookingId }) => (bookingId === "b1" || bookingId === "b4" ? 15_000 : 0)} />);
  expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual(["Kebede1 spot150 ETB to pay", "Kebede1 spotPaid", "Kebede1 spotChecked in", "Kebede1 spot · Checked in150 ETB to pay"]);
});

it("says why a change was refused, and can't cancel a guest who has arrived", async () => {
  const props = { bookingId: "b1", name: "Kebede", spots: 2, cancelAction: vi.fn(async () => ({ error: "This booking is already cancelled." })), changeAction: vi.fn(async () => ({ error: "This event is full." })) };
  const { rerender } = renderWithToaster(<ChangeBooking {...props} canCancel />);
  await submit(screen.getByRole("button", { name: "Save spots", hidden: true }));
  expect(await findToast("This event is full.")).toBeInTheDocument();
  await submit(screen.getByRole("button", { name: "Cancel Kebede's booking", hidden: true }));
  expect(await findToast("This booking is already cancelled.")).toBeInTheDocument();
  rerender(<ChangeBooking {...props} canCancel={false} />);
  expect(screen.queryByRole("button", { name: "Cancel Kebede's booking", hidden: true })).not.toBeInTheDocument();
});
