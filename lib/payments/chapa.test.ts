// @vitest-environment node
import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { ChapaError, createChapaGateway, isValidChapaSignature, readChapaConfig } from "@/lib/payments/chapa";

const request = {
  txRef: "meda-abc",
  amountSantim: 30000,
  email: "t@example.com",
  firstName: "Tirunesh",
  lastName: "Dibaba",
  title: "Saturday 5-a-side at Bole!",
  description: "2 spots: Saturday 5-a-side",
  callbackUrl: "https://meda.et/api/payments/chapa/callback",
  returnUrl: "https://meda.et/payments/return?tx_ref=meda-abc",
};

function reply(status: number, body: unknown) {
  return vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(body), { status }));
}

describe("readChapaConfig", () => {
  it("is null without a secret key, and reads the rest when there is one", () => {
    expect(readChapaConfig({})).toBeNull();
    expect(readChapaConfig({ CHAPA_SECRET_KEY: "CHASECK_TEST-x" })).toEqual({
      secretKey: "CHASECK_TEST-x",
      apiUrl: "https://api.chapa.co",
      webhookSecret: null,
    });
    expect(readChapaConfig({ CHAPA_SECRET_KEY: "k", CHAPA_API_URL: "http://localhost:3199/", CHAPA_WEBHOOK_SECRET: "w" })).toEqual({
      secretKey: "k",
      apiUrl: "http://localhost:3199",
      webhookSecret: "w",
    });
  });
});

describe("createChapaGateway", () => {
  it("starts checkout with the amount in ETB and Chapa-safe text, and returns the checkout page", async () => {
    const fetchImpl = reply(200, { status: "success", data: { checkout_url: "https://checkout.chapa.co/x" } });
    const gateway = createChapaGateway({ secretKey: "secret", apiUrl: "https://api.chapa.co", fetchImpl });

    expect(await gateway.startCheckout(request)).toEqual({ checkoutUrl: "https://checkout.chapa.co/x" });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://api.chapa.co/v1/transaction/initialize");
    expect(init?.headers).toMatchObject({ Authorization: "Bearer secret" });
    const body = JSON.parse(String(init?.body));
    expect(body).toMatchObject({ amount: "300.00", currency: "ETB", tx_ref: "meda-abc", return_url: request.returnUrl });
    expect(body.customization.title).toBe("Saturday 5-a-sid");
    expect(body.customization.title.length).toBeLessThanOrEqual(16);
    expect(body.customization.description).toBe("2 spots Saturday 5-a-side");
  });

  it("throws a ChapaError without the key when Chapa refuses", async () => {
    const gateway = createChapaGateway({ secretKey: "secret", apiUrl: "https://api.chapa.co", fetchImpl: reply(400, { status: "failed", message: "Invalid currency" }) });
    const error = await gateway.startCheckout(request).catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(ChapaError);
    expect(String(error)).toContain("Invalid currency");
    expect(String(error)).not.toContain("secret");
  });

  it("verifies a transaction and reads amount, currency and reference", async () => {
    const fetchImpl = reply(200, {
      status: "success",
      data: { status: "success", tx_ref: "meda-abc", amount: 300, currency: "ETB", reference: "APabc" },
    });
    const gateway = createChapaGateway({ secretKey: "secret", apiUrl: "https://api.chapa.co", fetchImpl });
    expect(await gateway.verify("meda-abc")).toEqual({
      status: "success",
      txRef: "meda-abc",
      amountSantim: 30000,
      currency: "ETB",
      reference: "APabc",
    });
    expect(fetchImpl.mock.calls[0][0]).toBe("https://api.chapa.co/v1/transaction/verify/meda-abc");
  });

  it("treats Chapa's 4xx answer as failed, and throws on its outages", async () => {
    const failed = createChapaGateway({ secretKey: "s", apiUrl: "https://api.chapa.co", fetchImpl: reply(404, { status: "failed", data: null }) });
    expect(await failed.verify("meda-abc")).toMatchObject({ status: "failed", txRef: "meda-abc" });
    const down = createChapaGateway({ secretKey: "s", apiUrl: "https://api.chapa.co", fetchImpl: reply(502, {}) });
    await expect(down.verify("meda-abc")).rejects.toBeInstanceOf(ChapaError);
  });
});

describe("isValidChapaSignature", () => {
  const secret = "webhook-secret";
  const rawBody = JSON.stringify({ event: "charge.success", tx_ref: "meda-abc", status: "success" });
  const sign = (value: string) => createHmac("sha256", secret).update(value).digest("hex");

  it("accepts x-chapa-signature over the body, or chapa-signature over the secret", () => {
    expect(isValidChapaSignature({ rawBody, secret, headers: new Headers({ "x-chapa-signature": sign(rawBody) }) })).toBe(true);
    expect(isValidChapaSignature({ rawBody, secret, headers: new Headers({ "chapa-signature": sign(secret) }) })).toBe(true);
    const spaced = '{ "tx_ref": "meda-abc" }';
    expect(isValidChapaSignature({ rawBody: spaced, secret, headers: new Headers({ "x-chapa-signature": sign('{"tx_ref":"meda-abc"}') }) })).toBe(true);
  });

  it("refuses missing, wrong or other-secret signatures", () => {
    expect(isValidChapaSignature({ rawBody, secret, headers: new Headers() })).toBe(false);
    expect(isValidChapaSignature({ rawBody, secret, headers: new Headers({ "x-chapa-signature": "00" }) })).toBe(false);
    const other = createHmac("sha256", "other").update(rawBody).digest("hex");
    expect(isValidChapaSignature({ rawBody, secret, headers: new Headers({ "x-chapa-signature": other }) })).toBe(false);
    expect(isValidChapaSignature({ rawBody: "not json", secret, headers: new Headers({ "x-chapa-signature": sign("not json") }) })).toBe(false);
  });
});
