import { screen } from "@testing-library/react";
import { renderWithToaster, findToast } from "@/tests/support/test-toasts";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { CodeForm } from "@/app/auth/_components/code-form";
import { EmailForm } from "@/app/auth/_components/email-form";
import { AUTH_COPY } from "@/lib/auth/copy";
import { tooManyTriesMessage } from "@/lib/limits/answer";
import type { AuthFormState } from "@/lib/auth/forms";

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));

type Action = (previous: AuthFormState, formData: FormData) => Promise<AuthFormState>;

describe("CodeForm", () => {
  it("asks for the code so phones can fill it from the email", () => {
    renderWithToaster(<CodeForm action={vi.fn()} submitLabel="Confirm email" pendingLabel="Checking…" />);

    const code = screen.getByLabelText(AUTH_COPY.en.fields.code);
    expect(code).toHaveAttribute("autocomplete", "one-time-code");
    expect(code).toHaveAttribute("inputmode", "numeric");
    expect(screen.queryByLabelText(AUTH_COPY.en.fields.newPassword)).not.toBeInTheDocument();
  });

  it("also asks for a new password when resetting", () => {
    renderWithToaster(<CodeForm action={vi.fn()} submitLabel="Change password" pendingLabel="Changing…" withNewPassword />);

    const password = screen.getByLabelText(AUTH_COPY.en.fields.newPassword);
    expect(password).toHaveAttribute("autocomplete", "new-password");
    expect(password).toHaveAccessibleDescription(AUTH_COPY.en.fields.passwordHint);
  });

  it("sends the typed code and shows the action's error", async () => {
    const action = vi.fn<Action>(async () => ({ error: AUTH_COPY.en.errors.codeWrong, values: {} }));
    renderWithToaster(<CodeForm action={action} submitLabel="Confirm email" pendingLabel="Checking…" />);

    await userEvent.type(screen.getByLabelText(AUTH_COPY.en.fields.code), "123456");
    await userEvent.click(screen.getByRole("button", { name: "Confirm email" }));

    expect(await findToast(AUTH_COPY.en.errors.codeWrong)).toBeInTheDocument();
    expect(action.mock.calls[0]?.[1].get("code")).toBe("123456");
  });
});

describe("EmailForm", () => {
  it("shows the action's error and keeps the typed email", async () => {
    const action = vi.fn<Action>(async () => ({
      error: tooManyTriesMessage(15),
      values: { email: "abebe@example.com" },
    }));
    renderWithToaster(<EmailForm action={action} submitLabel="Send code" pendingLabel="Sending…" />);

    await userEvent.type(screen.getByLabelText(AUTH_COPY.en.fields.email), "abebe@example.com");
    await userEvent.click(screen.getByRole("button", { name: "Send code" }));

    expect(await findToast(tooManyTriesMessage(15))).toBeInTheDocument();
    expect(screen.getByLabelText(AUTH_COPY.en.fields.email)).toHaveValue("abebe@example.com");
  });
});
