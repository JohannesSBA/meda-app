// @vitest-environment node
import { setGalleryCover } from "@/lib/pictures/queries";
import { eq } from "drizzle-orm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/db/client";
import { events, galleryPictures, groupMembers, groups, type NewEventRow } from "@/lib/db/schema";
import { createTestDb } from "@/tests/support/test-db";
import { addPeople } from "@/tests/support/test-people";
import { deleteGroup } from "@/lib/groups/members";
import { createGroup } from "@/lib/groups/queries";
import {
  loadCoverUrls,
  loadGallery,
  makeGalleryCover,
  removeGalleryPicture,
  sweepOrphanPictures,
  uploadGalleryPicture,
  type GalleryDeps,
} from "@/lib/pictures/gallery";
import { GALLERY_MAX, type PictureOwner } from "@/lib/pictures/rules";
import type { PictureStore } from "@/lib/pictures/store";

const NOW = new Date("2026-12-18T09:00:00Z");
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
const HOST = "host";
const ORGANIZER = "organizer";

const sampleEvent: NewEventRow = {
  title: "Sunrise run",
  kind: "Group run",
  venue: "Meskel Square",
  area: "Kirkos",
  latitude: 9.01,
  longitude: 38.76,
  startsAt: new Date("2026-12-20T04:00:00Z"),
  durationMinutes: 60,
  priceSantim: 0,
  capacity: 30,
  organizerId: HOST,
};

/** A store in memory that can be told to fail. */
function memoryStore() {
  const files = new Map<string, Uint8Array>();
  const state = { failRemove: false };
  const store: PictureStore = {
    async put(key, data) {
      files.set(key, data);
    },
    async remove(keys) {
      if (state.failRemove) throw new Error("storage is down");
      for (const key of keys) files.delete(key);
    },
    url: (key) => `https://pictures.example/${key}`,
  };
  return { store, files, state };
}

describe("galleries", () => {
  let db: Database;
  let close: () => Promise<void>;
  let memory: ReturnType<typeof memoryStore>;
  let deps: GalleryDeps;
  const report = vi.fn(async () => {});
  let event: PictureOwner;
  let group: PictureOwner;

  beforeAll(async () => {
    ({ db, close } = await createTestDb());
    await addPeople(db, "organizer", "member");
  });
  beforeEach(async () => {
    await db.delete(galleryPictures);
    await db.delete(events);
    await db.delete(groups);
    memory = memoryStore();
    report.mockClear();
    deps = { db, store: memory.store, storageOn: true, report };
    const [{ id }] = await db.insert(events).values(sampleEvent).returning({ id: events.id });
    event = { kind: "event", id };
    group = { kind: "group", id: await createGroup(db, { userId: ORGANIZER, input: { name: "Kirkos runners", kind: "club", area: "Kirkos" } }) };
    await db.insert(groupMembers).values({ groupId: group.id, userId: "member", role: "member" });
  });
  afterAll(async () => {
    await close();
  });

  const upload = (owner: PictureOwner, userId: string, data = JPEG, now = NOW) => uploadGalleryPicture(deps, { owner, userId, data, now });

  it("lets the host add pictures, stores them, and makes the first one the cover", async () => {
    expect(await upload(event, HOST)).toEqual({ ok: true, isCover: true });
    expect(await upload(event, HOST, JPEG, new Date(NOW.getTime() + 1000))).toEqual({ ok: true, isCover: false });
    const gallery = await loadGallery(deps, event);
    expect(gallery.map((picture) => picture.isCover)).toEqual([true, false]);
    expect(gallery[0].url).toMatch(new RegExp(`^https://pictures.example/events/${event.id}/[0-9a-f-]{36}\\.jpg$`));
    expect(memory.files.size).toBe(2);
  });

  it("lets a group's organizers change its pictures, but not its other members or strangers", async () => {
    expect(await upload(group, ORGANIZER)).toEqual({ ok: true, isCover: true });
    expect(await upload(group, "member")).toEqual({ ok: false, reason: "not-allowed" });
    expect(await upload(event, ORGANIZER)).toEqual({ ok: false, reason: "not-allowed" });
    expect(await upload({ kind: "event", id: "not-a-uuid" }, HOST)).toEqual({ ok: false, reason: "not-allowed" });
    expect(memory.files.size).toBe(1);
  });

  it("refuses a file that isn't a picture without storing anything", async () => {
    expect(await upload(event, HOST, new TextEncoder().encode("hello"))).toEqual({ ok: false, reason: "not-an-image" });
    expect(memory.files.size).toBe(0);
  });

  it(`stops at ${GALLERY_MAX} pictures`, async () => {
    for (let index = 0; index < GALLERY_MAX; index += 1) expect((await upload(event, HOST)).ok).toBe(true);
    expect(await upload(event, HOST)).toEqual({ ok: false, reason: "full" });
    expect(memory.files.size).toBe(GALLERY_MAX);
  });

  it(`keeps to ${GALLERY_MAX} when uploads race, and deletes the files that didn't fit`, async () => {
    for (let index = 0; index < GALLERY_MAX - 1; index += 1) await upload(event, HOST);
    const results = await Promise.all([upload(event, HOST), upload(event, HOST), upload(event, HOST)]);
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(await loadGallery(deps, event)).toHaveLength(GALLERY_MAX);
    expect(memory.files.size).toBe(GALLERY_MAX);
  });

  it("says uploads are off when storage isn't set up, and shows nothing", async () => {
    const off = { ...deps, storageOn: false };
    expect(await uploadGalleryPicture(off, { owner: event, userId: HOST, data: JPEG, now: NOW })).toEqual({ ok: false, reason: "storage-off" });
    expect(await loadGallery(off, event)).toEqual([]);
  });

  it("moves the cover to the picture the host picks", async () => {
    await upload(event, HOST);
    await upload(event, HOST, JPEG, new Date(NOW.getTime() + 1000));
    const [, second] = await loadGallery(deps, event);
    expect(await makeGalleryCover(deps, { owner: event, userId: HOST, pictureId: second.id })).toEqual({ ok: true });
    expect((await loadGallery(deps, event))[0].id).toBe(second.id);
    expect(await makeGalleryCover(deps, { owner: event, userId: "someone", pictureId: second.id })).toEqual({ ok: false, reason: "not-allowed" });
    expect(await makeGalleryCover(deps, { owner: group, userId: ORGANIZER, pictureId: second.id })).toEqual({ ok: false, reason: "no-picture" });
  });

  it("removes a picture and its file, and passes the cover to the oldest one left", async () => {
    await upload(event, HOST);
    await upload(event, HOST, JPEG, new Date(NOW.getTime() + 1000));
    await upload(event, HOST, JPEG, new Date(NOW.getTime() + 2000));
    const [cover, second, third] = await loadGallery(deps, event);
    expect(await removeGalleryPicture(deps, { owner: event, userId: HOST, pictureId: cover.id })).toEqual({ ok: true });
    const left = await loadGallery(deps, event);
    expect(left.map((picture) => [picture.id, picture.isCover])).toEqual([
      [second.id, true],
      [third.id, false],
    ]);
    expect(memory.files.size).toBe(2);
    expect(await db.select().from(galleryPictures)).toHaveLength(2);
  });

  it("refuses to remove someone else's picture or one that's gone", async () => {
    await upload(event, HOST);
    const [picture] = await loadGallery(deps, event);
    expect(await removeGalleryPicture(deps, { owner: event, userId: "guest", pictureId: picture.id })).toEqual({ ok: false, reason: "not-allowed" });
    await removeGalleryPicture(deps, { owner: event, userId: HOST, pictureId: picture.id });
    expect(await removeGalleryPicture(deps, { owner: event, userId: HOST, pictureId: picture.id })).toEqual({ ok: false, reason: "no-picture" });
  });

  it("takes a picture off the page even when its file won't delete, and the sweep finishes later", async () => {
    await upload(event, HOST);
    const [picture] = await loadGallery(deps, event);
    memory.state.failRemove = true;
    expect(await removeGalleryPicture(deps, { owner: event, userId: HOST, pictureId: picture.id })).toEqual({ ok: true });
    expect(await loadGallery(deps, event)).toEqual([]);
    expect(memory.files.size).toBe(1);
    expect(report).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringMatching(/storage is down/) }), expect.objectContaining({ pictureId: picture.id }));
    await expect(sweepOrphanPictures(deps)).rejects.toThrow(/storage is down/);

    memory.state.failRemove = false;
    expect(await sweepOrphanPictures(deps)).toEqual({ deleted: 1 });
    expect(memory.files.size).toBe(0);
    expect(await db.select().from(galleryPictures)).toEqual([]);
  });

  it("keeps orphan rows while storage is off, so their files can still be deleted later", async () => {
    await upload(event, HOST);
    const [picture] = await loadGallery(deps, event);
    memory.state.failRemove = true;
    await removeGalleryPicture(deps, { owner: event, userId: HOST, pictureId: picture.id });
    memory.state.failRemove = false;
    expect(await sweepOrphanPictures({ ...deps, storageOn: false })).toEqual({ deleted: 0 });
    expect(await db.select().from(galleryPictures)).toHaveLength(1);
    expect(await sweepOrphanPictures(deps)).toEqual({ deleted: 1 });
  });

  it("refuses a picture from an organizer who left while it uploaded", async () => {
    const slowStore = { ...memory.store, put: async (...args: Parameters<typeof memory.store.put>) => {
      await db.update(groupMembers).set({ role: "member" }).where(eq(groupMembers.userId, ORGANIZER));
      return memory.store.put(...args);
    } };
    const result = await uploadGalleryPicture({ ...deps, store: slowStore }, { owner: group, userId: ORGANIZER, data: JPEG, now: NOW });
    expect(result).toEqual({ ok: false, reason: "not-allowed" });
    expect(await db.select().from(galleryPictures)).toEqual([]);
    expect(memory.files.size).toBe(0);
  });

  it("won't change the cover for an organizer who left after the first check", async () => {
    await upload(group, ORGANIZER);
    const [picture] = await loadGallery(deps, group);
    await db.update(groupMembers).set({ role: "member" }).where(eq(groupMembers.userId, ORGANIZER));
    // makeGalleryCover checked before they left; the write rechecks once it holds the group's lock.
    expect(await setGalleryCover(db, { owner: group, userId: ORGANIZER, pictureId: picture.id })).toBe("not-allowed");
  });

  it("cleans up a deleted group's pictures in the next sweep", async () => {
    await upload(group, ORGANIZER);
    expect(await deleteGroup(db, { groupId: group.id, userId: ORGANIZER })).toEqual({ ok: true });
    const [orphan] = await db.select().from(galleryPictures);
    expect(orphan).toMatchObject({ groupId: null, eventId: null });
    expect(await sweepOrphanPictures(deps)).toEqual({ deleted: 1 });
    expect(memory.files.size).toBe(0);
  });

  it("finds covers for a list, leaving out events without one", async () => {
    await upload(event, HOST);
    const [{ id: other }] = await db.insert(events).values({ ...sampleEvent, title: "Other" }).returning({ id: events.id });
    const covers = await loadCoverUrls(deps, "event", [event.id, other, "nonsense"]);
    expect([...covers.keys()]).toEqual([event.id]);
    expect(covers.get(event.id)).toMatch(/^https:\/\/pictures.example\/events\//);
    expect(await loadCoverUrls({ ...deps, storageOn: false }, "event", [event.id])).toEqual(new Map());
  });

  it("allows one cover per gallery in the database too", async () => {
    await upload(event, HOST);
    await upload(event, HOST);
    await expect(db.update(galleryPictures).set({ isCover: true }).where(eq(galleryPictures.eventId, event.id))).rejects.toThrow();
  });
});
