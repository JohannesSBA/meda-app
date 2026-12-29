import { describe, expect, it, vi } from "vitest";
import {
  createMailpitSender,
  createResendSender,
  EmailSendError,
  toMailpitAddress,
} from "@/lib/email/send-email";

function fakeFetch(response: Response) {
  return vi.fn<typeof fetch>().mockResolvedValue(response);
}

const message = { to: ["ops@meda.et"], subject: "Hi", text: "Body" };

describe("createResendSender", () => {
  it("posts the message to Resend with the API key and sender", async () => {
    const fetchImpl = fakeFetch(Response.json({ id: "email_1" }));
    const send = createResendSender({ apiKey: "re_key", from: "Meda <a@meda.et>", fetchImpl });

    await expect(send(message)).resolves.toEqual({ id: "email_1" });

    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("https://api.resend.com/emails");
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("authorization")).toBe("Bearer re_key");
    expect(JSON.parse(String(init?.body))).toEqual({ from: "Meda <a@meda.et>", ...message });
  });

  it("sends a subject with line breaks as one line, because Resend refuses them", async () => {
    const fetchImpl = fakeFetch(Response.json({ id: "email_1" }));
    const send = createResendSender({ apiKey: "k", from: "a@meda.et", fetchImpl });
    await send({ ...message, subject: "Failed query: select 1\r\nparams: [hidden]\n" });
    expect(JSON.parse(String(fetchImpl.mock.calls[0][1]?.body)).subject).toBe("Failed query: select 1 params: [hidden]");
  });

  it("throws EmailSendError with the status when Resend refuses", async () => {
    const send = createResendSender({
      apiKey: "k",
      from: "a@meda.et",
      fetchImpl: fakeFetch(new Response('{"message":"bad key"}', { status: 401 })),
    });
    const failure = send(message);
    await expect(failure).rejects.toBeInstanceOf(EmailSendError);
    await expect(failure).rejects.toMatchObject({ status: 401, message: /401.*bad key/ });
  });

  it("throws EmailSendError when the network fails", async () => {
    const send = createResendSender({
      apiKey: "k",
      from: "a@meda.et",
      fetchImpl: vi.fn<typeof fetch>().mockRejectedValue(new TypeError("fetch failed")),
    });
    await expect(send(message)).rejects.toThrow(/Resend request failed: fetch failed/);
  });

  it("throws when Resend answers without an id", async () => {
    const send = createResendSender({ apiKey: "k", from: "a@meda.et", fetchImpl: fakeFetch(Response.json({})) });
    await expect(send(message)).rejects.toThrow(/without an email id/);
  });

  it("refuses to be built without a key or sender", () => {
    expect(() => createResendSender({ apiKey: "", from: "a@meda.et" })).toThrow(/API key/);
    expect(() => createResendSender({ apiKey: "k", from: "" })).toThrow(/from address/);
  });
});

describe("toMailpitAddress", () => {
  it("splits a named address and passes a bare one through", () => {
    expect(toMailpitAddress("Meda <hi@meda.et>")).toEqual({ Name: "Meda", Email: "hi@meda.et" });
    expect(toMailpitAddress('"Meda alerts" <a@meda.et>')).toEqual({ Name: "Meda alerts", Email: "a@meda.et" });
    expect(toMailpitAddress(" ops@meda.et ")).toEqual({ Email: "ops@meda.et" });
    expect(toMailpitAddress("<ops@meda.et>")).toEqual({ Email: "ops@meda.et" });
  });
});

describe("createMailpitSender", () => {
  it("posts the message to Mailpit's send API in its own shape", async () => {
    const fetchImpl = fakeFetch(Response.json({ ID: "mp_1" }));
    const send = createMailpitSender({ baseUrl: "http://localhost:8025", from: "Meda <a@meda.et>", fetchImpl });

    await expect(send({ ...message, html: "<p>Body</p>" })).resolves.toEqual({ id: "mp_1" });

    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("http://localhost:8025/api/v1/send");
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("authorization")).toBeNull();
    expect(JSON.parse(String(init?.body))).toEqual({
      From: { Name: "Meda", Email: "a@meda.et" },
      To: [{ Email: "ops@meda.et" }],
      Subject: "Hi",
      Text: "Body",
      HTML: "<p>Body</p>",
    });
  });

  it("accepts a single recipient and leaves HTML out when there is none", async () => {
    const fetchImpl = fakeFetch(Response.json({ ID: "mp_2" }));
    const send = createMailpitSender({ baseUrl: "http://127.0.0.1:9000/", from: "a@meda.et", fetchImpl });

    await send({ to: "Dana <dana@meda.et>", subject: "S\nS", text: "T" });

    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe("http://127.0.0.1:9000/api/v1/send");
    const body = JSON.parse(String(init?.body));
    expect(body.To).toEqual([{ Name: "Dana", Email: "dana@meda.et" }]);
    expect(body.Subject).toBe("S S");
    expect(body).not.toHaveProperty("HTML");
  });

  it("says Mailpit may not be running when it can't be reached", async () => {
    const send = createMailpitSender({
      baseUrl: "http://localhost:8025",
      from: "a@meda.et",
      fetchImpl: vi.fn<typeof fetch>().mockRejectedValue(new TypeError("fetch failed")),
    });
    await expect(send(message)).rejects.toThrow(/is Mailpit running\?.*fetch failed/);
  });

  it("throws EmailSendError with the status when Mailpit refuses", async () => {
    const send = createMailpitSender({
      baseUrl: "http://localhost:8025",
      from: "a@meda.et",
      fetchImpl: fakeFetch(new Response('{"Error":"bad"}', { status: 400 })),
    });
    await expect(send(message)).rejects.toMatchObject({ status: 400, message: /400.*bad/ });
  });

  it("throws when Mailpit answers without an ID", async () => {
    const send = createMailpitSender({
      baseUrl: "http://localhost:8025",
      from: "a@meda.et",
      fetchImpl: fakeFetch(Response.json({})),
    });
    await expect(send(message)).rejects.toThrow(/without a message ID/);
  });

  it("refuses to be built without a URL or sender", () => {
    expect(() => createMailpitSender({ baseUrl: "", from: "a@meda.et" })).toThrow(/URL/);
    expect(() => createMailpitSender({ baseUrl: "http://localhost:8025", from: "" })).toThrow(/from address/);
  });
});
