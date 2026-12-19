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
    { href: "#payments", label: "Payments" },
    { href: "#organizers", label: "Host an event" },
  ],
  signIn: { href: "/auth/sign-in", label: "Sign in" },
  /** The button that opens the section links on phones. */
  menu: "Menu",
  opening: {
    context:
      "Run clubs, yoga mornings, five-a-side, open mics and workshops across Ethiopia, listed with time, place and price, booked and paid for in one place.",
    /** What the heading says, read out in full; the page shows it with the board below. */
    title: "Find a group run, a yoga class, a game or a workshop. Book your spot.",
    /** The heading as shown: "Find a", then the board, then the second line. */
    titleLead: "Find a",
    titleEnd: "Book your spot.",
    /** Kinds the board flips through, in capitals because the board has no lower case. */
    board: ["GROUP RUN", "YOGA CLASS", "5-A-SIDE", "OPEN MIC", "HIKE", "WORKSHOP"],
    primaryAction: { href: "#schedule", label: "See what's on" },
    secondaryAction: { href: "#organizers", label: "Host an event" },
    nextLabel: "Next:",
    laterLabel: "Later this week",
    sampleNote: "Sample listings. Meda is still being built.",
  },
  kinds: {
    heading: "Every kind of event",
    body: "Whatever brings people together on a set day, at a set place: a weekly run, a class, a game, a gig or a talk. Pick a kind to see what's coming up.",
    /** Read out for each category link. */
    linkLabel: (category: string) => `${category} events`,
  },
  schedule: {
    heading: "This week",
    note: "Sample listings. Times in East Africa Time (EAT).",
    allDays: "All days",
    soldOut: "Full",
    spotsLeft: (n: number) => `${n} ${n === 1 ? "spot" : "spots"} left`,
  },
  detail: {
    caption:
      "Every listing opens into the day: when to arrive, how to get there and what booking means.",
    rows: {
      type: "Type",
      when: "When",
      where: "Where",
      price: "Price",
      spots: "Spots",
      arrive: "Arrive",
      bring: "Bring",
    },
    arrive: "10 minutes before the start, to find a spot on the grass.",
    bring: "A mat or a towel, and water.",
    perSpot: "per spot",
    spotsOf: (left: number, total: number) => `${left} of ${total} left`,
  },
  roles: {
    heading: "For guests and for hosts",
    players: {
      title: "Guests",
      items: [
        "Browse by day or by kind of event, as a list or on a map near you.",
        "Reserve a free spot, or buy a ticket.",
        "Pay in birr with Chapa.",
      ],
    },
    organizers: {
      title: "Hosts",
      items: [
        "Create an event with its time, place, price and number of spots.",
        "People book and pay inside Meda.",
        "Spots can't be oversold: the last one goes to one person.",
      ],
    },
  },
  payments: {
    heading: "Paying for a spot",
    body: "Payments go through Chapa, an Ethiopian payment gateway. A spot counts as paid only after Meda confirms the payment with Chapa, not when the payment page closes. Prices are in birr (ETB).",
  },
  reserve: {
    heading: "Book a spot",
    spotsLabel: "Spots",
    decrease: "One spot fewer",
    increase: "One spot more",
    total: "Total",
    action: "Booking opens soon",
    note: "This is a preview. Nothing is booked or charged yet.",
  },
  host: {
    heading: "Running something? Fill it.",
    body: "List your run, class, game, gig or talk with a time, place, price and spot count. People find it by day, by kind or on the map.",
    action: { href: "/events/new", label: "Host an event" },
    note: "Free to list. Sign in to publish.",
    previewLabel: "Your listing",
    previewFields: ["Name", "Day and time", "Place", "Spots", "Price in ETB"],
  },
} as const;
