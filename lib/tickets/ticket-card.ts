/** What a ticket shows, as plain data, so a phone can keep it for when it has no internet (MED-91). */
export type TicketCardData = {
  bookingId: string;
  code: string;
  /** The code as an SVG QR code. */
  qrSvg: string;
  spots: number;
  checkedInAt: string | null;
  title: string;
  venue: string;
  area: string;
  startsAt: string;
  durationMinutes: number;
};
