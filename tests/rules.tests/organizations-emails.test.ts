// @vitest-environment node
import { describe, expect, it } from "vitest";
import { inviteEmail } from "@/lib/organizations/emails";

const invite = { to: "hana@example.com", organizationName: "Bole <Arena>", link: "https://meda.et/partner-invite/abc" };

describe("inviteEmail (MED-72)", () => {
  it("invites the owner to set the partner up", () => {
    const email = inviteEmail({ ...invite, role: "owner" });
    expect(email.subject).toBe("Set up Bole <Arena> on Meda");
    expect(email.text).toContain("you're its owner");
    expect(email.html).toContain("Bole &lt;Arena&gt;");
    expect(email.html).not.toContain("<Arena>");
  });

  it.each([["manager", "a manager"], ["receptionist", "a receptionist"], ["accountant", "an accountant"]] as const)("tells a new %s their role", (role, words) => {
    const email = inviteEmail({ ...invite, role });
    expect(email.subject).toBe("Join Bole <Arena> on Meda");
    expect(email.text).toContain(`invited you to its staff as ${words}.`);
  });

  it("says which address to use, for how long, and leads with the invite link", () => {
    const { text } = inviteEmail({ ...invite, role: "owner" });
    expect(text).toContain("Email: hana@example.com\nLink works: for 14 days");
    expect(text.match(/https?:\/\/\S+/)?.[0]).toBe(invite.link);
  });
});
