import { screen, waitFor } from "@testing-library/react";
import { renderWithToaster, findToast } from "@/tests/support/test-toasts";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PartnerForm } from "@/app/(app)/admin/partners/_components/partner-form";
import { InviteOwnerForm } from "@/app/(app)/admin/partners/[organizationId]/_components/invite-owner-form";
import { partnerValues, type PartnerFormState } from "@/lib/organizations/partner-form";

describe("PartnerForm", () => {
  it("keeps what was typed and ties each error to its field", async () => {
    const user = userEvent.setup();
    const action = vi.fn(async (_previous: PartnerFormState, data: FormData): Promise<PartnerFormState> => ({ formError: "fields", errors: { email: "email-used" }, values: partnerValues(data) }));
    renderWithToaster(<PartnerForm action={action} />);
    await user.type(screen.getByLabelText("Pitch or organization"), "Bole pitch");
    await user.type(screen.getByLabelText("Owner's email"), "owner@pitch.et");
    await user.selectOptions(screen.getByLabelText("Paid every"), "year");
    await user.click(screen.getByRole("button", { name: "Add and send invite" }));
    expect(await findToast("Check the marked fields.")).toBeInTheDocument();
    expect(screen.getByLabelText("Owner's email")).toHaveAccessibleDescription(/already has a Meda account\. Ask for another one/);
    expect(screen.getByLabelText("Pitch or organization")).toHaveValue("Bole pitch");
    expect(screen.getByLabelText("Paid every")).toHaveValue("year");
  });

  it("starts from the saved deal and doesn't ask for an email when changing one", () => {
    renderWithToaster(<PartnerForm action={vi.fn()} initial={{ name: "Bole pitch", amountEtb: "5000", period: "year", paidUntil: "2027-01-22", notes: "" }} />);
    expect(screen.getByLabelText("Fee in ETB")).toHaveValue("5000");
    expect(screen.getByLabelText("Paid until")).toHaveValue("2027-01-22");
    expect(screen.queryByLabelText("Owner's email")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
  });
});

describe("InviteOwnerForm", () => {
  it("starts from the invited address and says why a new one was refused", async () => {
    const user = userEvent.setup();
    renderWithToaster(<InviteOwnerForm invitedEmail="owner@pitch.et" action={async (_previous, data) => ({ formError: "fields", errors: { email: "email-invited" }, values: partnerValues(data) })} />);
    expect(screen.getByLabelText("Owner's email")).toHaveValue("owner@pitch.et");
    await user.click(screen.getByRole("button", { name: "Send again" }));
    // A problem with the address stays beside the field, not in a toast.
    await waitFor(() => expect(screen.getByLabelText("Owner's email")).toHaveAccessibleDescription(expect.stringContaining("already has an invite waiting")));
  });
});
