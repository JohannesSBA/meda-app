import { act, fireEvent, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { ShareButton } from "@/app/(app)/events/[eventId]/manage/_components/share-button";
import { findToast, renderWithToaster } from "@/tests/support/test-toasts";

const URL = "https://meda.example/events/e1";
const press = () => act(async () => void fireEvent.click(screen.getByRole("button", { name: "Share link" })));
const onDevice = (isPhone: boolean, more: object) => {
  vi.stubGlobal("matchMedia", () => ({ matches: isPhone }));
  for (const [name, value] of Object.entries(more)) Object.defineProperty(navigator, name, { value, configurable: true });
};
afterEach(() => vi.unstubAllGlobals());

it("opens a phone's share sheet, and says nothing when it's closed again", async () => {
  const share = vi.fn().mockRejectedValue(new DOMException("closed", "AbortError"));
  const writeText = vi.fn();
  onDevice(true, { share, clipboard: { writeText } });
  renderWithToaster(<ShareButton url={URL} title="Friday game" />);
  await press();
  expect(share).toHaveBeenCalledWith({ title: "Friday game", url: URL });
  expect(writeText).not.toHaveBeenCalled();
  expect(screen.queryByText(/Copy this link/)).not.toBeInTheDocument();
});

it("copies the link on a computer, and shows it when copying is refused", async () => {
  const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("denied"));
  onDevice(false, { share: vi.fn(), clipboard: { writeText } });
  renderWithToaster(<ShareButton url={URL} title="Friday game" />);
  await press();
  expect(writeText).toHaveBeenCalledWith(URL);
  expect(await findToast("Link copied.")).toBeInTheDocument();
  await press();
  expect(await findToast(`Copy this link yourself: ${URL}`)).toBeInTheDocument();
});
