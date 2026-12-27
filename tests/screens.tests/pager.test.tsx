import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Pager } from "@/components/ui/pager";

const hrefFor = (page: number) => `/list?page=${page}`;

describe("Pager", () => {
  it("renders nothing when the list fits on one page", () => {
    const { container } = render(<Pager page={{ page: 1, hasNextPage: false }} hrefFor={hrefFor} />);
    expect(container).toBeEmptyDOMElement();
  });

  it("links to the neighbouring pages", () => {
    render(<Pager page={{ page: 2, hasNextPage: true }} hrefFor={hrefFor} />);
    const nav = screen.getByRole("navigation", { name: "Pages" });
    expect(nav).toHaveTextContent("Page 2");
    expect(screen.getByRole("link", { name: "Previous page" })).toHaveAttribute("href", "/list?page=1");
    expect(screen.getByRole("link", { name: "Next page" })).toHaveAttribute("href", "/list?page=3");
  });

  it("leaves out the link that has nowhere to go", () => {
    render(<Pager page={{ page: 1, hasNextPage: true }} hrefFor={hrefFor} />);
    expect(screen.queryByRole("link", { name: "Previous page" })).not.toBeInTheDocument();
  });

  it("speaks Amharic when asked", () => {
    render(<Pager page={{ page: 2, hasNextPage: true }} hrefFor={hrefFor} locale="am" />);
    expect(screen.getByRole("navigation", { name: "ገጾች" })).toHaveTextContent("ገጽ 2");
    expect(screen.getByRole("link", { name: "ቀጣይ ገጽ" })).toHaveAttribute("href", "/list?page=3");
  });
});
