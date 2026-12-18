import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { SettingsFormState } from "@/app/(signed-in)/settings/actions";
import { DeleteAccountForm } from "@/app/(signed-in)/settings/_components/delete-account-form";
import { NameForm } from "@/app/(signed-in)/settings/_components/name-form";
import { PasswordForm } from "@/app/(signed-in)/settings/_components/password-form";

type Action = (previous: SettingsFormState, formData: FormData) => Promise<SettingsFormState>;

describe("NameForm", () => {
  it("starts with the current name and shows the saved notice", async () => {
    const action = vi.fn<Action>(async () => ({ notice: "Name saved." }));
    render(<NameForm name="Abebe" action={action} />);

    const field = screen.getByRole("textbox", { name: "Your name" });
    expect(field).toHaveValue("Abebe");
    await userEvent.clear(field);
    await userEvent.type(field, "Abebe Bikila");
    await userEvent.click(screen.getByRole("button", { name: "Save name" }));

    expect(Object.fromEntries(action.mock.calls[0][1])).toEqual({ name: "Abebe Bikila" });
    expect(await screen.findByText("Name saved.")).toBeInTheDocument();
  });

  it("shows the error and keeps what was typed", async () => {
    render(<NameForm name="Abebe" action={async () => ({ error: "Enter your name.", values: { name: " " } })} />);
    await userEvent.click(screen.getByRole("button", { name: "Save name" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Enter your name.");
    expect(screen.getByRole("textbox", { name: "Your name" })).toHaveValue(" ");
  });
});

describe("PasswordForm", () => {
  it("sends both passwords and shows the result", async () => {
    const action = vi.fn<Action>(async () => ({ error: "That's not your current password." }));
    render(<PasswordForm action={action} />);

    await userEvent.type(screen.getByLabelText("Current password"), "old-secret");
    await userEvent.type(screen.getByLabelText("New password"), "new-secret");
    await userEvent.click(screen.getByRole("button", { name: "Change password" }));

    expect(Object.fromEntries(action.mock.calls[0][1])).toEqual({ currentPassword: "old-secret", newPassword: "new-secret" });
    expect(await screen.findByRole("alert")).toHaveTextContent("That's not your current password.");
  });
});

describe("DeleteAccountForm", () => {
  it("sends the password and the ticked box", async () => {
    const action = vi.fn<Action>(async () => null);
    render(<DeleteAccountForm action={action} />);

    await userEvent.type(screen.getByLabelText("Your password"), "secret");
    await userEvent.click(screen.getByRole("checkbox", { name: /deleted for good/ }));
    await userEvent.click(screen.getByRole("button", { name: "Delete my account" }));

    expect(Object.fromEntries(action.mock.calls[0][1])).toEqual({ password: "secret", confirm: "yes" });
  });
});
