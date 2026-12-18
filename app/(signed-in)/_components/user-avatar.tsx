import Image from "next/image";
import { initialsFor } from "@/lib/initials";

export type AvatarUser = {
  name: string;
  email: string;
  image?: string | null;
};

/**
 * The person's profile picture, or their initials until they upload one (issue #16).
 * Decorative: whatever control holds it carries the accessible name.
 */
export function UserAvatar({ user }: { user: AvatarUser }) {
  const shape = "size-9 shrink-0 rounded-full";
  if (user.image) {
    // Pictures can come from any sign-in provider's host, so they skip the optimizer
    // instead of every host being listed in next.config.ts.
    return <Image src={user.image} alt="" width={36} height={36} unoptimized className={`${shape} object-cover`} />;
  }
  return (
    <span
      aria-hidden="true"
      className={`${shape} grid place-items-center bg-pitch text-sm font-semibold tracking-wide text-chalk`}
    >
      {initialsFor(user.name, user.email)}
    </span>
  );
}
