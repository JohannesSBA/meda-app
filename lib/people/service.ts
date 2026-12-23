import "server-only";
import { loadHostCard } from "@/lib/events/service";
import type { HostCard } from "@/lib/hosts/card-queries";

/** A person's public profile, or null when they have none: only people who host an event anyone can find do. Shared by the page and its metadata. */
export async function loadPublicProfile(userId: string): Promise<HostCard | null> {
  const person = await loadHostCard(userId);
  return person?.hasPublicProfile ? person : null;
}
