import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { AdminFieldState } from "@/app/(app)/admin/actions";
import { AdminReasonForm } from "@/app/(app)/admin/_components/admin-reason-form";

type Action = (previous: AdminFieldState, formData: FormData) => Promise<AdminFieldState>;

describe("AdminReasonForm", () => {
  it("shows a mistyped name beside the name field and sends the hidden inputs (issue #102)", async () => {
    const action = vi.fn<Action>(async () => ({ error: "The name you typed doesn't match, so nothing was deleted.", field: "confirm" }));
    render(<AdminReasonForm action={action} hidden={{ userId: "u1", q: "dawit" }} confirmName="Dawit Host" submit="Delete account for good" />);
    await userEvent.type(screen.getByRole("textbox", { name: "Reason" }), "Fraud");
    await userEvent.type(screen.getByRole("textbox", { name: "Type “Dawit Host” to confirm" }), "Dawit");
    await userEvent.click(screen.getByRole("button", { name: "Delete account for good" }));

    const confirm = screen.getByRole("textbox", { name: "Type “Dawit Host” to confirm" });
    await vi.waitFor(() => expect(confirm).toHaveAccessibleDescription("The name you typed doesn't match, so nothing was deleted."));
    expect(screen.getByRole("textbox", { name: "Reason" })).not.toHaveAttribute("aria-invalid");
    expect(screen.getByRole("textbox", { name: "Reason" })).toHaveValue("Fraud");
    expect(confirm).toHaveValue("Dawit");
    const sent = action.mock.calls[0][1];
    expect(Object.fromEntries(sent)).toEqual({ userId: "u1", q: "dawit", reason: "Fraud", confirm: "Dawit" });
  });

  it("asks only for a reason when banning", () => {
    render(<AdminReasonForm action={vi.fn<Action>()} hidden={{ userId: "u1" }} submit="Ban account" />);
    expect(screen.getByRole("textbox", { name: "Reason" })).toHaveAccessibleDescription(expect.stringContaining("Kept in the admin log."));
    expect(screen.queryByRole("textbox", { name: /to confirm/ })).toBeNull();
  });
});
