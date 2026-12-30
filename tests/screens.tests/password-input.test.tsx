import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PasswordInput } from "@/components/ui/password-input";

describe("PasswordInput", () => {
  it("hides what is typed until asked to show it", () => {
    render(<PasswordInput aria-label="Secret" name="password" />);
    const field = screen.getByLabelText("Secret");
    const button = screen.getByRole("button", { name: "Show password" });
    expect(field).toHaveAttribute("type", "password");
    expect(button).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(button);
    expect(field).toHaveAttribute("type", "text");
    expect(button).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(button);
    expect(field).toHaveAttribute("type", "password");
  });
});
