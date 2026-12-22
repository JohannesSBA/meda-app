import { describe, expect, it } from "vitest";
import { ADMIN_COPY } from "@/lib/admin-copy";
import { LOCALES } from "@/lib/i18n/locales";

describe("the protected-admin note", () => {
  it.each(LOCALES)("sends operators to the database procedure, not the old environment list (%s)", (locale) => {
    const { adminNote } = ADMIN_COPY[locale].accounts;
    expect(adminNote).not.toContain("ADMIN_USER_IDS");
    expect(adminNote).toContain("docs/feature-flags.md");
  });
});
