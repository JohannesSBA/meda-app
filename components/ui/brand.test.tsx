import { readFileSync } from "node:fs";
import { render, screen } from "@testing-library/react";
import Link from "next/link";
import { describe, expect, it } from "vitest";
import { Brand } from "@/components/ui/brand";

const shapesIn = (root: ParentNode) => [
  ...Array.from(root.querySelectorAll("path"), (path) => path.getAttribute("d")),
  ...Array.from(root.querySelectorAll("circle"), (head) => [head.getAttribute("cx"), head.getAttribute("cy"), head.getAttribute("r")].join(" ")),
].sort();

describe("Brand", () => {
  it("names a link Meda once, without reading out the drawing", () => {
    render(
      <Link href="/">
        <Brand />
      </Link>,
    );
    expect(screen.getByRole("link", { name: "Meda" })).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });

  it("draws the same six people as the browser tab's icon", () => {
    const { container } = render(<Brand />);
    const icon = new DOMParser().parseFromString(readFileSync("app/icon.svg", "utf8"), "image/svg+xml");
    expect(container.querySelectorAll("circle")).toHaveLength(6);
    expect(shapesIn(container)).toEqual(shapesIn(icon));
  });
});
