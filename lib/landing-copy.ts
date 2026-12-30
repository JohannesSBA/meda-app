/**
 * Landing page words in one place, so they can be translated to Amharic later
 * without hunting through components.
 */
export const LANDING_COPY = {
  meta: {
    title: "Meda: find something on, book your spot",
    description:
      "Meda lists run clubs, fitness classes, football, concerts, talks and other events in Ethiopia. Find one by day, by kind or on a map, book a spot and pay with Chapa.",
  },
  brand: "Meda",
  nav: [
    { href: "#schedule", label: "Schedule" },
    { href: "#kinds", label: "Kinds of event" },
    { href: "#guests", label: "How it works" },
    { href: "#organizers", label: "Host an event" },
  ],
  signIn: { href: "/auth/sign-in", label: "Sign in" },
  /** The button that opens the section links on phones. */
  menu: "Menu",
  opening: {
    context: "Runs, yoga mornings, five-a-side, open mics and workshops across Ethiopia. Come with friends, or come and make some.",
    /** What the heading says, read out in full; the page shows it with the board below. */
    title: "Find a group run, a yoga class, a game or a workshop. Book your spot.",
    /** The heading as shown: "Find a", then the board, then the second line. */
    titleLead: "Find a",
    titleEnd: "Book your spot.",
    /** Kinds the board flips through, in capitals because the board has no lower case. */
    board: ["GROUP RUN", "YOGA CLASS", "5-A-SIDE", "OPEN MIC", "HIKE", "WORKSHOP"],
    primaryAction: { href: "/events", label: "See what's on" },
    secondaryAction: { href: "#organizers", label: "Host an event" },
  },
  schedule: {
    heading: "A week on Meda",
    note: "These are examples. Times in East Africa Time (EAT).",
    all: "See all events",
    soldOut: "Full",
    going: (n: number) => `${n} going`,
  },
  kinds: {
    heading: "What are you into?",
    /** Read out for each category link. */
    linkLabel: (category: string) => `${category} events`,
  },
  steps: {
    heading: "How it works",
    items: [
      { title: "Find something you like", body: "Look by day, by kind of event or on a map near you." },
      { title: "Book your spot", body: "Reserve a free spot, or pay in birr with Chapa. Each spot goes to one person." },
      { title: "Show up and meet people", body: "Show the ticket on your phone at the door, and say hello." },
    ],
    payments: "Payments go through Chapa, an Ethiopian payment gateway. A spot counts as paid once Meda has confirmed the payment with Chapa.",
  },
  host: {
    heading: "Bring people together",
    body: "A run, a class, a game, a gig or a talk. Say when, where and how many can come, and people book on Meda. Listing is free.",
    action: { href: "/events/new", label: "Host an event" },
  },
} as const;
