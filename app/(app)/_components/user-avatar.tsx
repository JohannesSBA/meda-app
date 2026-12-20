import Image from "next/image";
import { initialsFor } from "@/lib/initials";

export type AvatarUser = {
  name: string;
  email: string;
  image?: string | null;
};

const SIZES = {
  /** The header's account button. */
  small: { pixels: 36, shape: "size-9", initials: "text-sm" },
  /** The host card on an event page. */
  medium: { pixels: 56, shape: "size-14", initials: "text-lg" },
  /** The profile page. */
  large: { pixels: 128, shape: "size-32", initials: "text-4xl" },
} as const;

/**
 * The person's profile picture, or their initials until they upload one.
 * Decorative: whatever control or heading sits next to it carries the name.
 */
export function UserAvatar({ user, size = "small" }: { user: AvatarUser; size?: keyof typeof SIZES }) {
  const { pixels, shape, initials } = SIZES[size];
  if (user.image) {
    // Pictures can come from any sign-in provider's host, or from our own upload route,
    // so they skip the optimizer instead of every host being listed in next.config.ts.
    return (
      <Image
        src={user.image}
        alt=""
        width={pixels}
        height={pixels}
        unoptimized
        className={`${shape} shrink-0 rounded-full object-cover`}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={`${shape} ${initials} grid shrink-0 place-items-center rounded-full bg-pitch font-semibold tracking-wide text-chalk`}
    >
      {initialsFor(user.name, user.email)}
    </span>
  );
}
