import Link from "next/link";
import { redirect } from "next/navigation";
import { UserAvatar } from "@/app/(app)/_components/user-avatar";
import { removeProfilePictureAction, uploadProfilePictureAction } from "@/app/(app)/profile/actions";
import { PictureForm } from "@/app/(app)/profile/_components/picture-form";
import { getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { formatMonthYear } from "@/lib/format";
import { getLocale } from "@/lib/i18n/server";
import { PROFILE_COPY } from "@/lib/profile-copy";
import { SIGNED_IN_ROUTES } from "@/lib/routes";

/** The signed-in person's name, picture and basic details, with the picture controls. */
export async function ProfileDetails() {
  const locale = await getLocale();
  const copy = PROFILE_COPY[locale];
  const user = await getSignedInUser();
  // proxy.ts already redirects signed-out visitors; this guards against a session that expired since.
  if (!user) redirect(SIGN_IN_PATH);

  return (
    <div className="grid gap-10">
      <div className="grid items-center gap-6 sm:grid-cols-[auto_1fr]">
        <UserAvatar user={user} size="large" />
        <div className="grid min-w-0 gap-1">
          <h1 className="font-title text-4xl break-words md:text-5xl">{user.name}</h1>
          <dl className="grid gap-1 text-base">
            <div className="flex flex-wrap gap-x-2">
              <dt className="text-muted">{copy.email}</dt>
              <dd className="break-all">{user.email}</dd>
            </div>
            <div className="flex flex-wrap gap-x-2">
              <dt className="text-muted">{copy.joined}</dt>
              <dd>{formatMonthYear(new Date(user.createdAt).toISOString(), locale)}</dd>
            </div>
          </dl>
        </div>
      </div>

      <section aria-labelledby="picture-title" className="grid max-w-prose gap-3 border-t border-rule pt-6">
        <h2 id="picture-title" className="text-xl font-semibold">
          {copy.picture.title}
        </h2>
        <p className="text-base text-muted">{copy.picture.hint}</p>
        <PictureForm
          hasPicture={Boolean(user.image)}
          uploadAction={uploadProfilePictureAction}
          removeAction={removeProfilePictureAction}
        />
      </section>

      <Link
        href={SIGNED_IN_ROUTES.settings}
        className="justify-self-start rounded-sm text-base font-semibold text-clay underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
      >
        {copy.editDetails}
      </Link>
    </div>
  );
}
