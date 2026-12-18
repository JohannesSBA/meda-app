import Image from "next/image";
import type { GalleryPicture } from "@/lib/pictures/gallery";
import type { PicturesCopy } from "@/lib/pictures-copy";

/**
 * An event's or a group's pictures at the top of its page (issue #78): the cover wide, the rest
 * as a strip of thumbnails that open full size. Nothing when there are no pictures.
 */
export function GalleryView({ pictures, title, copy }: { pictures: GalleryPicture[]; title: string; copy: PicturesCopy }) {
  if (pictures.length === 0) return null;
  const [cover, ...rest] = pictures;
  return (
    <section aria-label={copy.galleryLabel(title)} className="grid gap-2">
      <Image
        src={cover.url}
        alt={copy.coverAlt(title)}
        width={1600}
        height={900}
        unoptimized
        priority
        className="aspect-[16/9] w-full rounded-lg bg-rule/40 object-cover"
      />
      {rest.length > 0 ? (
        <ul className="grid grid-cols-5 gap-2">
          {rest.map((picture, index) => (
            <li key={picture.id}>
              <a
                href={picture.url}
                target="_blank"
                rel="noopener"
                aria-label={copy.open(index + 2)}
                className="block rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
              >
                <Image
                  src={picture.url}
                  alt={copy.pictureAlt(title, index + 2)}
                  width={320}
                  height={320}
                  unoptimized
                  className="aspect-square w-full rounded-md bg-rule/40 object-cover transition-opacity hover:opacity-85"
                />
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
