import { screen, within } from "@testing-library/react";
import { renderWithToaster, findToast } from "@/tests/support/test-toasts";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { DASHBOARD_COPY } from "@/lib/dashboard-copy";
import { LocaleProvider } from "@/lib/i18n/locale-context";

// The Server Action is faked at its module; nothing here signs anyone out.
const signOutAction = vi.hoisted(() => vi.fn());
vi.mock("@/app/auth/actions", () => ({ signOutAction }));

const { UserMenu } = await import("@/app/(app)/_components/user-menu");

const user = { name: "Abebe Bikila", email: "abebe@example.com" };
const { header, menu } = DASHBOARD_COPY.en;

function openButton() {
  return screen.getByRole("button", { name: header.openMenu });
}

beforeEach(() => {
  signOutAction.mockReset();
});

describe("UserMenu", () => {
  it("shows initials until the person has a profile picture", () => {
    renderWithToaster(<UserMenu user={user} />);
    expect(openButton()).toHaveTextContent("AB");
    expect(openButton()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("navigation", { name: header.menuLabel })).not.toBeInTheDocument();
  });

  it("shows the profile picture when there is one", () => {
    const { container } = renderWithToaster(<UserMenu user={{ ...user, image: "https://images.example.com/abebe.jpg" }} />);
    expect(container.querySelector("img")).toHaveAttribute("src", "https://images.example.com/abebe.jpg");
    expect(openButton()).not.toHaveTextContent("AB");
  });

  it("opens to the account links, each pointing at its page", async () => {
    renderWithToaster(<UserMenu user={user} />);
    await userEvent.click(openButton());

    expect(screen.getByRole("button", { name: header.closeMenu })).toHaveAttribute("aria-expanded", "true");
    const nav = screen.getByRole("navigation", { name: header.menuLabel });
    const links = within(nav).getAllByRole("link");
    expect(links.map((link) => [link.textContent, link.getAttribute("href")])).toEqual([
      [menu.hostEvent, "/events/new"],
      [menu.myEvents, "/my-events"],
      [menu.myGroups, "/my-groups"],
      [menu.profile, "/profile"],
      [menu.settings, "/settings"],
    ]);
    expect(screen.getByText("abebe@example.com")).toBeVisible();
    expect(screen.getByRole("button", { name: menu.signOut })).toBeVisible();
  });

  it("leads a partner account only to its workspace (MED-18)", async () => {
    renderWithToaster(<UserMenu user={user} isPartner />);
    await userEvent.click(openButton());
    const nav = screen.getByRole("navigation", { name: header.menuLabel });
    expect(within(nav).getAllByRole("link").every((link) => link.getAttribute("href")?.startsWith("/partner"))).toBe(true);
  });

  it("adds the admin page for admins only (issue #80)", async () => {
    renderWithToaster(<UserMenu user={user} isAdmin />);
    await userEvent.click(openButton());
    const nav = screen.getByRole("navigation", { name: header.menuLabel });
    expect(within(nav).getByRole("link", { name: menu.admin })).toHaveAttribute("href", "/admin");
  });

  it("closes on Escape and gives focus back to the button", async () => {
    renderWithToaster(<UserMenu user={user} />);
    await userEvent.click(openButton());
    await userEvent.keyboard("{Escape}");

    expect(openButton()).toHaveAttribute("aria-expanded", "false");
    expect(openButton()).toHaveFocus();
  });

  it("closes on a click outside, and stays open on a click inside", async () => {
    renderWithToaster(
      <>
        <UserMenu user={user} />
        <p>Elsewhere</p>
      </>,
    );
    await userEvent.click(openButton());
    await userEvent.click(screen.getByText("abebe@example.com"));
    expect(screen.getByRole("button", { name: header.closeMenu })).toBeInTheDocument();

    await userEvent.click(screen.getByText("Elsewhere"));
    expect(openButton()).toHaveAttribute("aria-expanded", "false");
  });

  it("closes when a link is followed", async () => {
    renderWithToaster(<UserMenu user={user} />);
    await userEvent.click(openButton());
    await userEvent.click(screen.getByRole("link", { name: menu.settings }));

    expect(openButton()).toHaveAttribute("aria-expanded", "false");
  });

  it("logs out through the sign-out action and shows its error if it fails", async () => {
    signOutAction.mockResolvedValue({ error: "We couldn't sign you out." });
    renderWithToaster(<UserMenu user={user} />);
    await userEvent.click(openButton());
    await userEvent.click(screen.getByRole("button", { name: menu.signOut }));

    expect(signOutAction).toHaveBeenCalledTimes(1);
    expect(await findToast("We couldn't sign you out.")).toBeInTheDocument();
  });

  it("speaks the reader's language from the page's locale", async () => {
    const am = DASHBOARD_COPY.am;
    renderWithToaster(
      <LocaleProvider locale="am">
        <UserMenu user={user} />
      </LocaleProvider>,
    );
    await userEvent.click(screen.getByRole("button", { name: am.header.openMenu }));
    const nav = screen.getByRole("navigation", { name: am.header.menuLabel });
    expect(within(nav).getByRole("link", { name: am.menu.settings })).toHaveAttribute("href", "/settings");
    expect(screen.getByRole("button", { name: am.menu.signOut })).toBeInTheDocument();
  });
});
