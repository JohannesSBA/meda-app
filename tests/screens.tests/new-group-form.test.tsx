import { screen } from "@testing-library/react";
import { renderWithToaster, findToast } from "@/tests/support/test-toasts";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { NewGroupForm } from "@/app/(app)/my-groups/_components/new-group-form";
import type { NewGroupFormState } from "@/lib/groups/rules";

describe("NewGroupForm", () => {
  it("sends the name, kind and area", async () => {
    const action = vi.fn<(previous: NewGroupFormState, formData: FormData) => Promise<NewGroupFormState>>(async () => null);
    renderWithToaster(<NewGroupForm action={action} />);

    await userEvent.type(screen.getByRole("textbox", { name: "Group name" }), "Bole Lions");
    await userEvent.click(screen.getByRole("radio", { name: /Team/ }));
    await userEvent.type(screen.getByRole("textbox", { name: /Where do you usually meet/ }), "Bole");
    await userEvent.click(screen.getByRole("button", { name: "Start the group" }));

    const formData = action.mock.calls[0][1];
    expect(Object.fromEntries(formData)).toEqual({ name: "Bole Lions", kind: "team", area: "Bole" });
  });

  it("shows the error and keeps what was typed", async () => {
    const action = vi.fn(
      async (): Promise<NewGroupFormState> => ({
        error: "Choose what kind of group it is.",
        values: { name: "Bole Lions", kind: "", area: "Bole" },
      }),
    );
    renderWithToaster(<NewGroupForm action={action} />);

    await userEvent.click(screen.getByRole("button", { name: "Start the group" }));

    expect(await findToast("Choose what kind of group it is.")).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Group name" })).toHaveValue("Bole Lions");
    expect(screen.getByRole("group", { name: "What kind of group is it?" })).toBeInTheDocument();
  });
});
