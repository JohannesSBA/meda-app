import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { NoteForm } from "@/app/(partner)/partner/events/[eventId]/_components/note-form";
import type { NoteState } from "@/app/(partner)/partner/events/[eventId]/actions";
import { findToast, renderWithToaster } from "@/tests/support/test-toasts";

vi.mock("@/app/(partner)/partner/events/[eventId]/actions", () => ({}));

it("keeps what was typed when a colleague saved first, shows theirs, and can then replace it", async () => {
  const user = userEvent.setup();
  const sent: Record<string, FormDataEntryValue>[] = [];
  const action = vi.fn(async (_previous: NoteState, formData: FormData): Promise<NoteState> => {
    sent.push(Object.fromEntries(formData));
    return sent.length === 1 ? { error: "Someone else changed it.", body: "Mine", seen: "2026-12-22T10:00:00.000Z", current: "Theirs" } : { notice: "Notes saved." };
  });
  renderWithToaster(<NoteForm saved={{ body: "Old", savedAt: "2026-12-20T10:00:00.000Z" }} action={action} />);
  const field = () => screen.getByRole("textbox", { name: "Notes about this event" });
  expect(field()).toHaveValue("Old");
  await user.clear(field());
  await user.type(field(), "Mine");
  await user.click(screen.getByRole("button", { name: "Save notes" }));
  expect(await findToast("Someone else changed it.")).toBeInTheDocument();
  expect(screen.getByText("Theirs")).toBeInTheDocument();
  expect(field()).toHaveValue("Mine");
  await user.click(screen.getByRole("button", { name: "Save notes" }));
  expect(await findToast("Notes saved.")).toBeInTheDocument();
  expect(sent).toEqual([
    { seen: "2026-12-20T10:00:00.000Z", body: "Mine" },
    { seen: "2026-12-22T10:00:00.000Z", body: "Mine" },
  ]);
});
