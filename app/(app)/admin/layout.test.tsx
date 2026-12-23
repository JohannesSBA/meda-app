// @vitest-environment node
import { isValidElement, type ReactElement, type ReactNode } from "react";
import { beforeEach, expect, it, vi } from "vitest";

const access = vi.hoisted(() => ({ isAdmin: vi.fn(), isAdminAccount: vi.fn() }));
vi.mock("@/lib/admin/access", () => access);
const getSignedInSession = vi.hoisted(() => vi.fn());
vi.mock("@/lib/auth/server", () => ({ getSignedInSession, SECOND_STEP_SETUP_PATH: "/auth/second-step/set-up" }));

const { default: AdminLayout } = await import("@/app/(app)/admin/layout");

/** Runs the check the layout puts around the page. */
function check(): Promise<ReactNode> {
  const { children } = (AdminLayout({ children: "the page", params: Promise.resolve({}) }) as ReactElement<{ children: ReactNode }>).props;
  if (!isValidElement<{ children: ReactNode }>(children)) throw new Error("Expected the check");
  return (children.type as (props: { children: ReactNode }) => Promise<ReactNode>)(children.props);
}
const toSetUp = { digest: expect.stringContaining(";/auth/second-step/set-up;") };

beforeEach(() => {
  getSignedInSession.mockResolvedValue({ user: { id: "a1" }, impersonatedBy: null });
  access.isAdminAccount.mockResolvedValue(true);
  access.isAdmin.mockResolvedValue(false);
});

it("sends an admin without the second step to set it up (MED-44)", async () => {
  await expect(check()).rejects.toMatchObject(toSetUp);
});

it("lets everyone else through to the page's own check", async () => {
  access.isAdmin.mockResolvedValue(true);
  expect(await check()).toBe("the page");
  access.isAdmin.mockResolvedValue(false);
  access.isAdminAccount.mockResolvedValue(false);
  expect(await check()).toBe("the page");
  getSignedInSession.mockResolvedValue(null);
  expect(await check()).toBe("the page");
});
