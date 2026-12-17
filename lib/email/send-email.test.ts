import { describe, expect, it, vi } from "vitest";
import { createResendSender, EmailSendError } from "@/lib/email/send-email";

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
