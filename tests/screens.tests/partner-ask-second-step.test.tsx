// @vitest-environment node
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ASK_LATER_COOKIE, ASK_LATER_SECONDS } from "@/lib/auth/second-step-ask";

const jar = vi.hoisted(() => ({ has: vi.fn(), set: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => jar }));
const requireWorkspace = vi.hoisted(() => vi.fn());
vi.mock("@/lib/organizations/workspace", () => ({ requireWorkspace }));
const loadSecondStep = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/second-step", () => ({ loadSecondStep }));
const isSettingUp = vi.hoisted(() => vi.fn());
vi.mock("@/lib/organizations/setup-service", () => ({ isSettingUp }));
vi.mock("@/lib/i18n/server", () => ({ getLocale: async () => "en" }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: object, action: unknown) => action }));

const { AskSecondStep } = await import("@/app/(partner)/partner/_components/ask-second-step");
const { askSecondStepLaterAction } = await import("@/app/(partner)/partner/second-step-actions");

beforeEach(() => {
  vi.clearAllMocks();
  jar.has.mockReturnValue(false);
  requireWorkspace.mockResolvedValue({ role: "owner", user: { id: "u1" } });
  loadSecondStep.mockResolvedValue({ isOn: false, use: "offered" });
  isSettingUp.mockResolvedValue(false);
});

describe("AskSecondStep (MED-44)", () => {
  it("asks a partner's owner, who can say not now", async () => {
    const html = renderToStaticMarkup(await AskSecondStep());
    expect(html).toContain('href="/auth/second-step/set-up"');
    expect(html).toContain("Not now");
  });

  it("doesn't ask staff, someone who has it, or someone who said not now", async () => {
    loadSecondStep.mockResolvedValue({ isOn: true, use: "offered" });
    expect(await AskSecondStep()).toBeNull();
    loadSecondStep.mockResolvedValue({ isOn: false, use: "offered" });
    jar.has.mockImplementation((name: string) => name === ASK_LATER_COOKIE);
    expect(await AskSecondStep()).toBeNull();
    jar.has.mockReturnValue(false);
    requireWorkspace.mockResolvedValue({ role: "manager", user: { id: "u2" } });
    expect(await AskSecondStep()).toBeNull();
  });

  it("waits until an owner is through with setting up (MED-76)", async () => {
    isSettingUp.mockResolvedValue(true);
    expect(await AskSecondStep()).toBeNull();
  });

  it("remembers not now for a month", async () => {
    await askSecondStepLaterAction();
    expect(jar.set).toHaveBeenCalledWith(ASK_LATER_COOKIE, "1", expect.objectContaining({ maxAge: ASK_LATER_SECONDS, httpOnly: true }));
  });
});
