import { describe, expect, it } from "vitest";
import { isUniqueViolation } from "@/lib/db/errors";

describe("isUniqueViolation", () => {
  const driverError = { code: "23505", constraint: "groups_name_unique_idx", message: "duplicate key" };

  it("spots the named index, on the error or wrapped in its cause", () => {
    expect(isUniqueViolation(driverError, "groups_name_unique_idx")).toBe(true);
    expect(isUniqueViolation(new Error("Failed query", { cause: driverError }), "groups_name_unique_idx")).toBe(true);
  });

  it("falls back to the index name in the message when the driver gives no constraint", () => {
    const error = { code: "23505", message: 'duplicate key value violates unique constraint "groups_name_unique_idx"' };
    expect(isUniqueViolation(error, "groups_name_unique_idx")).toBe(true);
  });

  it("ignores other indexes, other errors and things that aren't errors", () => {
    expect(isUniqueViolation({ ...driverError, constraint: "groups_invite_code_idx" }, "groups_name_unique_idx")).toBe(false);
    expect(isUniqueViolation({ code: "23503", constraint: "groups_name_unique_idx" }, "groups_name_unique_idx")).toBe(false);
    expect(isUniqueViolation(new Error("boom"), "groups_name_unique_idx")).toBe(false);
    expect(isUniqueViolation(null, "groups_name_unique_idx")).toBe(false);
  });
});
