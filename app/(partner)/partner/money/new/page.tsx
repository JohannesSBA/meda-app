import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Screen } from "@/app/(partner)/partner/_components/screen";
import { MoneyForm } from "@/app/(partner)/partner/money/_components/money-form";
import { addMoneyAction } from "@/app/(partner)/partner/money/actions";
import { TEXT_LINK } from "@/app/auth/_components/field-styles";
import { getLocale } from "@/lib/i18n/server";
import { MONEY_COPY } from "@/lib/money-copy";
import { moneyKind } from "@/lib/money/rules";
import { loadSpacesInUse, requireWorkspace } from "@/lib/organizations/workspace";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";
import { PARTNER_ROUTES } from "@/lib/routes";
import { addisAbabaDate } from "@/lib/time";

type Props = PageProps<"/partner/money/new">;

export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const [{ kind }, locale] = await Promise.all([searchParams, getLocale()]);
  return { title: PARTNER_WORKSPACE_COPY[locale].metaTitle(MONEY_COPY[locale].form.title[moneyKind(kind) ?? "expense"]), robots: { index: false } };
}

async function NewMoney({ searchParams }: Pick<Props, "searchParams">) {
  const [params, workspace, locale] = await Promise.all([searchParams, requireWorkspace(), getLocale()]);
  if (workspace.role !== "owner") notFound();
  const kind = moneyKind(params.kind) ?? "expense";
  const spaces = await loadSpacesInUse(workspace.organizationId);
  return (
    <>
      <p className="max-w-prose text-lg text-muted">{MONEY_COPY[locale].form.intro[kind]}</p>
      <MoneyForm key={kind} kind={kind} spaces={spaces.map(({ id, name }) => ({ id, name }))} today={addisAbabaDate(new Date())} action={addMoneyAction.bind(null, kind)} />
      <Link href={PARTNER_ROUTES.money} className={`${TEXT_LINK} justify-self-start text-base`}>
        {MONEY_COPY[locale].form.back}
      </Link>
    </>
  );
}

/** Writes down an expense, or with `?kind=income` other income (MED-62). For the owner only. */
export default async function NewMoneyPage({ searchParams }: Props) {
  const [{ kind }, locale] = await Promise.all([searchParams, getLocale()]);
  return (
    <Screen title={MONEY_COPY[locale].form.title[moneyKind(kind) ?? "expense"]} loading={PARTNER_WORKSPACE_COPY[locale].loading}>
      <NewMoney searchParams={searchParams} />
    </Screen>
  );
}
