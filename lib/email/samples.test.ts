// @vitest-environment node
import { globSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { emailSamples } from "@/lib/email/samples";

/** The functions that build an email are named `...Email` and return an `EmailMessage`. */
function emailBuilders(): string[] {
  return globSync("lib/**/*.ts")
    .filter((file) => !file.endsWith(".test.ts"))
    .flatMap((file) => Array.from(readFileSync(file, "utf8").matchAll(/^export function (?!renderEmail)(\w+Email)\([^]*?\): EmailMessage \{$/gm), ([, name]) => name));
}

describe("emailSamples", () => {
  it("shows every email the app builds", () => {
    expect(emailBuilders()).toContain("buildCodeEmail");
    expect(Object.keys(emailSamples()).sort()).toEqual(emailBuilders().sort());
  });

  it("sends no two alike", () => {
    const messages = Object.values(emailSamples()).flatMap((versions) => Object.values(versions));
    expect(new Set(messages.map(({ subject, text }) => subject + text)).size).toBe(messages.length);
  });
});
