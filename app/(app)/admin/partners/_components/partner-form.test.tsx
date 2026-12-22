import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PartnerForm } from "@/app/(app)/admin/partners/_components/partner-form";
import { InviteOwnerForm } from "@/app/(app)/admin/partners/[organizationId]/_components/invite-owner-form";
import { partnerValues, type PartnerFormState } from "@/lib/organizations/partner-form";

describe("PartnerForm", () => {
  it("keeps what was typed and ties each error to its field", async () => {
    const user = userEvent.setup();
    const action = vi.fn(async (_previous: PartnerFormState, data: FormData): Promise<PartnerFormState> => ({ formError: "fields", errors: { email: "email-used" }, values: partnerValues(data) }));
    render(<PartnerForm action={action} />);
    await user.type(screen.getByLabelText("Pitch or organization"), "Bole pitch");
    await user.type(screen.getByLabelText("Owner's email"), "owner@pitch.et");
    await user.selectOptions(screen.getByLabelText("Paid every"), "year");
    await user.click(screen.getByRole("button", { name: "Add and send invite" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Check the marked fields.");
    expect(screen.getByLabelText("Owner's email")).toHaveAccessibleDescription(/already has a Meda account\. Ask for another one/);
    expect(screen.getByLabelText("Pitch or organization")).toHaveValue("Bole pitch");
    expect(screen.getByLabelText("Paid every")).toHaveValue("year");
  });

  it("starts from the saved deal and doesn't ask for an email when changing one", () => {
    render(<PartnerForm action={vi.fn()} initial={{ name: "Bole pitch", amountEtb: "5000", period: "year", paidUntil: "2027-01-22", notes: "" }} />);
    expect(screen.getByLabelText("Fee in ETB")).toHaveValue("5000");
    expect(screen.getByLabelText("Paid until")).toHaveValue("2027-01-22");
    expect(screen.queryByLabelText("Owner's email")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
  });
});

describe("InviteOwnerForm", () => {
  it("starts from the invited address and says why a new one was refused", async () => {
    const user = userEvent.setup();
    render(<InviteOwnerForm invitedEmail="owner@pitch.et" action={async (_previous, data) => ({ formError: "fields", errors: { email: "email-invited" }, values: partnerValues(data) })} />);
    expect(screen.getByLabelText("Owner's email")).toHaveValue("owner@pitch.et");
    await user.click(screen.getByRole("button", { name: "Send again" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("already has an invite waiting");
  });
});
