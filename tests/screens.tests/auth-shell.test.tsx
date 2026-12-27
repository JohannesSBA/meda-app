import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { AuthShell } from "@/app/auth/_components/auth-shell";

describe("AuthShell", () => {
  it("offers Amharic on an English screen", () => {
    render(
      <AuthShell locale="en" title="Sign in">
        <p>form</p>
      </AuthShell>,
    );
    expect(screen.getByRole("heading", { level: 1, name: "Sign in" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Switch language to አማርኛ" })).toBeInTheDocument();
  });

  it("offers English back on an Amharic screen", () => {
    render(
      <AuthShell locale="am" title="ይግቡ">
        <p>form</p>
      </AuthShell>,
    );
    expect(screen.getByRole("button", { name: "ቋንቋውን ወደ English ቀይር" })).toBeInTheDocument();
  });
});
