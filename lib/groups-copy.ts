import type { GroupKind, GroupRole } from "@/lib/groups/rules";

/** Words on the groups pages, in one place so they can be translated later. */
export const GROUPS_COPY = {
  metaTitle: "Your groups · Meda",
  title: "Your groups",
  intro: "Teams, clubs and regular games you play or organize with.",
  listLabel: "Your groups",
  loading: "Loading your groups",
  kinds: {
    team: { label: "Team", hint: "Plays together under one name" },
    pickup: { label: "Regular game", hint: "An open game that meets again and again" },
    club: { label: "Club", hint: "Runs several teams or activities" },
  } satisfies Record<GroupKind, { label: string; hint: string }>,
  roles: { organizer: "You organize this group", member: "Member" } satisfies Record<GroupRole, string>,
  members: (count: number) => (count === 1 ? "1 member" : `${count} members`),
  empty: {
    title: "You're not in a group yet",
    body: "A group is the people you play with again and again: your team, your club, or the Tuesday night game. Start one below and you'll organize it. To join someone else's, ask its organizer to add you.",
  },
  pastEnd: {
    title: (page: number) => `Nothing on page ${page}`,
    body: "Your list of groups is shorter than that now.",
    firstPage: "Back to the first page",
  },
  form: {
    title: "Start a group",
    name: "Group name",
    namePlaceholder: "Bole Tuesday futsal",
    kind: "What kind of group is it?",
    area: "Where do you usually play? (optional)",
    areaPlaceholder: "Bole",
    submit: "Start the group",
    submitting: "Starting…",
    errors: {
      nameRequired: "Give the group a name.",
      nameTooLong: "Keep the name to 60 characters or fewer.",
      kindRequired: "Choose what kind of group it is.",
      areaTooLong: "Keep the area to 60 characters or fewer.",
    },
  },
  detail: {
    metaTitle: "Group · Meda",
    back: "All your groups",
    playsIn: (area: string) => `Plays in ${area}`,
    loading: "Loading the group",
    comingSoon: "Group games, the member list and invitations are on their way.",
  },
  error: {
    title: "Your groups didn't load",
    body: "Something went wrong on our side and we've been told about it. Try again in a moment.",
    retry: "Try again",
  },
} as const;
