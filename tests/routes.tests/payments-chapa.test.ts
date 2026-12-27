// @vitest-environment node
import { createHmac } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const settlePayment = vi.fn();
vi.mock("@/lib/payments/service", () => ({ settlePayment }));
vi.mock("@/lib/errors", () => ({ withErrorReporting: (_context: unknown, fn: unknown) => fn }));

const { GET } = await import("@/app/api/payments/chapa/callback/route");
const { POST } = await import("@/app/api/payments/chapa/webhook/route");

const txRef = "meda-0123456789abcdef0123456789abcdef";
const secret = "webhook-secret";

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv("CHAPA_SECRET_KEY", "CHASECK_TEST-x");
  vi.stubEnv("CHAPA_WEBHOOK_SECRET", secret);
  settlePayment.mockResolvedValue({ outcome: "paid" });
});

describe("Chapa callback", () => {
  it("settles the payment by verifying it, whatever status Chapa's query says", async () => {
    const response = await GET(new Request(`https://meda.et/api/payments/chapa/callback?trx_ref=${txRef}&status=success`));
    expect(await response.json()).toEqual({ outcome: "paid" });
    expect(settlePayment).toHaveBeenCalledWith({ txRef, now: expect.any(Date) });
  });
  it("refuses a tx_ref Meda didn't make", async () => {
    const response = await GET(new Request("https://meda.et/api/payments/chapa/callback?trx_ref=x"));
    expect(response.status).toBe(400);
    expect(settlePayment).not.toHaveBeenCalled();
  });
});

describe("Chapa webhook", () => {
  function post(body: unknown, signature?: string) {
    const raw = JSON.stringify(body);
    const headers = new Headers({ "content-type": "application/json" });
    headers.set("x-chapa-signature", signature ?? createHmac("sha256", secret).update(raw).digest("hex"));
    return POST(new Request("https://meda.et/api/payments/chapa/webhook", { method: "POST", body: raw, headers }));
  }

  it("settles a signed charge webhook", async () => {
    const response = await post({ event: "charge.success", tx_ref: txRef, status: "success" });
    expect(await response.json()).toEqual({ outcome: "paid" });
    expect(settlePayment).toHaveBeenCalledWith({ txRef, now: expect.any(Date) });
  });
  it("refuses a bad signature", async () => {
    const response = await post({ tx_ref: txRef }, "deadbeef");
    expect(response.status).toBe(401);
    expect(settlePayment).not.toHaveBeenCalled();
  });
  it("acknowledges and ignores payouts and foreign references", async () => {
    expect(await (await post({ event: "payout.success", reference: "x" })).json()).toEqual({ ignored: true });
    expect(settlePayment).not.toHaveBeenCalled();
  });
  it("is off until a webhook secret is set", async () => {
    vi.stubEnv("CHAPA_WEBHOOK_SECRET", "");
    expect((await post({ tx_ref: txRef })).status).toBe(503);
  });
});
