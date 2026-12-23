import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AuthShell } from "@/app/auth/_components/auth-shell";
import { ActionLink } from "@/components/ui/action-link";
import { RETURN_PARAM, safeReturnPath } from "@/lib/auth/return-path";
import { AFTER_SIGN_IN_PATH, getSignedInUser, SIGN_IN_PATH } from "@/lib/auth/server";
import { DEVICES_COPY } from "@/lib/devices/copy";
import { deviceName } from "@/lib/devices/names";
import { loadDeviceLimit, SIGNED_OUT_PARAM } from "@/lib/devices/service";
import { getLocale } from "@/lib/i18n/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: DEVICES_COPY[await getLocale()].limitReached.metaTitle, robots: { index: false } };
}

/** After a sign-in that went over the number of devices: which one Meda signed out (MED-43). */
export default async function DeviceLimitPage({ searchParams }: PageProps<"/auth/device-limit">) {
  const [params, locale, user] = await Promise.all([searchParams, getLocale(), getSignedInUser()]);
  if (!user) redirect(SIGN_IN_PATH);
  const copy = DEVICES_COPY[locale].limitReached;
  const names = [params[SIGNED_OUT_PARAM] ?? ""].flat().map((code) => deviceName(code, locale));
  const next = params[RETURN_PARAM];
  return (
    <AuthShell locale={locale} title={copy.title} intro={copy.body(await loadDeviceLimit(user.id))}>
      <div className="grid gap-4">
        <ul className="divide-y divide-rule border-y border-rule">
          {names.map((name, index) => (
            <li key={index} className="py-3 text-lg font-medium">
              {name}
            </li>
          ))}
        </ul>
        <p className="text-base">{copy.notYou}</p>
      </div>
      <ActionLink href={safeReturnPath(typeof next === "string" ? next : null) ?? AFTER_SIGN_IN_PATH}>{copy.continue}</ActionLink>
    </AuthShell>
  );
}
