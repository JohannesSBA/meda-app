import { describe, expect, it } from "vitest";
import { renderEmail, type EmailBlock, type EmailContent } from "@/lib/email/layout";

function render(blocks: EmailBlock[], rest: Partial<EmailContent> = {}) {
  const message = renderEmail({ to: "a@example.com", subject: "Subject", heading: "Heading", reason: "You booked this.", ...rest, blocks });
  return { ...message, page: new DOMParser().parseFromString(message.html ?? "", "text/html") };
}

describe("renderEmail", () => {
  it("says the same in the HTML and the text", () => {
    const { text, page } = render([
      { kind: "text", text: "You have 2 spots." },
      { kind: "code", code: "123456" },
      { kind: "facts", facts: [{ label: "Where", value: "Bole pitch" }, { label: "When", value: ["Saturday", "Sunday"] }] },
      { kind: "quote", text: "Bring water" },
      { kind: "button", label: "Open your ticket", url: "https://meda.example/t/1" },
      { kind: "link", label: "Get help", url: "https://meda.example/help" },
    ]);
    const words = page.body.textContent ?? "";
    for (const part of ["Heading", "You have 2 spots.", "123456", "Where", "Bole pitch", "When", "Saturday", "Sunday", "Bring water", "Open your ticket", "https://meda.example/t/1", "Get help", "You booked this.", "Contact Meda"]) {
      expect(text).toContain(part);
      expect(words).toContain(part);
    }
    expect(text).toContain("Where: Bole pitch\nWhen:\n- Saturday\n- Sunday");
    expect(page.querySelector("a.action")?.getAttribute("href")).toBe("https://meda.example/t/1");
  });

  it("shows what people typed as text, never as HTML, in every place it can appear", () => {
    const typed = `<img src=x onerror="alert(1)"> & 'co'`;
    const { page } = render(
      [
        { kind: "text", text: typed },
        { kind: "code", code: typed },
        { kind: "facts", facts: [{ label: typed, value: [typed, typed] }] },
        { kind: "quote", text: typed },
        { kind: "button", label: typed, url: `https://meda.example/?q="><b>` },
        { kind: "link", label: typed, url: "https://meda.example/" },
      ],
      { heading: typed, reason: typed },
    );
    // Only the logo is a picture.
    expect(page.querySelectorAll("img")).toHaveLength(1);
    expect(page.querySelector("[onerror], b")).toBeNull();
    expect(page.querySelector("h1")?.textContent).toBe(typed);
    expect(page.querySelector("blockquote")?.textContent).toBe(typed);
  });

  it("keeps line breaks, and marks someone else's words in the text", () => {
    const { text, page } = render([{ kind: "quote", text: "Bring water\nSee you at 6" }]);
    expect(text).toContain("> Bring water\n> See you at 6");
    expect(page.querySelectorAll("blockquote br")).toHaveLength(1);
  });

  it("keeps the subject on one line", () => {
    expect(render([], { subject: "Changed: Five\r\nBcc: x" }).subject).toBe("Changed: Five Bcc: x");
  });

  it.each(["javascript:alert(1)", "/tickets/1", "mailto:a@example.com", ""])("refuses %j as a link", (url) => {
    expect(() => render([{ kind: "button", label: "Open", url }])).toThrow(/http\(s\)/);
    expect(() => render([{ kind: "link", label: "Open", url }])).toThrow(/http\(s\)/);
  });

  it("asks for nothing from another service", () => {
    const { page } = render([]);
    const loaded = Array.from(page.querySelectorAll("[src]"), (element) => element.getAttribute("src"));
    expect(loaded).toEqual(["http://localhost:3000/app-icon-192.png"]);
    expect(page.querySelectorAll("link, script, iframe")).toHaveLength(0);
  });
});
