import { groupMembers, groups as groupsTable } from "@/lib/db/schema";
import { PEOPLE, type PersonKey } from "@/lib/db/seeds/people";
import { daysFrom, isSeeded, seedId, type SeedArea } from "@/lib/db/seeds/shared";
import type { GroupKind } from "@/lib/groups/rules";

type SeedGroup = { id: string; name: string; kind: GroupKind; area: string; organizer: PersonKey; members: readonly PersonKey[]; verified: boolean };

export const GROUPS = {
  runners: { id: seedId("group:runners"), name: "Entoto Sunrise Runners (test)", kind: "club", area: "Gullele", organizer: "selam", members: ["yonas", "liya", "abel"], verified: true },
  football: { id: seedId("group:football"), name: "Bole Thursday Pickup (test)", kind: "pickup", area: "Bole", organizer: "hanna", members: ["yonas", "abel", "marta"], verified: false },
  volleyball: { id: seedId("group:volleyball"), name: "Kazanchis Volleyball (test)", kind: "team", area: "", organizer: "liya", members: ["marta"], verified: false },
} as const satisfies Record<string, SeedGroup>;

export type GroupKey = keyof typeof GROUPS;

export const groups: SeedArea = {
  name: "groups",
  async clear(db) {
    // Their members go with them.
    await db.delete(groupsTable).where(isSeeded(groupsTable.id));
  },
  async fill(db, now) {
    for (const { id, name, kind, area, organizer, members, verified } of Object.values(GROUPS)) {
      await db.insert(groupsTable).values({
        id,
        name,
        kind,
        area,
        createdBy: PEOPLE[organizer].id,
        createdAt: daysFrom(now, -60),
        ...(verified ? { verifiedAt: daysFrom(now, -30), verifiedBy: PEOPLE.admin.id } : {}),
      });
      await db.insert(groupMembers).values([
        { groupId: id, userId: PEOPLE[organizer].id, role: "organizer" as const, joinedAt: daysFrom(now, -60) },
        ...members.map((member, index) => ({ groupId: id, userId: PEOPLE[member].id, role: "member" as const, joinedAt: daysFrom(now, -50 + index) })),
      ]);
    }
  },
};
