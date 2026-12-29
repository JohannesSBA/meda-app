import { render, screen, within } from "@testing-library/react";
import { expect, it } from "vitest";
import { MenuSection } from "@/components/ui/menu-section";

it("starts closed, with how it stands beside its name (MED-95)", () => {
  render(
    <MenuSection id="pictures" title="Pictures" state="No pictures yet">
      <button type="button">Add a picture</button>
    </MenuSection>,
  );
  const section = within(screen.getByRole("region", { name: "Pictures" }));
  expect(section.getByText("No pictures yet")).toBeVisible();
  expect(section.getByText("Add a picture")).not.toBeVisible();
  expect(section.getByRole("group")).not.toHaveAttribute("open");
});
