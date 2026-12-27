import { defineCopies } from "@/lib/i18n/copy";

/** Words on the toasts themselves (issue #102); each message's own words come from its area's copy. */
const toast_copy_en = {
  region: "Messages",
  close: "Close message",
};

export const TOAST_COPY = defineCopies(toast_copy_en, {
  region: "መልዕክቶች",
  close: "መልዕክቱን ዝጋ",
});
