import { describe, expect, it } from "vitest";
import { GROUP_NOTICE_KINDS, PARTNER_NOTICE_KINDS, PAYOUT_NOTICE_KINDS, REFUND_NOTICE_KINDS, REPORT_NOTICE_KINDS, REVIEW_NOTICE_KINDS } from "@/lib/toasts/notice-kinds";

describe("admin notice kinds (issue #102)", () => {
  it("shows failures as errors, never as a success", () => {
    expect(REFUND_NOTICE_KINDS["chapa-refused"]).toBe("error");
    expect(REFUND_NOTICE_KINDS["retry-refused"]).toBe("error");
    expect(REFUND_NOTICE_KINDS.unconfirmed).toBe("error");
    expect(PARTNER_NOTICE_KINDS["invited-no-email"]).toBe("error");
    expect(PARTNER_NOTICE_KINDS.changed).toBe("error");
    expect(GROUP_NOTICE_KINDS.renamed).toBe("error");
  });

  it("shows done things as a success, and nothing-to-do as information", () => {
    expect(REFUND_NOTICE_KINDS.sent).toBe("success");
    expect(PAYOUT_NOTICE_KINDS.released).toBe("success");
    expect(PAYOUT_NOTICE_KINDS["not-in-review"]).toBe("info");
    expect(REPORT_NOTICE_KINDS["no-reports"]).toBe("info");
    expect(REVIEW_NOTICE_KINDS.cleared).toBe("success");
  });
});
