// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EMAIL_COLORS } from "@/lib/email/theme";

describe("EMAIL_COLORS", () => {
  it("matches the app's own colours in light and dark mode", () => {
    const [light, dark] = Array.from(readFileSync("app/globals.css", "utf8").matchAll(/:root \{([^}]*)\}/g), ([, body]) =>
      Object.fromEntries(Array.from(body.matchAll(/--([\w-]+): (#\w+);/g), ([, name, value]) => [name, value])),
    );
    expect(light).toMatchObject(EMAIL_COLORS.light);
    expect(dark).toMatchObject(EMAIL_COLORS.dark);
  });
});
