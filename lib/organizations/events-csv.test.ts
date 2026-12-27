import { expect, it } from "vitest";
import { eventsCsv } from "@/lib/organizations/events-csv";
import type { ListedEvent } from "@/lib/organizations/workspace-queries";

const EVENT: ListedEvent = {
  id: "e1",
  title: "=Cup",
  kind: "5-a-side",
  venue: "Bole pitch",
  area: "Bole",
  // Already the 25th in Addis Ababa.
  startsAt: new Date("2026-12-24T22:00:00Z"),
  durationMinutes: 90,
  capacity: 10,
  priceSantim: 15_050,
  cancelledAt: null,
  salesPausedAt: null,
  reviewHeldAt: null,
  visibility: "link",
  seriesId: null, isRental: false, renterName: null,
  spotsTaken: 4,
  spaceName: "Pitch 1",
  arrived: 3,
  collectedSantim: 45_000,
  note: "Far pitch, near the gate",
};
const lines = (showsMoney: boolean, locale: "en" | "am" = "en", event = EVENT) => eventsCsv([event], { showsMoney, locale }).slice(1).trimEnd().split("\r\n");

it("has a row for each event, with times in Addis Ababa and money in birr", () => {
  expect(lines(true)).toEqual([
    "Event,Type,Date,Start,Minutes,Venue,Pitch or room,Area,Status,Who can see it,Price (ETB),Spots,Booked,Arrived,Collected (ETB),Notes",
    `'=Cup,5-a-side,2026-12-25,01:00,90,Bole pitch,Pitch 1,Bole,Going ahead,Link only,150.5,10,4,3,450,"Far pitch, near the gate"`,
  ]);
});

it("leaves what was collected out for staff, and follows the reader's language", () => {
  expect(lines(false).join()).not.toMatch(/Collected|,450,/);
  expect(lines(false)[1].split(",")).toHaveLength(lines(true)[1].split(",").length - 1);
  expect(lines(true, "am")[0]).toMatch(/^ዝግጅት,ዓይነት/);
  expect(lines(true, "en", { ...EVENT, cancelledAt: new Date() })[1]).toContain(",Cancelled,");
});
