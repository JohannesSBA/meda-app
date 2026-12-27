import { afterEach, describe, expect, it, vi } from "vitest";
import { ownerEmail, type OwnerNotice } from "@/lib/email/owner-email";

const notice: OwnerNotice = {
  status: "failed",
  subject: "payments.settle failed: timeout",
  heading: "payments.settle failed",
  text: "Search the logs.",
  facts: [{ label: "Incident", value: "inc1" }],
  logs: [{ label: "Stack", text: "Error: <timeout>\n    at settle" }],
  action: { label: "Open payouts", path: "/admin/payouts" },
};
const send = () => ownerEmail({ to: ["ops@meda.et"], environment: "production", notice });

afterEach(() => vi.unstubAllEnvs());

describe("ownerEmail", () => {
  it("names the environment in the subject and says in words how serious it is", () => {
    const email = send();
    expect(email.subject).toBe("[Meda production] payments.settle failed: timeout");
    expect(email.text).toMatch(/^Failed: payments\.settle failed\n/);
    expect(email.html).toMatch(/<p class="status"[^>]*>Failed<\/p>/);
    expect(ownerEmail({ to: [], environment: "local", notice: { ...notice, status: "look" } }).text).toMatch(/^Needs a look: /);
  });

  it("keeps printed output line by line, escaped, and links to the admin screen", () => {
    const { html, text } = send();
    expect(html).toMatch(/<pre [^>]*>Error: &lt;timeout&gt;\n    at settle<\/pre>/);
    expect(text).toContain("Stack:\nError: <timeout>\n    at settle");
    expect(html).toMatch(/href="[^"]*\/admin\/payouts"/);
  });

  it("doesn't tell the people who run Meda how to contact Meda", () => {
    expect(send().text).not.toContain("Contact Meda");
  });

  it("still sends every word, as plain text, when the layout fails", () => {
    vi.stubEnv("APP_ENV", "production");
    vi.stubEnv("APP_URL", "");
    const email = send();
    expect(email.html).toBeUndefined();
    expect(email.subject).toBe("[Meda production] payments.settle failed: timeout");
    expect(email.text).toContain("Search the logs.\n\nIncident: inc1\n\nStack:\nError: <timeout>\n    at settle");
    expect(email.text).toMatch(/its layout failed: .*APP_URL/);
  });
});
