import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { VerifiedBadge } from "@/app/(app)/_components/verified-badge";
import { GROUPS_COPY } from "@/lib/groups-copy";

const copy = GROUPS_COPY.en.verified;

describe("VerifiedBadge", () => {
  it("is a button that opens what the badge means", () => {
    render(<VerifiedBadge {...copy} />);
    const button = screen.getByRole("button", { name: /^Verified: Verified by Meda/ });
    const popover = document.getElementById(button.getAttribute("popovertarget")!);
    expect(popover).toHaveTextContent("a Meda admin checked this group");
    expect(popover).toHaveAttribute("popover", "auto");
  });

  it("is a labelled picture inside links, where a button isn't allowed", () => {
    render(<VerifiedBadge variant="inline" {...copy} />);
    expect(screen.getByRole("img", { name: /Verified by Meda/ })).toHaveAttribute("title", copy.explain);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
