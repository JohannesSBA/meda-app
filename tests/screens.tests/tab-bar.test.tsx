import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TabBar } from "@/app/(app)/_components/tab-bar";

let pathname = "/events";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));
beforeEach(() => {
  pathname = "/events";
});

const current = () => screen.getAllByRole("link").filter((link) => link.getAttribute("aria-current") === "page").map((link) => link.textContent);

describe("TabBar", () => {
  it("links to the four main places and marks the open one", () => {
    render(<TabBar canBrowse />);
    expect(screen.getAllByRole("link").map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      ["Explore", "/events"],
      ["My events", "/my-events"],
      ["Groups", "/my-groups"],
      ["Profile", "/profile"],
    ]);
    expect(current()).toEqual(["Explore"]);
  });

  it("marks the place a screen belongs to, and none for the rest", () => {
    pathname = "/settings";
    const { rerender } = render(<TabBar canBrowse />);
    expect(current()).toEqual(["Profile"]);
    for (const page of ["manage", "check-in"]) {
      pathname = `/events/an-id/${page}`;
      rerender(<TabBar canBrowse />);
      expect(current()).toEqual(["My events"]);
    }
    pathname = "/events/an-id";
    rerender(<TabBar canBrowse />);
    expect(current()).toEqual(["Explore"]);
    pathname = "/dashboard";
    rerender(<TabBar canBrowse />);
    expect(current()).toEqual([]);
  });

  it("leaves Explore out while people can't browse", () => {
    render(<TabBar canBrowse={false} />);
    expect(screen.queryByRole("link", { name: "Explore" })).toBeNull();
    expect(screen.getAllByRole("link")).toHaveLength(3);
  });
});
