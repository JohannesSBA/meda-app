import { screen } from "@testing-library/react";
import { renderWithToaster, findToast } from "@/lib/test-toasts";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { AuthForm } from "@/app/auth/_components/auth-form";
import type { AuthFormState } from "@/lib/auth/forms";

vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams() }));

describe("AuthForm", () => {
  it("asks only for email and password when signing in", () => {
    renderWithToaster(<AuthForm mode="sign-in" action={vi.fn()} />);

    expect(screen.queryByLabelText("Your name")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAttribute("autocomplete", "email");
    expect(screen.getByLabelText("Password")).toHaveAttribute("autocomplete", "current-password");
    expect(screen.getByRole("button", { name: "Sign in" })).toHaveAttribute("type", "submit");
  });

  it("asks for a name and explains the password rule when creating an account", () => {
    renderWithToaster(<AuthForm mode="sign-up" action={vi.fn()} />);

    expect(screen.getByLabelText("Your name")).toBeRequired();
    const password = screen.getByLabelText("Password");
    expect(password).toHaveAttribute("autocomplete", "new-password");
    expect(password).toHaveAccessibleDescription("At least 8 characters.");
  });

  it("shows the action's error and keeps the typed email", async () => {
    const action = vi.fn<(previous: AuthFormState, formData: FormData) => Promise<AuthFormState>>(
      async () => ({
        error: "That email and password don't match. Try again.",
        values: { email: "abebe@example.com" },
      }),
    );
    renderWithToaster(<AuthForm mode="sign-in" action={action} />);

    await userEvent.type(screen.getByLabelText("Email"), "abebe@example.com");
    await userEvent.type(screen.getByLabelText("Password"), "wrong-password");
    await userEvent.click(screen.getByRole("button", { name: "Sign in" }));

    expect(await findToast("don't match")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveValue("abebe@example.com");
    const formData = action.mock.calls[0]?.[1];
    expect(formData?.get("password")).toBe("wrong-password");
  });
});
