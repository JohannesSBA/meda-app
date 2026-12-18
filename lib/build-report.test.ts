import { describe, expect, it } from "vitest";
import { buildReportEmail, createOutputTail, shouldEmailBuild } from "@/lib/build-report";

const finishedAt = new Date("2026-12-18T00:00:00Z");

describe("buildReportEmail", () => {
  it("reports a local success without the build output", () => {
    expect(
      buildReportEmail({ exitCode: 0, durationMs: 41_600, outputTail: ["noise"], commit: "abc1234", finishedAt }, {}),
    ).toEqual({
      subject: "Build succeeded (local, abc1234)",
      text: ["The local build succeeded after 42s.", "", "Finished: 2026-12-18T00:00:00.000Z", "Commit: abc1234"].join(
        "\n",
      ),
    });
  });

  it("reports a Vercel failure with branch, deployment and the end of the output", () => {
    const email = buildReportEmail(
      { exitCode: 1, durationMs: 9_000, outputTail: ["Type error", "Failed to type check."], finishedAt },
      { VERCEL: "1", VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "johannes/eng-0011", VERCEL_URL: "meda-x.vercel.app" },
    );
    expect(email.subject).toBe("Build FAILED (Vercel preview)");
    expect(email.text).toContain("The Vercel preview build failed with exit code 1 after 9s.");
    expect(email.text).toContain("Branch: johannes/eng-0011");
    expect(email.text).toContain("Deployment: https://meda-x.vercel.app");
    expect(email.text).toMatch(/Last lines of the build output:\n\nType error\nFailed to type check\.$/);
  });
});

describe("shouldEmailBuild", () => {
  it("emails local and Vercel builds but not CI", () => {
    expect(shouldEmailBuild({})).toBe(true);
    expect(shouldEmailBuild({ VERCEL: "1", CI: "1" })).toBe(true);
    expect(shouldEmailBuild({ GITHUB_ACTIONS: "true" })).toBe(false);
  });
});

describe("createOutputTail", () => {
  it("keeps the last lines across chunks and strips colour codes", () => {
    const tail = createOutputTail(3);
    tail.push("one\ntwo\nth");
    tail.push("ree\n\x1b[31mfour\x1b[39m\nfi");
    expect(tail.lines()).toEqual(["three", "four", "fi"]);
  });
});
