import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

// The signed-in redirect reads the session; it has its own tests in server-parts.test.tsx.
vi.mock("@/app/auth/_components/redirect-if-signed-in", () => ({ RedirectIfSignedIn: () => null }));

const { default: Home } = await import("@/app/page");
import { LANDING_COPY } from "@/lib/landing-copy";

describe("landing page", () => {
  it("leads with one h1 and the two main actions", () => {
    render(<Home />);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(LANDING_COPY.opening.title);
    expect(screen.getByRole("link", { name: "Find a match" })).toHaveAttribute("href", "#schedule");
    expect(screen.getAllByRole("link", { name: "Host an event" })[0]).toHaveAttribute(
      "href",
      "#organizers",
    );
  });

  it("has every section a visitor scrolls through", () => {
    render(<Home />);
    for (const name of [
      "This week",
      "Saturday 5-a-side",
      "For players and for organizers",
      "Paying for a spot",
      "Book a spot",
      "Have a pitch booked? Fill it.",
    ]) {
      expect(screen.getByRole("heading", { level: 2, name })).toBeInTheDocument();
    }
  });

  it("points every in-page link at an element that exists", () => {
    const { container } = render(<Home />);
    const anchors = [...container.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')];
    expect(anchors.length).toBeGreaterThan(0);
    for (const anchor of anchors) {
      const id = anchor.getAttribute("href")!.slice(1);
      expect(container.querySelector(`#${CSS.escape(id)}`), `#${id}`).not.toBeNull();
    }
  });

  it("labels the listings as samples", () => {
    render(<Home />);
    expect(screen.getAllByText(/sample listings/i).length).toBeGreaterThan(0);
  });

  it("shows the main navigation", () => {
    render(<Home />);
    const nav = screen.getByRole("navigation", { name: "Main" });
    expect(within(nav).getAllByRole("link")).toHaveLength(LANDING_COPY.nav.length);
  });
});
