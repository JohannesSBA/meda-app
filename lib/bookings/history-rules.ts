/** What a partner's team did to a booking (MED-62). Payments are read from their own records. */
export const BOOKING_CHANGES = ["booked", "changed", "cancelled"] as const;
export type BookingChange = (typeof BOOKING_CHANGES)[number];

/** What a change replaced. Never anything about the guest: that is erased with them, and this isn't. */
export type BookingWas = { startsAt?: string; durationMinutes?: number; spaceName?: string; priceSantim?: number; spots?: number };

export type HistoryEntry = {
  bookingId: string;
  at: Date;
  /** Who did it; null once their account is deleted. */
  by: string | null;
} & ({ action: BookingChange; was: BookingWas | null } | { action: "paid" | "undone"; amountSantim: number });

/** Oldest first. A booking and its first payment are saved at the same moment, and it was booked first. */
export function sortHistory(entries: readonly HistoryEntry[]): HistoryEntry[] {
  return entries.toSorted((a, b) => a.at.getTime() - b.at.getTime() || Number(b.action === "booked") - Number(a.action === "booked"));
}
