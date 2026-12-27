import { may, type Access, type Permission, type StaffRole } from "@/lib/organizations/rules";
import { rentsPitches, type Setup } from "@/lib/organizations/setup-rules";
import { newMoneyPath, PARTNER_ROUTES } from "@/lib/routes";

/** What someone new on a partner's staff sees first (MED-82): the few things their role does most. Pure. */

export const STAFF_TASKS = ["book-pitch", "add-event", "find-guest", "check-in", "write-expense", "see-reports", "download-numbers"] as const;
export type StaffTask = (typeof STAFF_TASKS)[number];

/** Where each task starts, and the permission that screen asks for. */
export const STAFF_TASK_LINKS: Record<StaffTask, { href: string; needs: Permission; /** Refused while the partner is paused. */ stopsWhenPaused?: true }> = {
  "book-pitch": { href: PARTNER_ROUTES.newBooking, needs: "takeBookings", stopsWhenPaused: true },
  "add-event": { href: PARTNER_ROUTES.newEvent, needs: "runEvents", stopsWhenPaused: true },
  "find-guest": { href: PARTNER_ROUTES.guests, needs: "takeBookings" },
  "check-in": { href: PARTNER_ROUTES.events, needs: "takeBookings" },
  "write-expense": { href: newMoneyPath("expense"), needs: "recordMoney" },
  "see-reports": { href: PARTNER_ROUTES.reports, needs: "seeReports" },
  "download-numbers": { href: PARTNER_ROUTES.reports, needs: "seeReports" },
};

const MOST_DONE: Record<StaffRole, readonly StaffTask[]> = {
  manager: ["book-pitch", "add-event", "write-expense"],
  receptionist: ["book-pitch", "find-guest", "check-in"],
  accountant: ["see-reports", "write-expense", "download-numbers"],
};

export type StaffWelcome = { tasks: StaffTask[]; /** What only the owner can add, without which no pitch can be booked. */ missing: ("pitches" | "place")[] };

export function staffWelcome({ role, seesReports }: Access & { role: StaffRole }, { offers, done }: Pick<Setup, "offers" | "done">, isPaused: boolean): StaffWelcome {
  const rents = rentsPitches({ offers, done });
  const missing = (["pitches", "place"] as const).filter((step) => !done.includes(step));
  const canBook = rents && missing.length === 0;
  const tasks = MOST_DONE[role].filter((task) => {
    const { needs, stopsWhenPaused } = STAFF_TASK_LINKS[task];
    return may({ role, seesReports }, needs) && !(isPaused && stopsWhenPaused) && (task !== "book-pitch" || canBook);
  });
  return { tasks, missing: rents && MOST_DONE[role].includes("book-pitch") ? missing : [] };
}

/** The screen someone works from: the calendar, or the reports for those without one. */
export function firstScreen(access: Access): "calendar" | "reports" {
  return may(access, "takeBookings") ? "calendar" : "reports";
}
