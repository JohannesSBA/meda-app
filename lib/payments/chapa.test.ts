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

describe("createChapaGateway refunds", () => {
  const gatewayFor = (fetchImpl: typeof fetch) => createChapaGateway({ secretKey: "secret", apiUrl: "https://api.chapa.co", fetchImpl });

  it("asks Chapa to refund the whole transaction and returns its ref_id", async () => {
    const fetchImpl = reply(200, { status: "success", message: "Refund initiated", data: { ref_id: "RF-123" } });
    expect(await gatewayFor(fetchImpl).refund({ chapaReference: "APabc123", txRef: "meda-abc", reason: "Event cancelled!", reference: "meda-refund-1" })).toEqual({ refId: "RF-123" });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://api.chapa.co/v1/refund/APabc123");
    expect(init?.method).toBe("POST");
    expect(init?.headers).toMatchObject({ Authorization: "Bearer secret" });
    expect(JSON.parse(String(init?.body))).toEqual({ reason: "Event cancelled", reference: "meda-refund-1", meta: { tx_ref: "meda-abc" } });
  });

  it("throws when Chapa refuses, or answers without a ref_id", async () => {
    await expect(gatewayFor(reply(400, { status: "failed", message: "Insufficient balance" })).refund({ chapaReference: "APabc123", txRef: "meda-abc", reason: "x", reference: "r" })).rejects.toThrow(
      new ChapaError("Chapa refused the refund: Insufficient balance", 400),
    );
    await expect(gatewayFor(reply(200, { status: "success", data: {} })).refund({ chapaReference: "APabc123", txRef: "meda-abc", reason: "x", reference: "r" })).rejects.toBeInstanceOf(ChapaError);
  });

  it("reads a refund's status, and throws when Chapa can't say", async () => {
    const fetchImpl = reply(200, { status: "success", data: { ref_id: "RF-123", status: "refunded" } });
    expect(await gatewayFor(fetchImpl).refundStatus("RF-123")).toEqual({ status: "refunded" });
    expect(fetchImpl.mock.calls[0][0]).toBe("https://api.chapa.co/v1/refund/RF-123/verify");
    await expect(gatewayFor(reply(500, {})).refundStatus("RF-123")).rejects.toBeInstanceOf(ChapaError);
  });
});

describe("createChapaGateway payouts", () => {
  const gatewayFor = (fetchImpl: typeof fetch) => createChapaGateway({ secretKey: "secret", apiUrl: "https://api.chapa.co", fetchImpl });

  it("names the host's subaccount and Meda's share on a split checkout", async () => {
    const fetchImpl = reply(200, { status: "success", data: { checkout_url: "https://checkout.chapa.co/x" } });
    await gatewayFor(fetchImpl).startCheckout({ ...request, split: { subaccountId: "sub-1", medaShare: 0.05 } });
    expect(JSON.parse(String(fetchImpl.mock.calls[0][1]?.body)).subaccounts).toEqual({ id: "sub-1", split_type: "percentage", split_value: 0.05 });

    const plain = reply(200, { status: "success", data: { checkout_url: "https://checkout.chapa.co/y" } });
    await gatewayFor(plain).startCheckout(request);
    expect(JSON.parse(String(plain.mock.calls[0][1]?.body))).not.toHaveProperty("subaccounts");
  });

  it("lists birr banks by Chapa's id, skipping rows it can't use", async () => {
    const fetchImpl = reply(200, {
      message: "Banks retrieved",
      data: [
        { id: 128, name: "Commercial Bank of Ethiopia (CBE)", currency: "ETB" },
        { id: "855", name: "telebirr ", currency: "ETB", is_mobilemoney: 1 },
        { id: 9, name: "Dollar bank", currency: "USD" },
        { name: "No id" },
      ],
    });
    expect(await gatewayFor(fetchImpl).listBanks()).toEqual([
      { code: "128", name: "Commercial Bank of Ethiopia (CBE)" },
      { code: "855", name: "telebirr" },
    ]);
    expect(fetchImpl.mock.calls[0][0]).toBe("https://api.chapa.co/v1/banks");
    await expect(gatewayFor(reply(401, { message: "Invalid API Key" })).listBanks()).rejects.toBeInstanceOf(ChapaError);
  });

  it("registers a host's account as a subaccount and returns its id", async () => {
    const fetchImpl = reply(200, { status: "success", message: "Subaccount created", data: { subaccount_id: "sub-9" } });
    const result = await gatewayFor(fetchImpl).createSubaccount({
      bankCode: "128",
      accountNumber: "1000123456789",
      accountName: "Abebe Bikila",
      businessName: "Abebe Bikila on Meda",
      medaShare: 0.05,
    });
    expect(result).toEqual({ subaccountId: "sub-9" });
    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://api.chapa.co/v1/subaccount");
    expect(JSON.parse(String(init?.body))).toEqual({
      business_name: "Abebe Bikila on Meda",
      account_name: "Abebe Bikila",
      bank_code: 128,
      account_number: "1000123456789",
      split_type: "percentage",
      split_value: 0.05,
    });
    await expect(
      gatewayFor(reply(400, { status: "failed", message: "Invalid account" })).createSubaccount({ bankCode: "128", accountNumber: "1", accountName: "A", businessName: "B", medaShare: 0 }),
    ).rejects.toThrow("Chapa refused the bank account: Invalid account");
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
