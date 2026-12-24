import { describe, expect, it } from "vitest";
import { addToast, fieldErrorOf, removeToast, TOAST_DURATION_MS, TOAST_LIMIT, toastFromState } from "@/lib/toasts/queue";

describe("toast queue", () => {
  it("puts the newest first and keeps at most three", () => {
    let queue = addToast([], { id: 1, kind: "success", text: "One" });
    queue = addToast(queue, { id: 2, kind: "error", text: "Two" });
    queue = addToast(queue, { id: 3, kind: "info", text: "Three" });
    queue = addToast(queue, { id: 4, kind: "success", text: "Four" });
    expect(TOAST_LIMIT).toBe(3);
    expect(queue.map((toast) => toast.id)).toEqual([4, 3, 2]);
  });

  it("ignores a blank message and removes by id", () => {
    const queue = addToast([{ id: 1, kind: "success", text: "Saved" }], { id: 2, kind: "error", text: "  " });
    expect(queue).toHaveLength(1);
    expect(removeToast(queue, 1)).toEqual([]);
  });

  it("keeps errors longer than other messages", () => {
    expect(TOAST_DURATION_MS.error).toBeGreaterThan(TOAST_DURATION_MS.success);
    expect(TOAST_DURATION_MS.info).toBe(TOAST_DURATION_MS.success);
  });
});

describe("toastFromState", () => {
  it("leaves an error about one input to that input", () => {
    expect(toastFromState({ error: "Enter a valid email.", field: "email" })).toBeNull();
  });

  it("reads { error } and { notice }", () => {
    expect(toastFromState({ error: "That name is taken." })).toEqual({ kind: "error", text: "That name is taken." });
    expect(toastFromState({ notice: "Saved." })).toEqual({ kind: "success", text: "Saved." });
  });

  it("reads { tone, message }", () => {
    expect(toastFromState({ tone: "error", message: "No." })).toEqual({ kind: "error", text: "No." });
    expect(toastFromState({ tone: "warn", message: "Already in." })).toEqual({ kind: "info", text: "Already in." });
    expect(toastFromState({ tone: "ok", message: "Checked in." })).toEqual({ kind: "success", text: "Checked in." });
  });

  it("shows nothing for a form that hasn't been sent", () => {
    expect(toastFromState(null)).toBeNull();
    expect(toastFromState({ tone: "idle", message: null })).toBeNull();
    expect(toastFromState(undefined)).toBeNull();
  });
});

describe("fieldErrorOf", () => {
  it("gives the error only to the input it names", () => {
    const state = { error: "Enter a valid email.", field: "email", values: {} };
    expect(fieldErrorOf(state, "email")).toBe("Enter a valid email.");
    expect(fieldErrorOf(state, "password")).toBeNull();
    expect(fieldErrorOf({ error: "That email and password don't match." }, "email")).toBeNull();
    expect(fieldErrorOf(null, "email")).toBeNull();
  });

  it("keeps a tone-shaped error about one input beside it", () => {
    const state = { tone: "error", message: "Write a message.", field: "note" };
    expect(toastFromState(state)).toBeNull();
    expect(fieldErrorOf(state, "note")).toBe("Write a message.");
    expect(fieldErrorOf({ tone: "ok", message: "Sent.", field: "note" }, "note")).toBeNull();
  });

  it("reads several fields at once from fieldErrors, which never toast", () => {
    const state = { error: "Choose a bank. Enter the account number.", fieldErrors: { bankCode: "Choose a bank.", accountNumber: "Enter the account number." } };
    expect(fieldErrorOf(state, "bankCode")).toBe("Choose a bank.");
    expect(fieldErrorOf(state, "accountName")).toBeNull();
    expect(toastFromState(state)).toBeNull();
  });
});
