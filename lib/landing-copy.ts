/**
 * Landing page words in one place, so they can be translated to Amharic later
 * without hunting through components.
 */
export const LANDING_COPY = {
  meta: {
    title: "Meda: find a match, book your spot",
    description:
      "Meda lists football games and other events in Ethiopia. Find one by day or on a map, book a spot and pay with Chapa.",
  },
  brand: "Meda",
  nav: [
    { href: "#schedule", label: "Schedule" },
    { href: "#players", label: "How it works" },
    { href: "#payments", label: "Payments" },
    { href: "#organizers", label: "Host an event" },
    { href: "/auth/sign-in", label: "Sign in" },
  ],
  opening: {
    context:
      "Football games and other events across Ethiopia, listed with time, place and price, booked and paid for in one place.",
    title: "Find a match. Book your spot.",
    primaryAction: { href: "#schedule", label: "Find a match" },
    secondaryAction: { href: "#organizers", label: "Host an event" },
    nextLabel: "Next:",
    laterLabel: "Later this week",
    sampleNote: "Sample listings. Meda is still being built.",
  },
  scene: {
    caption:
      "Pickup games, league matches, tournaments and training sessions. Football first, then every kind of event.",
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
    arrive: "15 minutes before kick-off. Teams are picked at the pitch.",
    bring: "Boots or turf shoes, water, a light and a dark shirt.",
    perSpot: "per spot",
    spotsOf: (left: number, total: number) => `${left} of ${total} left`,
  },
  roles: {
    heading: "For players and for organizers",
    players: {
      title: "Players",
      items: [
        "Browse by day as a list, or on a map near you.",
        "Reserve a spot, or buy a ticket for a match.",
        "Pay in birr with Chapa.",
      ],
    },
    organizers: {
      title: "Organizers",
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
    heading: "Have a pitch booked? Fill it.",
    body: "List your game, league or tournament with a time, place, price and spot count. Players find it by day or on the map.",
    action: { href: "#schedule", label: "See how listings look" },
    note: "Organizer accounts open soon.",
    previewLabel: "Your listing",
    previewFields: ["Name", "Day and time", "Place", "Spots", "Price in ETB"],
  },
  footer: {
    line: "Meda. Events in Ethiopia.",
    time: "Times shown in East Africa Time (UTC+3).",
  },
} as const;
