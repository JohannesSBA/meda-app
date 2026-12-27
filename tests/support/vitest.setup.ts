import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// `server-only` throws when imported outside a React Server environment. Tests call server
// modules directly, so the guard is turned off here; Next still enforces it in the build.
vi.mock("server-only", () => ({}));

afterEach(() => {
  cleanup();
});

// Server components read the reader's language from the request's cookie and headers, which tests
// don't have. They render in English unless a test sets another: vi.mocked(getLocale).mockResolvedValue("am").
// `tests/lib.tests/i18n-server.test.ts` unmocks it to test the real lookup.
vi.mock("@/lib/i18n/server", () => ({ getLocale: vi.fn(async () => "en") }));

// `connection()` waits for a real request, which tests don't have, so here it lets the caller go on.
vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), connection: async () => {} }));
