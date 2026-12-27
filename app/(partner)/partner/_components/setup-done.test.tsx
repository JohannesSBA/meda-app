import { describe, expect, it, vi } from "vitest";
import { SetupDone } from "@/app/(partner)/partner/_components/setup-done";
import { UrlToast } from "@/components/ui/toaster";

vi.mock("@/lib/i18n/server", () => ({ getLocale: async () => "en" }));

describe("SetupDone (MED-80)", () => {
  it("is a toast that takes its flag out of the address, so it shows once", async () => {
    expect(await SetupDone()).toMatchObject({ type: UrlToast, props: { kind: "success", param: "setup", text: expect.stringMatching(/^Your calendar is ready/) } });
  });
});
