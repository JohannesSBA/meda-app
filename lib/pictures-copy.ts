import { defineCopies } from "@/lib/i18n/copy";
import { GALLERY_MAX } from "@/lib/pictures/rules";

/** Words for event and group pictures (issue #78), in English. */
const pictures_copy_en = {
  title: "Pictures",
  count: (pictures: number) => (pictures === 0 ? "No pictures yet" : pictures === 1 ? "1 picture" : `${pictures} pictures`),
  eventHint: `Up to ${GALLERY_MAX} pictures. The cover shows at the top of the event page and in lists.`,
  groupHint: `Up to ${GALLERY_MAX} pictures. The cover shows at the top of the group page and in your groups list.`,
  add: "Add a picture",
  uploading: "Uploading…",
  cover: "Cover",
  makeCover: "Make cover",
  makeCoverLabel: (index: number) => `Make picture ${index} the cover`,
  remove: "Remove",
  removeLabel: (index: number) => `Remove picture ${index}`,
  full: `This gallery is full. Remove a picture to add another.`,
  off: "Picture uploads aren't set up on this copy of Meda yet.",
  saved: "Picture added.",
  removed: "Picture removed.",
  coverSaved: "Cover changed.",
  galleryLabel: (title: string) => `Pictures of ${title}`,
  coverAlt: (title: string) => `Cover picture of ${title}`,
  pictureAlt: (title: string, index: number) => `Picture ${index} of ${title}`,
  open: (index: number) => `Open picture ${index} full size`,
  errors: {
    missing: "Choose a picture first.",
    "too-large": "That picture is too big. Try a smaller one.",
    "not-an-image": "That file isn't a JPEG, PNG or WebP picture.",
    unreadable: "We couldn't read that picture. Try another one.",
    full: `This gallery already has ${GALLERY_MAX} pictures. Remove one first.`,
    "not-allowed": "Only the host or the group's organizers can change these pictures.",
    "no-picture": "That picture is already gone. Reload the page.",
    "storage-off": "Picture uploads aren't set up on this copy of Meda yet.",
  },
} as const;

/** The same words in every language Meda speaks. The Amharic is a draft for a native speaker to check. */
export const PICTURES_COPY = defineCopies(pictures_copy_en, {
  title: "ፎቶዎች",
  count: (pictures: number) => (pictures === 0 ? "ገና ፎቶ የለም" : `${pictures} ፎቶዎች`),
  eventHint: `እስከ ${GALLERY_MAX} ፎቶዎች። የሽፋን ፎቶው በዝግጅቱ ገጽ አናት ላይ እና በዝርዝሮች ውስጥ ይታያል።`,
  groupHint: `እስከ ${GALLERY_MAX} ፎቶዎች። የሽፋን ፎቶው በቡድኑ ገጽ አናት ላይ እና በቡድኖችዎ ዝርዝር ውስጥ ይታያል።`,
  add: "ፎቶ ያክሉ",
  uploading: "በመጫን ላይ…",
  cover: "ሽፋን",
  makeCover: "ሽፋን አድርግ",
  makeCoverLabel: (index: number) => `ፎቶ ${index}ን ሽፋን አድርግ`,
  remove: "አስወግድ",
  removeLabel: (index: number) => `ፎቶ ${index}ን አስወግድ`,
  full: "ይህ ማዕከለ ስዕላት ሞልቷል። ሌላ ለመጨመር አንድ ፎቶ ያስወግዱ።",
  off: "የፎቶ መጫን በዚህ የMeda ቅጂ ላይ ገና አልተዘጋጀም።",
  saved: "ፎቶው ታክሏል።",
  removed: "ፎቶው ተወግዷል።",
  coverSaved: "ሽፋኑ ተቀይሯል።",
  galleryLabel: (title: string) => `የ${title} ፎቶዎች`,
  coverAlt: (title: string) => `የ${title} የሽፋን ፎቶ`,
  pictureAlt: (title: string, index: number) => `የ${title} ፎቶ ${index}`,
  open: (index: number) => `ፎቶ ${index}ን በሙሉ መጠን ክፈት`,
  errors: {
    missing: "መጀመሪያ ፎቶ ይምረጡ።",
    "too-large": "ፎቶው በጣም ትልቅ ነው። ትንሽ ይሞክሩ።",
    "not-an-image": "ይህ ፋይል JPEG፣ PNG ወይም WebP ፎቶ አይደለም።",
    unreadable: "ፎቶውን ማንበብ አልቻልንም። ሌላ ይሞክሩ።",
    full: `ይህ ማዕከለ ስዕላት ቀድሞውኑ ${GALLERY_MAX} ፎቶዎች አሉት። መጀመሪያ አንዱን ያስወግዱ።`,
    "not-allowed": "እነዚህን ፎቶዎች መቀየር የሚችሉት አዘጋጁ ወይም የቡድኑ አስተባባሪዎች ብቻ ናቸው።",
    "no-picture": "ያ ፎቶ ቀድሞውኑ ተወግዷል። ገጹን እንደገና ይጫኑ።",
    "storage-off": "የፎቶ መጫን በዚህ የMeda ቅጂ ላይ ገና አልተዘጋጀም።",
  },
});

export type PicturesCopy = (typeof PICTURES_COPY)["en"];
