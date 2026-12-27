import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import manifest from "@/app/manifest";

/** A PNG keeps its width and height as two 32-bit numbers from byte 16. */
function sizeOfPng(path: string): string {
  const file = readFileSync(path);
  return `${file.readUInt32BE(16)}x${file.readUInt32BE(20)}`;
}

describe("manifest", () => {
  it("names Meda and lists icons that exist at the size they claim", () => {
    const { name, icons = [] } = manifest();
    expect(name).toBe("Meda");
    expect(icons.map((icon) => icon.purpose)).toContain("maskable");
    for (const icon of icons) expect(sizeOfPng(`public${icon.src}`)).toBe(icon.sizes);
  });
});
