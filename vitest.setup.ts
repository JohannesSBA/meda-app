import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, vi } from "vitest";

// `server-only` throws when imported outside a React Server environment. Tests call server
// modules directly, so the guard is turned off here; Next still enforces it in the build.
vi.mock("server-only", () => ({}));

afterEach(() => {
  cleanup();
});
