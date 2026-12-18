import { describe, expect, it } from "vitest";
import { decideLeave, decidePromote, decideRemove, isInviteCode } from "@/lib/groups/member-rules";

describe("isInviteCode", () => {
  it("accepts 32 lowercase hex characters only", () => {
    expect(isInviteCode("0123456789abcdef0123456789abcdef")).toBe(true);
    expect(isInviteCode("0123456789ABCDEF0123456789abcdef")).toBe(false);
    expect(isInviteCode("short")).toBe(false);
    expect(isInviteCode("0123456789abcdef0123456789abcdefg")).toBe(false);
  });
});

describe("decideRemove", () => {
  it("lets organizers remove members", () => {
    expect(decideRemove({ actorRole: "organizer", targetRole: "member", isSelf: false })).toEqual({ ok: true });
  });
  it.each([
    [{ actorRole: "member", targetRole: "member", isSelf: false }, "not-organizer"],
    [{ actorRole: null, targetRole: "member", isSelf: false }, "not-organizer"],
    [{ actorRole: "organizer", targetRole: "organizer", isSelf: true }, "self"],
    [{ actorRole: "organizer", targetRole: null, isSelf: false }, "not-member"],
    [{ actorRole: "organizer", targetRole: "organizer", isSelf: false }, "organizer"],
  ] as const)("refuses %o", (input, reason) => {
    expect(decideRemove(input)).toEqual({ ok: false, reason });
  });
});

describe("decidePromote", () => {
  it("lets organizers promote members, once", () => {
    expect(decidePromote({ actorRole: "organizer", targetRole: "member" })).toEqual({ ok: true });
    expect(decidePromote({ actorRole: "organizer", targetRole: "organizer" })).toEqual({ ok: false, reason: "organizer" });
    expect(decidePromote({ actorRole: "member", targetRole: "member" })).toEqual({ ok: false, reason: "not-organizer" });
    expect(decidePromote({ actorRole: "organizer", targetRole: null })).toEqual({ ok: false, reason: "not-member" });
  });
});

describe("decideLeave", () => {
  it("lets members leave and deletes the group when the last person goes", () => {
    expect(decideLeave({ role: "member", organizers: 1, members: 3 })).toEqual({ ok: true, deleteGroup: false });
    expect(decideLeave({ role: "organizer", organizers: 1, members: 1 })).toEqual({ ok: true, deleteGroup: true });
    expect(decideLeave({ role: "organizer", organizers: 2, members: 3 })).toEqual({ ok: true, deleteGroup: false });
  });
  it("keeps the last organizer while others remain", () => {
    expect(decideLeave({ role: "organizer", organizers: 1, members: 2 })).toEqual({ ok: false, reason: "last-organizer" });
    expect(decideLeave({ role: null, organizers: 1, members: 2 })).toEqual({ ok: false, reason: "not-member" });
  });
});
