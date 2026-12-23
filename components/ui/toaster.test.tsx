import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Toaster, UrlToast, useActionToast, useToast } from "@/components/ui/toaster";
import { LocaleProvider } from "@/lib/i18n/locale-context";
import type { ToastInput } from "@/lib/toasts/queue";

function ShowButton({ toast }: { toast: ToastInput }) {
  const show = useToast();
  return <button onClick={() => show(toast)}>Show</button>;
}

function ActionResult({ state }: { state: unknown }) {
  useActionToast(state);
  return null;
}

describe("Toaster", () => {
  beforeEach(() => vi.useFakeTimers({ shouldAdvanceTime: true }));
  afterEach(() => vi.useRealTimers());

  it("announces success politely and errors at once, without moving focus", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    const { rerender } = render(
      <Toaster>
        <ShowButton toast={{ kind: "success", text: "Saved." }} />
      </Toaster>,
    );
    const button = screen.getByRole("button", { name: "Show" });
    await user.click(button);
    expect(screen.getByRole("status")).toHaveTextContent("Saved.");
    expect(screen.getByRole("alert")).toBeEmptyDOMElement();
    expect(button).toHaveFocus();

    rerender(
      <Toaster>
        <ShowButton toast={{ kind: "error", text: "Wrong password." }} />
      </Toaster>,
    );
    await user.click(screen.getByRole("button", { name: "Show" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Wrong password.");
    expect(screen.getByRole("region", { name: "Messages" })).toHaveTextContent("Wrong password.");
  });

  it("dismisses after its time, pauses while hovered, and closes by button or Escape", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(
      <Toaster>
        <ShowButton toast={{ kind: "success", text: "Saved." }} />
      </Toaster>,
    );
    const region = screen.getByRole("region", { name: "Messages" });
    await user.click(screen.getByRole("button", { name: "Show" }));
    act(() => vi.advanceTimersByTime(4000));
    expect(region).toHaveTextContent("Saved.");
    act(() => vi.advanceTimersByTime(1100));
    expect(region).not.toHaveTextContent("Saved.");

    await user.click(screen.getByRole("button", { name: "Show" }));
    await user.hover(screen.getByText("Saved.", { selector: "li p" }));
    act(() => vi.advanceTimersByTime(10_000));
    expect(region).toHaveTextContent("Saved.");
    await user.click(screen.getByRole("button", { name: "Close message" }));
    expect(region).not.toHaveTextContent("Saved.");

    await user.click(screen.getByRole("button", { name: "Show" }));
    await user.tab();
    await user.keyboard("{Escape}");
    expect(region).not.toHaveTextContent("Saved.");
  });

  it("keeps errors for 8 seconds and shows at most three", async () => {
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    render(
      <Toaster>
        <ShowButton toast={{ kind: "error", text: "Couldn't save." }} />
      </Toaster>,
    );
    const button = screen.getByRole("button", { name: "Show" });
    for (let i = 0; i < 4; i++) await user.click(button);
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    act(() => vi.advanceTimersByTime(6000));
    expect(screen.getAllByRole("listitem")).toHaveLength(3);
    act(() => vi.advanceTimersByTime(2500));
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
  });

  it("speaks Amharic for an Amharic reader", () => {
    render(
      <LocaleProvider locale="am">
        <Toaster>{null}</Toaster>
      </LocaleProvider>,
    );
    expect(screen.getByRole("region", { name: "መልዕክቶች" })).toBeInTheDocument();
  });
});

describe("useActionToast", () => {
  it("shows each new result once, never the form's first state", () => {
    const { rerender } = render(
      <Toaster>
        <ActionResult state={null} />
      </Toaster>,
    );
    expect(screen.queryAllByRole("listitem")).toHaveLength(0);
    const taken = { error: "That group name is taken." };
    rerender(
      <Toaster>
        <ActionResult state={taken} />
      </Toaster>,
    );
    rerender(
      <Toaster>
        <ActionResult state={taken} />
      </Toaster>,
    );
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByRole("alert")).toHaveTextContent("That group name is taken.");
    rerender(
      <Toaster>
        <ActionResult state={{ error: "That group name is taken." }} />
      </Toaster>,
    );
    expect(screen.getAllByRole("listitem")).toHaveLength(2);
  });

  it("shows a result that lands as the form changes shape, and only once", () => {
    // A form that worked often swaps to another branch in the same render, which mounts the
    // toast part afresh: the result must still show, and must not show again on the next swap.
    const saved = { notice: "Payment recorded." };
    const { rerender } = render(
      <Toaster>
        <div>
          <ActionResult state={null} />
        </div>
      </Toaster>,
    );
    rerender(
      <Toaster>
        <section>
          <ActionResult state={saved} />
        </section>
      </Toaster>,
    );
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    rerender(
      <Toaster>
        <div>
          <ActionResult state={saved} />
        </div>
      </Toaster>,
    );
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
  });
});

describe("UrlToast", () => {
  it("shows the message once and takes its parameter out of the address", () => {
    window.history.replaceState(null, "", "/admin/refunds?notice=refunded&page=2");
    render(
      <Toaster>
        <UrlToast kind="success" text="Refunded." param="notice" />
      </Toaster>,
    );
    expect(screen.getByRole("status")).toHaveTextContent("Refunded.");
    expect(window.location.pathname + window.location.search).toBe("/admin/refunds?page=2");
  });

  it("shows the message again when the same action lands on the same screen", () => {
    window.history.replaceState(null, "", "/admin/payouts?notice=released");
    const page = (
      <Toaster>
        <UrlToast kind="success" text="Released." param="notice" />
      </Toaster>
    );
    const { rerender } = render(page);
    window.history.replaceState(null, "", "/admin/payouts?notice=released");
    rerender(
      <Toaster>
        <UrlToast kind="success" text="Released." param="notice" />
      </Toaster>,
    );
    expect(screen.getAllByText("Released.", { selector: "li *" })).toHaveLength(2);
  });

  it("stays quiet when its parameter is already gone", () => {
    window.history.replaceState(null, "", "/admin/payouts");
    render(
      <Toaster>
        <UrlToast kind="success" text="Released." param="notice" />
      </Toaster>,
    );
    expect(screen.queryByText("Released.", { selector: "li *" })).toBeNull();
  });
});
