import { crc32, deflateSync } from "node:zlib";
import { eq, inArray } from "drizzle-orm";
import { galleryPictures, profilePictures, storedPictureFiles, users } from "@/lib/db/schema";
import { eventId, type EventKey } from "@/lib/db/seeds/events";
import { GROUPS, type GroupKey } from "@/lib/db/seeds/groups";
import { PEOPLE, type PersonKey } from "@/lib/db/seeds/people";
import { isSeeded, isSeededPerson, seedId, type SeedArea } from "@/lib/db/seeds/shared";
import { profilePictureUrl } from "@/lib/profile/picture-rules";
import { pictureKey, type PictureOwner } from "@/lib/pictures/rules";

type Color = readonly [red: number, green: number, blue: number];

const COLORS: readonly Color[] = [[188, 96, 66], [74, 112, 92], [214, 168, 86], [84, 98, 134]];

function chunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const checksum = Buffer.alloc(4);
  checksum.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, checksum]);
}

/** A real PNG that fades from `color` to a darker shade, so the seeds need no picture files. */
function gradientPng(width: number, height: number, color: Color): Buffer {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8 bits a channel, RGB
  const rows = Array.from({ length: height }, (_, y) => {
    const shade = 1 - (0.5 * y) / height;
    // Each row starts with its filter type: 0, none.
    return Buffer.concat([Buffer.from([0]), Buffer.alloc(width * 3, Buffer.from(color.map((channel) => Math.round(channel * shade))))]);
  });
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return Buffer.concat([signature, chunk("IHDR", header), chunk("IDAT", deflateSync(Buffer.concat(rows))), chunk("IEND", Buffer.alloc(0))]);
}

const EVENT_GALLERIES: readonly EventKey[] = ["sunriseRun", "parkYoga", "openMic", "danceWorkshop"];
const GROUP_GALLERIES: readonly GroupKey[] = ["runners", "football"];
const FACES: readonly PersonKey[] = ["selam", "yonas"];

const OWNERS: readonly PictureOwner[] = [
  ...EVENT_GALLERIES.map((key) => ({ kind: "event" as const, id: eventId(key) })),
  ...GROUP_GALLERIES.map((key) => ({ kind: "group" as const, id: GROUPS[key].id })),
];

/** Two pictures each, the first one the cover. The files show when PICTURE_STORAGE=database. */
const PICTURES = OWNERS.flatMap((owner, ownerIndex) =>
  [0, 1].map((position) => {
    const id = seedId(`picture:${owner.id}:${position}`);
    return { id, owner, isCover: position === 0, key: pictureKey(owner, id, "image/png"), color: COLORS[(ownerIndex + position) % COLORS.length] };
  }),
);

export const pictures: SeedArea = {
  name: "pictures",
  async clear(db) {
    await db.delete(galleryPictures).where(isSeeded(galleryPictures.id));
    await db.delete(storedPictureFiles).where(inArray(storedPictureFiles.key, PICTURES.map(({ key }) => key)));
    await db.delete(profilePictures).where(isSeededPerson(profilePictures.userId));
  },
  async fill(db, now) {
    await db.insert(storedPictureFiles).values(PICTURES.map(({ key, color }) => ({ key, contentType: "image/png", data: gradientPng(960, 640, color) })));
    await db.insert(galleryPictures).values(
      PICTURES.map(({ id, owner, isCover, key }) => ({
        id,
        eventId: owner.kind === "event" ? owner.id : null,
        groupId: owner.kind === "group" ? owner.id : null,
        storageKey: key,
        contentType: "image/png",
        isCover,
      })),
    );
    await db.insert(profilePictures).values(FACES.map((person, index) => ({ userId: PEOPLE[person].id, contentType: "image/png", data: gradientPng(256, 256, COLORS[index]) })));
    for (const person of FACES) await db.update(users).set({ image: profilePictureUrl(PEOPLE[person].id, now.getTime()) }).where(eq(users.id, PEOPLE[person].id));
  },
};
