import { redirect } from "next/navigation";
import { describe, expect, it, vi } from "vitest";
import type { ErrorReporter } from "@/lib/errors/report-error";
import { createWithErrorReporting } from "@/lib/errors/with-error-reporting";

function setup() {
  const report = vi.fn<ErrorReporter>().mockResolvedValue({ id: "i", fingerprint: "f", email: "sent" });
  return { report, withErrorReporting: createWithErrorReporting(report) };
}

describe("withErrorReporting", () => {
  it("returns the result and reports nothing when the function succeeds", async () => {
    const { report, withErrorReporting } = setup();
    const add = withErrorReporting({ operation: "math.add" }, (a: number, b: number) => a + b);

    await expect(add(2, 3)).resolves.toBe(5);
    expect(report).not.toHaveBeenCalled();
  });

  it("reports the error with context built from the arguments, then rethrows it", async () => {
    const { report, withErrorReporting } = setup();
    const failure = new Error("session store unavailable");
    const login = withErrorReporting(
      (input: { email: string; password: string }) => ({
        operation: "auth.login",
        details: { email: input.email, password: input.password },
      }),
      async () => {
        throw failure;
      },
    );

    await expect(login({ email: "a@b.et", password: "pw" })).rejects.toBe(failure);
    expect(report).toHaveBeenCalledWith(failure, {
      operation: "auth.login",
      details: { email: "a@b.et", password: "pw" },
    });
  });

  it("lets redirect() through without reporting it", async () => {
    const { report, withErrorReporting } = setup();
    const goHome = withErrorReporting({ operation: "auth.sign_out" }, async () => redirect("/"));

    await expect(goHome()).rejects.toMatchObject({ digest: expect.stringContaining("NEXT_REDIRECT") });
    expect(report).not.toHaveBeenCalled();
  });
});
