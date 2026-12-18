import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CodeForm } from "@/app/auth/_components/code-form";
import { EmailForm } from "@/app/auth/_components/email-form";
import { AUTH_COPY } from "@/lib/auth/copy";
import type { AuthFormState } from "@/lib/auth/forms";

type Action = (previous: AuthFormState, formData: FormData) => Promise<AuthFormState>;

describe("CodeForm", () => {
  it("asks for the code so phones can fill it from the email", () => {
    render(<CodeForm action={vi.fn()} submitLabel="Confirm email" pendingLabel="Checking…" />);

    const code = screen.getByLabelText(AUTH_COPY.fields.code);
    expect(code).toHaveAttribute("autocomplete", "one-time-code");
    expect(code).toHaveAttribute("inputmode", "numeric");
    expect(screen.queryByLabelText(AUTH_COPY.fields.newPassword)).not.toBeInTheDocument();
  });

  it("also asks for a new password when resetting", () => {
    render(<CodeForm action={vi.fn()} submitLabel="Change password" pendingLabel="Changing…" withNewPassword />);

    const password = screen.getByLabelText(AUTH_COPY.fields.newPassword);
    expect(password).toHaveAttribute("autocomplete", "new-password");
    expect(password).toHaveAccessibleDescription(AUTH_COPY.fields.passwordHint);
  });

  it("sends the typed code and shows the action's error", async () => {
    const action = vi.fn<Action>(async () => ({ error: AUTH_COPY.errors.codeWrong, values: {} }));
    render(<CodeForm action={action} submitLabel="Confirm email" pendingLabel="Checking…" />);

    await userEvent.type(screen.getByLabelText(AUTH_COPY.fields.code), "123456");
    await userEvent.click(screen.getByRole("button", { name: "Confirm email" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(AUTH_COPY.errors.codeWrong);
    expect(action.mock.calls[0]?.[1].get("code")).toBe("123456");
  });
});

describe("EmailForm", () => {
  it("shows the action's error and keeps the typed email", async () => {
    const action = vi.fn<Action>(async () => ({
      error: AUTH_COPY.errors.tooManyTries,
      values: { email: "abebe@example.com" },
    }));
    render(<EmailForm action={action} submitLabel="Send code" pendingLabel="Sending…" />);

    await userEvent.type(screen.getByLabelText(AUTH_COPY.fields.email), "abebe@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Send code" }));

    expect(await screen.findByRole("alert")).toHaveTextContent(AUTH_COPY.errors.tooManyTries);
    expect(screen.getByLabelText(AUTH_COPY.fields.email)).toHaveValue("abebe@example.com");
  });
});
