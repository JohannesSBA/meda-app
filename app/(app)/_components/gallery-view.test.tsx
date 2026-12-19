import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { GalleryView } from "@/app/(app)/_components/gallery-view";
import { PICTURES_COPY } from "@/lib/pictures-copy";

const copy = PICTURES_COPY.en;

describe("GalleryView", () => {
  it("shows the cover wide and links the other pictures full size", () => {
    render(
      <GalleryView
        title="Sunrise run"
        copy={copy}
        pictures={[
          { id: "a", url: "https://pictures.example/a.webp", isCover: true },
          { id: "b", url: "https://pictures.example/b.webp", isCover: false },
        ]}
      />,
    );
    expect(screen.getByRole("region", { name: "Pictures of Sunrise run" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Cover picture of Sunrise run" })).toHaveAttribute("src", "https://pictures.example/a.webp");
    expect(screen.getByRole("link", { name: "Open picture 2 full size" })).toHaveAttribute("href", "https://pictures.example/b.webp");
  });

  it("shows nothing without pictures", () => {
    const { container } = render(<GalleryView title="Sunrise run" copy={copy} pictures={[]} />);
    expect(container).toBeEmptyDOMElement();
  });
});
