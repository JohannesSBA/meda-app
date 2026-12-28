import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ListRow } from "@/components/ui/list-row";

describe("a row of a list (MED-94)", () => {
  it("opens its address, and reads as name, detail and number", () => {
    render(
      <ul>
        <ListRow lead="4:00 PM" title="Friday 5-a-side" detail="Near pitch" value="4 of 10" href="/partner/events/e1" />
      </ul>,
    );
    expect(screen.getByRole("listitem")).toHaveTextContent(/^4:00 PMFriday 5-a-sideNear pitch4 of 10$/);
    expect(screen.getByRole("link", { name: "Friday 5-a-side" })).toHaveAttribute("href", "/partner/events/e1");
  });

  it("keeps its buttons beside the link, not inside it", () => {
    render(
      <ul>
        <ListRow title="Sara" href="/guests/1">
          <button type="button">Paid</button>
        </ListRow>
      </ul>,
    );
    expect(within(screen.getByRole("link")).queryByRole("button")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Paid" })).toBeInTheDocument();
  });

  it("is plain text when it opens nothing", () => {
    render(
      <ul>
        <ListRow title="Lights" value="-500 ETB" />
      </ul>,
    );
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });
});
