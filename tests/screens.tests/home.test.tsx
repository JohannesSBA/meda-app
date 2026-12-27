import { render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

// The signed-in redirect reads the session; it has its own tests in auth-server-parts.test.tsx.
vi.mock("@/app/auth/_components/redirect-if-signed-in", () => ({ RedirectIfSignedIn: () => null }));

const { default: Home } = await import("@/app/page");
import { LANDING_COPY } from "@/lib/landing-copy";

describe("landing page", () => {
  it("leads with one h1 and the two main actions", () => {
    render(<Home />);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    // The full sentence is what screen readers hear; the board and its two lines are hidden from them.
    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading.querySelector(".sr-only")).toHaveTextContent(LANDING_COPY.opening.title);
    expect(heading.querySelector('[aria-hidden="true"]')).toHaveTextContent(/Find a.*Book your spot\./);
    expect(screen.getByRole("link", { name: "See what's on" })).toHaveAttribute("href", "#schedule");
    expect(screen.getAllByRole("link", { name: "Host an event" })[0]).toHaveAttribute(
      "href",
      "#organizers",
    );
  });

  it("has every section a visitor scrolls through", () => {
    render(<Home />);
    for (const name of [
      "This week",
      "Every kind of event",
      "Morning yoga in the park",
      "For guests and for hosts",
      "Paying for a spot",
      "Book a spot",
      "Running something? Fill it.",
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

  it("links each kind of event to its upcoming events, and nothing on it is football-only", () => {
    render(<Home />);
    const kinds = screen.getByRole("region", { name: "Every kind of event" });
    expect(within(kinds).getByRole("link", { name: "Running events" })).toHaveAttribute("href", "/events?kind=running");
    expect(within(kinds).getByRole("link", { name: "Fitness and wellness events" })).toHaveAttribute("href", "/events?kind=wellness");
    expect(within(kinds).queryByRole("link", { name: "Something else events" })).toBeNull();
    expect(document.body.textContent).not.toMatch(/\bmatch(es)?\b|kick-off|\bpitch booked\b|\bplayers?\b/i);
  });

  it("labels the listings as samples", () => {
    render(<Home />);
    expect(screen.getAllByText(/sample listings/i).length).toBeGreaterThan(0);
  });

  it("shows the main navigation", () => {
    render(<Home />);
    const nav = screen.getByRole("navigation", { name: "Main" });
    // Each section link appears twice (inline on large screens, in the menu on small ones), plus sign in.
    const hrefs = within(nav).getAllByRole("link").map((link) => link.getAttribute("href"));
    expect(new Set(hrefs)).toEqual(new Set([...LANDING_COPY.nav.map((link) => link.href), LANDING_COPY.signIn.href]));
  });
});
