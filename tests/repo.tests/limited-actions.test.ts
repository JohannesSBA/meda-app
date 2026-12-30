// @vitest-environment node
import { describe, expect, it } from "vitest";
import { readActions } from "@/tests/support/test-actions";

/** Calls that count a try themselves (lib/limits/service.ts, or a helper that asks it first). */
const LIMITED = /\b(checkLimit|countSignedOutTry|refusedByLimit|goToCheckout|sendCode|confirmPassword|confirmRecentPassword|changeAccountPassword|passSecondStep|startSecondStep|confirmSecondStep|turnOffSecondStep|renewBackupCodes|bookPitchFromForm|addEventFromForm)\(/;

/** Why each of these has no limit. "MED-n" is the Linear issue that gives it one. */
const UNLIMITED: [reason: string, names: string[]][] = [
  ["only sets a cookie or ends the visitor's own session or view", ["setLocaleAction", "setCityAction", "askSecondStepLaterAction", "signOutAction", "stopViewingAsAction"]],
  ["refuses anyone but an admin", ["app/(app)/admin/", "app/api/admin/"]],
  ["needs a signature or the scheduler's secret, and refusing one would lose a payment or a job", ["app/api/payments/chapa/webhook/", "app/api/cron/"]],
  ["changes only the person's own rows or their partner's one setup row, and doing it again changes nothing more", ["markNotificationReadAction", "markAllNotificationsReadAction", "acceptHostTermsAction", "signOutDevicesAction", "removeProfilePictureAction", "updateNameAction", "saveOffersAction", "leaveSetupStepAction", "putOffSetupAction", "savePlaceStepAction", "hideSetupListAction", "showSetupListAction"]],
  ["works once for each member, guest, invite, picture or event they already run", ["removeMemberAction", "promoteMemberAction", "leaveGroupAction", "deleteGroupAction", "resetInviteAction", "editGroupAction", "removePictureAction", "makeCoverAction", "cancelEventAction", "editEventAction", "withdrawInviteAction", "removeStaffAction", "signOutStaffAction", "changeRoleAction", "editGuestAction", "eraseGuestAction", "changeSpotsAction", "markPaidAction", "undoPaidAction", "saveNoteAction", "changePitchBookingAction", "cancelPitchBookingAction", "removeMoneyAction", "app/(app)/events/[eventId]/actions.ts cancelBookingAction", "app/(partner)/partner/events/[eventId]/actions.ts cancelBookingAction"]],
  ["a partner has 20 pitches at most, retired ones too, and changes only its own", ["app/(partner)/partner/settings/space-actions.ts", "app/(partner)/partner/settings/setup-actions.ts", "app/(setup)/partner/setup/pitch-actions.ts"]],
  ["runs the Settings action, which has its own limit or reason", ["app/(setup)/partner/setup/team-actions.ts"]],
  ["needs a one-time code made for that person's email", ["acceptPartnerInviteAction"]],
  ["one report per person and event", ["reportEventAction"]],
  ["is limited by address in proxy.ts (publicLimitFor)", ["app/api/events/", "app/api/people/", "app/api/payments/chapa/callback/"]],
  ["serves pictures, dozens to a page, which browsers and caches keep", ["app/api/pictures/", "app/api/profile-pictures/"]],
  ["answers only signed-in people, with settings kept in memory", ["app/api/feature-flags/"]],
];

const label = ({ file, name }: { file: string; name: string }) => `${file} ${name}`;
const covers = (entry: string, action: { file: string; name: string }) => (entry.includes("/") ? label(action).startsWith(entry) : action.name === entry);

describe("limits on every action and route (MED-39)", () => {
  const all = [...readActions("actions"), ...readActions("routes")];
  const unlimited = all.filter(({ source }) => !LIMITED.test(source));
  const entries = UNLIMITED.flatMap(([, names]) => names);

  it("finds the actions and routes", () => {
    expect(all.map(label)).toEqual(expect.arrayContaining(["app/auth/actions.ts signInAction", "app/api/events/search/route.ts GET"]));
    expect(all.length - unlimited.length).toBeGreaterThanOrEqual(6);
  });

  it("are there, or a reason above says why not", () => {
    expect(unlimited.filter((action) => !entries.some((entry) => covers(entry, action))).map(label)).toEqual([]);
  });

  it("leave no reason behind for something that is gone or now has a limit", () => {
    expect(entries.filter((entry) => !unlimited.some((action) => covers(entry, action)))).toEqual([]);
  });
});
