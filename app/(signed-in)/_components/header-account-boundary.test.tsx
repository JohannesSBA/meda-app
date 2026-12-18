import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { HeaderAccountBoundary } from "@/app/(signed-in)/_components/header-account-boundary";
import { DASHBOARD_COPY } from "@/lib/dashboard-copy";

const copy = DASHBOARD_COPY.header;
let shouldFail = true;

function Account() {
  if (shouldFail) throw new Error("Neon Auth unreachable");
  return <button type="button">Account menu</button>;
}

afterEach(() => {
  shouldFail = true;
  vi.restoreAllMocks();
});

describe("HeaderAccountBoundary", () => {
  it("shows the account menu when it loads", () => {
    shouldFail = false;
    render(<HeaderAccountBoundary><Account /></HeaderAccountBoundary>);
    expect(screen.getByRole("button", { name: "Account menu" })).toBeInTheDocument();
  });

  it("offers a retry instead of breaking the page when the account fails to load", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <>
        <p>Search stays</p>
        <HeaderAccountBoundary><Account /></HeaderAccountBoundary>
      </>,
    );
    expect(screen.getByText("Search stays")).toBeInTheDocument();
    const retry = screen.getByRole("button", { name: copy.accountFailedLabel });
    expect(retry).toHaveTextContent(copy.accountFailedRetry);

    shouldFail = false;
    await userEvent.click(retry);
    expect(await screen.findByRole("button", { name: "Account menu" })).toBeInTheDocument();
  });
});
