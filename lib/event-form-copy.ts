/** Words on the "Host an event" form, in one place so they can be translated later. */
export const EVENT_FORM_COPY = {
  metaTitle: "Host an event · Meda",
  title: "Host an event",
  intro: "Set the time, place, price and spots. Players can find and book it as soon as you publish.",
  group: {
    legend: (name: string) => `A game for ${name}`,
    intro: (name: string) => `Members of ${name} hear about it as soon as you publish.`,
    membersOnly: "Only group members can book",
    membersOnlyHint: "Leave this off to let anyone find and book it too.",
    notOrganizer: "Only the group's organizers can schedule its games.",
  },
  fields: {
    title: { label: "Name", hint: "What players will see, such as “Friday night 5-a-side”." },
    kind: { label: "Format", placeholder: "Choose a format" },
    venue: { label: "Venue", hint: "The pitch, gym or hall." },
    area: { label: "Area", hint: "The neighbourhood, such as Bole or Kazanchis." },
    location: { label: "Pin on the map", hint: "Tap the map where the venue is, or use your location." },
    date: { label: "Date" },
    time: { label: "Start time (EAT)" },
    durationMinutes: { label: "Length" },
    priceEtb: { label: "Price per spot (ETB)", hint: "Leave at 0 for a free event." },
    capacity: { label: "Spots", hint: "How many people can book." },
  },
  duration: (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    if (hours === 0) return `${rest} minutes`;
    const h = hours === 1 ? "1 hour" : `${hours} hours`;
    return rest === 0 ? h : `${h} ${rest} min`;
  },
  useMyLocation: "Use my location",
  locating: "Finding you…",
  locationFailed: "We couldn't get your location. Tap the map instead.",
  pinned: (latitude: number, longitude: number) => `Pinned at ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`,
  notPinned: "No pin yet",
  mapLabel: "Map: tap to place the venue's pin",
  coordinates: { toggle: "Enter coordinates instead", latitude: "Latitude", longitude: "Longitude" },
  submit: "Publish event",
  submitting: "Publishing…",
  errors: {
    titleRequired: "Give the event a name.",
    kindRequired: "Choose a format.",
    venueRequired: "Say where it happens.",
    areaRequired: "Add the area.",
    pinRequired: "Drop a pin on the map so players can find the venue.",
    dateRequired: "Pick a date.",
    timeRequired: "Pick a start time.",
    dateInvalid: "That date or time doesn't exist.",
    inThePast: "Pick a time at least 15 minutes from now.",
    durationRequired: "Choose how long it runs.",
    priceInvalid: "Enter a price in ETB, like 150 or 150.50.",
    priceTooHigh: (max: number) => `Keep the price under ${max.toLocaleString("en-US")} ETB.`,
    capacityRange: (min: number, max: number) => `Spots must be a whole number from ${min} to ${max}.`,
    belowBooked: (held: number) => `People already hold ${held} spots, so there must be at least ${held}.`,
    priceLocked: "People have already booked at this price, so it can't change.",
    tooLong: (max: number) => `Keep it under ${max} characters.`,
    summary: "Fix the highlighted fields and try again.",
  },
} as const;
