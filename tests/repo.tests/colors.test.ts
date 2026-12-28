import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync("app/globals.css", "utf8");

/** The hex colors of one `:root` block, by token name. */
function tokens(block: string): Record<string, string> {
  return Object.fromEntries([...block.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6});/g)].map(([, name, hex]) => [name, hex]));
}

const [light, dark] = [...css.matchAll(/:root\s*\{([^}]*)\}/g)].map(([, block]) => tokens(block));

/** WCAG relative luminance, from 0 (black) to 1 (white). */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((at) => {
    const channel = parseInt(hex.slice(at, at + 2), 16) / 255;
    return channel <= 0.03928 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(one: string, other: string): number {
  const [lighter, darker] = [luminance(one), luminance(other)].sort((a, b) => b - a);
  return (lighter + 0.05) / (darker + 0.05);
}

/** Text tokens and what they are written on. */
const PAIRS = [
  ["ink", "paper"],
  ["muted", "paper"],
  ["clay", "paper"],
  ["good", "paper"],
  ["on-clay", "clay"],
  ["chalk", "pitch"],
] as const;

describe.each([
  ["light", light],
  ["dark", { ...light, ...dark }],
] as const)("colors in %s mode", (_mode, colors) => {
  it.each(PAIRS)("%s reads on %s (WCAG AA)", (text, background) => {
    expect(contrast(colors[text], colors[background])).toBeGreaterThanOrEqual(4.5);
  });
});

describe("the pitch green", () => {
  it("is never the color of words, which would be too dark in dark mode; `good` is for those", () => {
    const files = ["app", "components"].flatMap((folder) =>
      readdirSync(folder, { recursive: true, encoding: "utf8" })
        .filter((name) => name.endsWith(".tsx") || name.endsWith(".ts"))
        .map((name) => join(folder, name)),
    );
    expect(files.filter((file) => /\btext-pitch\b/.test(readFileSync(file, "utf8")))).toEqual([]);
  });
});
