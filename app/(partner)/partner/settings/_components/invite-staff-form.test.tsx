import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { InviteStaffForm } from "@/app/(partner)/partner/settings/_components/invite-staff-form";
import type { TeamFormState } from "@/app/(partner)/partner/settings/actions";
import { findToast, queryToast, renderWithToaster } from "@/lib/test-toasts";

type Action = (previous: TeamFormState, formData: FormData) => Promise<TeamFormState>;

describe("InviteStaffForm", () => {
  it("keeps a problem with the typed address beside the field, not in a toast", async () => {
    const action = vi.fn<Action>(async () => ({ error: "Enter their email address.", email: "", field: "email" }));
    renderWithToaster(<InviteStaffForm action={action} />);
    await userEvent.click(screen.getByRole("button", { name: "Send invite" }));

    const email = await screen.findByRole("textbox", { name: "Staff member's email" });
    await vi.waitFor(() => expect(email).toHaveAccessibleDescription(expect.stringContaining("Enter their email address.")));
    expect(email).toHaveAttribute("aria-invalid", "true");
    expect(queryToast("Enter their email address.")).toBeNull();
  });

  it("shows any other refusal, and a sent invite, as a toast", async () => {
    const action = vi
      .fn<Action>()
      .mockResolvedValueOnce({ error: "Only the owner can do that.", email: "a@b.et" })
      .mockResolvedValueOnce({ notice: "Invite sent to a@b.et." });
    renderWithToaster(<InviteStaffForm action={action} />);
    await userEvent.click(screen.getByRole("button", { name: "Send invite" }));
    expect(await findToast("Only the owner can do that.")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Staff member's email" })).not.toHaveAttribute("aria-invalid");

    await userEvent.click(screen.getByRole("button", { name: "Send invite" }));
    expect(await findToast("Invite sent to a@b.et.")).toBeInTheDocument();
  });

  it("shows an invite whose email didn't go out as an error, keeping the address to send again", async () => {
    const action = vi.fn<Action>(async () => ({ error: "The invite for a@b.et is saved, but the email didn't go out. Send it again to retry.", email: "a@b.et" }));
    renderWithToaster(<InviteStaffForm action={action} />);
    await userEvent.type(screen.getByRole("textbox", { name: "Staff member's email" }), "a@b.et");
    await userEvent.click(screen.getByRole("button", { name: "Send invite" }));
    expect(await findToast("didn't go out")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("didn't go out");
    expect(screen.getByRole("textbox", { name: "Staff member's email" })).toHaveValue("a@b.et");
  });
});
