import { describe, expect, it } from "vitest";
import { buildNotice, createOutputTail } from "@/lib/build-report";

const finishedAt = new Date("2026-12-18T00:00:00Z");

describe("buildNotice", () => {
  it("reports a success without the build output", () => {
    expect(buildNotice({ exitCode: 0, durationMs: 41_600, outputTail: ["noise"], commit: "abc1234", finishedAt })).toEqual({
      status: "info",
      subject: "Build succeeded (abc1234)",
      text: "The build succeeded after 42s.",
      facts: [
        { label: "Finished", value: "2026-12-18T00:00:00.000Z" },
        { label: "Commit", value: "abc1234" },
      ],
    });
  });

  it("reports a failure with the end of the output", () => {
    const outputTail = ["Type error", "Failed to type check."];
    expect(buildNotice({ exitCode: 1, durationMs: 9_000, outputTail, finishedAt })).toMatchObject({
      status: "failed",
      subject: "Build FAILED",
      text: "The build failed with exit code 1 after 9s.",
      logs: [{ label: "Last lines of the build output", text: "Type error\nFailed to type check." }],
    });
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
