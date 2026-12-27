import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ManageNotice } from "@/app/(app)/events/[eventId]/manage/actions";
import { MessageGuestsForm } from "@/app/(app)/events/[eventId]/manage/_components/message-guests-form";
import { findToast, queryToast, renderWithToaster } from "@/tests/support/test-toasts";

type Action = (previous: ManageNotice, formData: FormData) => Promise<ManageNotice>;

describe("MessageGuestsForm", () => {
  it("keeps an empty message beside the box and toasts what was sent (issue #102)", async () => {
    const action = vi
      .fn<Action>()
      .mockResolvedValueOnce({ tone: "error", message: "Write a message of up to 500 characters.", field: "note" })
      .mockResolvedValueOnce({ tone: "ok", message: "Sent to 3 guests." });
    renderWithToaster(<MessageGuestsForm action={action} max={500} />);
    const box = screen.getByRole("textbox", { name: "Message" });

    await userEvent.type(box, "   ");
    await userEvent.click(screen.getByRole("button", { name: "Send message" }));
    await vi.waitFor(() => expect(box).toHaveAccessibleDescription(expect.stringContaining("Write a message of up to 500 characters.")));
    expect(box).toHaveAttribute("aria-invalid", "true");
    expect(queryToast("Write a message")).toBeNull();

    await userEvent.type(box, "Bring water");
    await userEvent.click(screen.getByRole("button", { name: "Send message" }));
    expect(await findToast("Sent to 3 guests.")).toBeInTheDocument();
    expect(box).not.toHaveAttribute("aria-invalid");
  });
});
