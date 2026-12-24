import type { EventPayment } from "@/lib/events/payment";
import type { EventVisibility } from "@/lib/events/visibility";
import { defineCopies } from "@/lib/i18n/copy";

/** Words on the "Host an event" form, in one place so they can be translated later. */
const event_form_copy_en = {
  metaTitle: "Host an event · Meda",
  title: "Host an event",
  intro: "Set the time, place, price and spots. People can find and book it as soon as you publish.",
  group: {
    legend: (name: string) => `An event for ${name}`,
    intro: (name: string) => `Members of ${name} hear about it as soon as you publish.`,
    membersOnly: "Only group members can book",
    membersOnlyHint: "Leave this off to let anyone find and book it too.",
    notOrganizer: "Only the group's organizers can schedule its events.",
  },
  fields: {
    title: { label: "Name", hint: "What people will see, such as “Saturday morning run” or “Friday night 5-a-side”." },
    kind: { label: "Type", placeholder: "Choose a type" },
    venue: { label: "Venue", hint: "The pitch, park, studio or hall." },
    spaceId: { label: "Pitch or room", none: "Not on one", hint: "Only your team sees this. Meda refuses a second event on it at the same time." },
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
  visibility: {
    legend: "Who can see it",
    options: {
      private: { label: "Private", hint: "Only you and your team. Guests who already booked can still open it." },
      link: { label: "Link only", hint: "Anyone you send the link to can open and book it. Meda doesn't list it." },
      public: { label: "Public", hint: "Anyone can find and book it on Meda." },
    } satisfies Record<EventVisibility, { label: string; hint: string }>,
  },
  payment: {
    legend: "How guests pay",
    options: {
      direct: { label: "They pay you directly", hint: "By cash, bank transfer or mobile money. You mark who has paid. Meda takes no fee, and can't hold or refund this money." },
      online: { label: "Online on Meda", hint: "Guests pay with Chapa when they book. Meda takes its fee and handles refunds." },
    } satisfies Record<EventPayment, { label: string; hint: string }>,
  },
  spots: (count: number) => `${count} spots`,
  submit: "Publish event",
  submitting: "Publishing…",
  errors: {
    titleRequired: "Give the event a name.",
    kindRequired: "Choose a type.",
    venueRequired: "Say where it happens.",
    areaRequired: "Add the area.",
    pinRequired: "Drop a pin on the map so people can find the venue.",
    dateRequired: "Pick a date.",
    timeRequired: "Pick a start time.",
    dateInvalid: "That date or time doesn't exist.",
    inThePast: "Pick a time at least 15 minutes from now.",
    durationRequired: "Choose how long it runs.",
    priceInvalid: "Enter a price in ETB, like 150 or 150.50.",
    priceTooHigh: (max: number) => `Keep the price under ${max.toLocaleString("en-US")} ETB.`,
    capacityRange: (min: number, max: number) => `Spots must be a whole number from ${min} to ${max}.`,
    spaceTaken: (name: string, when: string, title: string) => `${name} is taken by ${title}: ${when}. Pick another time or place.`,
    spaceClosed: (name: string, until: string, reason: string) => `${name} is closed until ${until}: ${reason}. Pick another time or place.`,
    spaceGone: "That pitch or room is no longer in use. Pick another one.",
    belowBooked: (held: number) => `People already hold ${held} spots, so there must be at least ${held}.`,
    priceLocked: "People have already booked at this price, so it can't change.",
    paymentLocked: "People have already booked, paid or gone to pay, so how they pay can't change.",
    directPartnersOnly: "Only partner accounts can take payment directly.",
    tooLong: (max: number) => `Keep it under ${max} characters.`,
    needsHostTerms: "To sell tickets, accept Meda's host terms under Settings, Getting paid, then publish. Free events don't need them.",
    needsPayoutAccount: "To sell tickets, add the bank account you'll be paid into, under Settings, then publish. Free events don't need one.",
    payoutNameMismatch: "The name on your payout account doesn't match your name on Meda. Use your full name as your bank has it, in your profile or on the account.",
    needsOwner: "The owner has to accept the host terms and set up the bank account under Settings before you can charge. Free events work now.",
    overTicketCap: (left: number, cap: number) =>
      left > 0 ? `New hosts can sell up to ${cap} spots at a time. You have ${left} left, so lower the spots.` : `New hosts can sell up to ${cap} spots at a time, and yours are all on sale. The limit grows after each paid event that's paid out.`,
    overSalesCap: (left: string, cap: string) =>
      `New hosts can sell up to ${cap} at a time; ${left} is left. Lower the price or the spots. The limit grows after each paid event that's paid out.`,
    seriesOverCap: (dates: number, cap: string) =>
      `This puts ${dates} dates on sale at once, and they count together. New hosts can sell up to ${cap} at a time, with everything already on sale. Let guests pay you directly, end the series sooner, or ask Meda to approve your account.`,
    summary: "Fix the highlighted fields and try again.",
  },
} as const;

/** The same words in every language Meda speaks. The Amharic is a draft for a native speaker to check. */
export const EVENT_FORM_COPY = defineCopies(event_form_copy_en, {
  metaTitle: "ዝግጅት ያዘጋጁ · Meda",
  title: "ዝግጅት ያዘጋጁ",
  intro: "ሰዓቱን፣ ቦታውን፣ ዋጋውን እና የቦታዎችን ብዛት ያስገቡ። እንዳተሙት ሰዎች ማግኘትና ቦታ መያዝ ይችላሉ።",
  group: {
    legend: (name: string) => `ለ${name} የሚሆን ዝግጅት`,
    intro: (name: string) => `እንዳተሙት የ${name} አባላት ይነገራቸዋል።`,
    membersOnly: "ቦታ መያዝ የሚችሉት የቡድኑ አባላት ብቻ ናቸው",
    membersOnlyHint: "ማንም ሰው እንዲያገኘውና ቦታ እንዲይዝ ይህን ሳይመርጡ ይተዉት።",
    notOrganizer: "የቡድኑን ዝግጅቶች ማቀድ የሚችሉት አስተባባሪዎቹ ብቻ ናቸው።",
  },
  fields: {
    title: { label: "ስም", hint: "ሰዎች የሚያዩት፤ ለምሳሌ “የቅዳሜ ጠዋት ሩጫ” ወይም “የዓርብ ምሽት 5 ለ 5”።" },
    kind: { label: "ዓይነት", placeholder: "ዓይነት ይምረጡ" },
    venue: { label: "ቦታ", hint: "ሜዳው፣ መናፈሻው፣ ስቱዲዮው ወይም አዳራሹ።" },
    spaceId: { label: "ሜዳ ወይም ክፍል", none: "በአንዱም ላይ አይደለም", hint: "ይህን የሚያየው ቡድንዎ ብቻ ነው። Meda በተመሳሳይ ሰዓት ሌላ ዝግጅት እንዲያዝበት አይፈቅድም።" },
    area: { label: "አካባቢ", hint: "ሰፈሩ፤ ለምሳሌ ቦሌ ወይም ካዛንቺስ።" },
    location: { label: "በካርታ ላይ ምልክት", hint: "ቦታው ያለበትን ካርታ ላይ ይንኩ፤ ወይም አካባቢዎን ይጠቀሙ።" },
    date: { label: "ቀን" },
    time: { label: "የመጀመሪያ ሰዓት (EAT)" },
    durationMinutes: { label: "ርዝመት" },
    priceEtb: { label: "ዋጋ በአንድ ቦታ (ብር)", hint: "ለነጻ ዝግጅት 0 ላይ ይተዉት።" },
    capacity: { label: "ቦታዎች", hint: "ስንት ሰው ቦታ መያዝ ይችላል።" },
  },
  duration: (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    if (hours === 0) return `${rest} ደቂቃ`;
    const h = `${hours} ሰዓት`;
    return rest === 0 ? h : `${h} ${rest} ደቂቃ`;
  },
  useMyLocation: "አካባቢዬን ተጠቀም",
  locating: "እርስዎን በመፈለግ ላይ…",
  locationFailed: "አካባቢዎን ማግኘት አልቻልንም። በምትኩ ካርታውን ይንኩ።",
  pinned: (latitude: number, longitude: number) => `ምልክት የተደረገበት፦ ${latitude.toFixed(5)}, ${longitude.toFixed(5)}`,
  notPinned: "እስካሁን ምልክት የለም",
  mapLabel: "ካርታ፦ የቦታውን ምልክት ለማድረግ ይንኩ",
  coordinates: { toggle: "በምትኩ መጋጠሚያዎችን ያስገቡ", latitude: "ኬክሮስ", longitude: "ኬንትሮስ" },
  visibility: {
    legend: "ማን ማየት ይችላል",
    options: {
      private: { label: "የግል", hint: "እርስዎና ቡድንዎ ብቻ። አስቀድመው ቦታ የያዙ እንግዶች አሁንም መክፈት ይችላሉ።" },
      link: { label: "በሊንክ ብቻ", hint: "ሊንኩን የላኩለት ማንኛውም ሰው ከፍቶ ቦታ መያዝ ይችላል። Meda በዝርዝሩ ላይ አያሳየውም።" },
      public: { label: "ለሁሉም ክፍት", hint: "ማንኛውም ሰው በMeda ላይ አግኝቶ ቦታ መያዝ ይችላል።" },
    },
  },
  payment: {
    legend: "እንግዶች እንዴት ይከፍላሉ",
    options: {
      direct: { label: "በቀጥታ ለእርስዎ ይከፍላሉ", hint: "በጥሬ ገንዘብ፣ በባንክ ወይም በሞባይል ገንዘብ። የከፈለውን እርስዎ ይመዘግባሉ። Meda ክፍያ አይወስድም፤ ገንዘቡንም መያዝ ወይም መመለስ አይችልም።" },
      online: { label: "በMeda ላይ በመስመር", hint: "እንግዶች ቦታ ሲይዙ በቻፓ ይከፍላሉ። Meda የአገልግሎት ክፍያውን ይወስዳል፤ ገንዘብ መመለስንም ያስተናግዳል።" },
    },
  },
  spots: (count: number) => `${count} ቦታዎች`,
  submit: "ዝግጅቱን አትም",
  submitting: "በማተም ላይ…",
  errors: {
    titleRequired: "ለዝግጅቱ ስም ይስጡት።",
    kindRequired: "ዓይነት ይምረጡ።",
    venueRequired: "የት እንደሚካሄድ ይግለጹ።",
    areaRequired: "አካባቢውን ያስገቡ።",
    pinRequired: "ሰዎች ቦታውን እንዲያገኙ ካርታው ላይ ምልክት ያድርጉ።",
    dateRequired: "ቀን ይምረጡ።",
    timeRequired: "የመጀመሪያ ሰዓት ይምረጡ።",
    dateInvalid: "ያ ቀን ወይም ሰዓት የለም።",
    inThePast: "ከአሁን ቢያንስ 15 ደቂቃ በኋላ ያለ ሰዓት ይምረጡ።",
    durationRequired: "ምን ያህል እንደሚቆይ ይምረጡ።",
    priceInvalid: "ዋጋውን በብር ያስገቡ፤ ለምሳሌ 150 ወይም 150.50።",
    priceTooHigh: (max: number) => `ዋጋው ከ${max.toLocaleString("en-US")} ብር በታች መሆን አለበት።`,
    capacityRange: (min: number, max: number) => `የቦታዎች ብዛት ከ${min} እስከ ${max} ያለ ሙሉ ቁጥር መሆን አለበት።`,
    spaceTaken: (name: string, when: string, title: string) => `${name} በ${title} ተይዟል፦ ${when}። ሌላ ሰዓት ወይም ቦታ ይምረጡ።`,
    spaceClosed: (name: string, until: string, reason: string) => `${name} እስከ ${until} ዝግ ነው፦ ${reason}። ሌላ ሰዓት ወይም ቦታ ይምረጡ።`,
    spaceGone: "ያ ሜዳ ወይም ክፍል ከእንግዲህ አገልግሎት ላይ አይደለም። ሌላ ይምረጡ።",
    belowBooked: (held: number) => `ሰዎች አስቀድመው ${held} ቦታዎች ይዘዋል፤ ስለዚህ ቢያንስ ${held} መሆን አለበት።`,
    priceLocked: "ሰዎች በዚህ ዋጋ አስቀድመው ቦታ ይዘዋል፤ ስለዚህ ሊቀየር አይችልም።",
    paymentLocked: "ሰዎች አስቀድመው ቦታ ስለያዙ፣ ስለከፈሉ ወይም መክፈል ስለጀመሩ የክፍያው መንገድ ሊቀየር አይችልም።",
    directPartnersOnly: "ክፍያን በቀጥታ መቀበል የሚችሉት የአጋር መለያዎች ብቻ ናቸው።",
    tooLong: (max: number) => `ከ${max} ቁምፊዎች በታች ያድርጉት።`,
    needsHostTerms: "ትኬት ለመሸጥ በቅንብሮች ውስጥ «ክፍያ መቀበል» ስር የMedaን የአዘጋጅ ውሎች ይቀበሉ፣ ከዚያ ያትሙ። ነጻ ዝግጅቶች አያስፈልጋቸውም።",
    needsPayoutAccount: "ትኬት ለመሸጥ ገንዘቡ የሚገባበትን የባንክ ሂሳብ በቅንብሮች ውስጥ ያክሉ፣ ከዚያ ያትሙ። ነጻ ዝግጅቶች አያስፈልጋቸውም።",
    payoutNameMismatch: "በክፍያ ሂሳብዎ ላይ ያለው ስም በMeda ላይ ካለው ስምዎ ጋር አይዛመድም። ባንክዎ የያዘውን ሙሉ ስምዎን በመገለጫዎ ወይም በሂሳቡ ላይ ይጠቀሙ።",
    needsOwner: "ክፍያ ከመጠየቅዎ በፊት ባለቤቱ የአዘጋጅ ውሎቹን መቀበልና የባንክ ሂሳቡን በቅንብሮች ውስጥ ማዘጋጀት አለባቸው። ነጻ ዝግጅቶች አሁንም ይሠራሉ።",
    overTicketCap: (left: number, cap: number) =>
      left > 0 ? `አዲስ አዘጋጆች በአንድ ጊዜ እስከ ${cap} ቦታዎች መሸጥ ይችላሉ። የቀረዎት ${left} ነው፤ ስለዚህ የቦታዎችን ብዛት ይቀንሱ።` : `አዲስ አዘጋጆች በአንድ ጊዜ እስከ ${cap} ቦታዎች መሸጥ ይችላሉ፤ የእርስዎ ሁሉም በሽያጭ ላይ ናቸው። ክፍያው በተፈጸመ እያንዳንዱ የሚከፈልበት ዝግጅት በኋላ ገደቡ ያድጋል።`,
    overSalesCap: (left: string, cap: string) =>
      `አዲስ አዘጋጆች በአንድ ጊዜ እስከ ${cap} መሸጥ ይችላሉ፤ የቀረው ${left} ነው። ዋጋውን ወይም የቦታዎችን ብዛት ይቀንሱ። ክፍያው በተፈጸመ እያንዳንዱ የሚከፈልበት ዝግጅት በኋላ ገደቡ ያድጋል።`,
    seriesOverCap: (dates: number, cap: string) =>
      `ይህ ${dates} ቀኖችን በአንድ ጊዜ ለሽያጭ ያወጣል፤ አብረውም ይቆጠራሉ። አዲስ አዘጋጆች አስቀድሞ በሽያጭ ላይ ካለው ጋር በአንድ ጊዜ እስከ ${cap} መሸጥ ይችላሉ። እንግዶች በቀጥታ ለእርስዎ እንዲከፍሉ ያድርጉ፣ ተከታታዩን ቀድመው ያብቁ፣ ወይም Meda መለያዎን እንዲያጸድቅ ይጠይቁ።`,
    summary: "ምልክት የተደረገባቸውን መስኮች አስተካክለው እንደገና ይሞክሩ።",
  },
});
