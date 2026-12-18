import { eq } from "drizzle-orm";
import { profilePictures, type ProfilePictureRow } from "@/lib/db/schema";
import type { Database } from "@/lib/db/client";
import type { ProfilePictureType } from "@/lib/profile/picture-rules";

/** Stores `userId`'s picture, replacing any earlier one. Returns its version for the picture's URL. */
export async function saveProfilePicture(
  db: Database,
  { userId, contentType, data, now }: { userId: string; contentType: ProfilePictureType; data: Uint8Array; now: Date },
): Promise<number> {
  if (!userId) throw new Error("saveProfilePicture needs the signed-in person's id");
  await db
    .insert(profilePictures)
    .values({ userId, contentType, data, updatedAt: now })
    .onConflictDoUpdate({ target: profilePictures.userId, set: { contentType, data, updatedAt: now } });
  return now.getTime();
}

/** `userId`'s uploaded picture, or null if they haven't uploaded one. */
export async function findProfilePicture(db: Database, userId: string): Promise<ProfilePictureRow | null> {
  const [row] = await db.select().from(profilePictures).where(eq(profilePictures.userId, userId));
  return row ?? null;
}

export async function deleteProfilePicture(db: Database, userId: string): Promise<void> {
  if (!userId) throw new Error("deleteProfilePicture needs the signed-in person's id");
  await db.delete(profilePictures).where(eq(profilePictures.userId, userId));
}
