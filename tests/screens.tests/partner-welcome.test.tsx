import { render, screen } from "@testing-library/react";
import { expect, it, vi } from "vitest";

const loadStaffWelcome = vi.fn();
vi.mock("@/lib/organizations/setup-service", () => ({ loadStaffWelcome }));
vi.mock("@/lib/i18n/server", () => ({ getLocale: async () => "en" }));

const { default: StaffWelcomePage } = await import("@/app/(partner)/partner/welcome/page");

it("shows the role, its tasks and what only the owner can add (MED-82)", async () => {
  loadStaffWelcome.mockResolvedValue({ organizationName: "Bole pitch", role: "receptionist", opens: "calendar", tasks: ["find-guest", "check-in"], missing: ["pitches"] });
  render(await StaffWelcomePage());
  expect(screen.getByRole("heading", { level: 1, name: "Welcome to Bole pitch" })).toBeInTheDocument();
  expect(screen.getByText(/^You're a receptionist here/)).toBeInTheDocument();
  expect(screen.getAllByRole("link").map((link) => link.getAttribute("href"))).toEqual(["/partner/guests", "/partner/events", "/partner"]);
  expect(screen.getByRole("region", { name: "Pitches can't be booked yet" })).toHaveTextContent("No pitch has been added.");
});
