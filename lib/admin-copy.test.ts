import { describe, expect, it } from "vitest";
import { ADMIN_COPY } from "@/lib/admin-copy";
import { LOCALES } from "@/lib/i18n/locales";

describe("the protected-admin note", () => {
  it.each(LOCALES)("says where to read how admin rights are changed (%s)", (locale) => {
    const { adminNote } = ADMIN_COPY[locale].accounts;
    expect(adminNote).toContain("docs/feature-flags.md");
  });
});
