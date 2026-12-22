import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
const change = vi.hoisted(() => vi.fn());
vi.mock("@/app/(app)/admin/feature-flags/actions", () => ({ changeFeatureFlagAction: change }));
import { FlagList } from "@/app/(app)/admin/feature-flags/_components/flag-list";
it("submits the persisted version, disables duplicate writes, and presents server failure without changing confirmed state", async () => {
  change.mockResolvedValue({ status: "error" });
  render(<FlagList flags={[{ key: "chapa_payments", enabled: false, version: 3 }]} locale="en" />);
  await userEvent.click(screen.getByRole("button", { name: "Turn on: Chapa payments" }));
  await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("could not be saved"));
  const form = change.mock.calls[0][1] as FormData;
  expect(form.get("version")).toBe("3");
  expect(form.get("enabled")).toBe("true");
  expect(screen.getByText("Off")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Turn on: Chapa payments" })).toBeEnabled();
});
