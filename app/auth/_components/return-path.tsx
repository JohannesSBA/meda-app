"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { TextLink } from "@/app/auth/_components/text-link";
import { RETURN_PARAM, signInPathFor } from "@/lib/auth/return-path";

function HiddenField() {
  const path = useSearchParams().get(RETURN_PARAM);
  return path ? <input type="hidden" name={RETURN_PARAM} value={path} /> : null;
}

/** Sends the page to return to (`?next=`) along with an auth form. The action checks it before using it. */
export function ReturnPathField() {
  return (
    <Suspense fallback={null}>
      <HiddenField />
    </Suspense>
  );
}

type ReturnPathLinkProps = { href: string; children: string };

function KeepingLink({ href, children }: ReturnPathLinkProps) {
  return <TextLink href={signInPathFor(href, useSearchParams().get(RETURN_PARAM))}>{children}</TextLink>;
}

/** A link between auth screens that takes the page to return to along. */
export function ReturnPathLink({ href, children }: ReturnPathLinkProps) {
  return (
    <Suspense fallback={<TextLink href={href}>{children}</TextLink>}>
      <KeepingLink href={href}>{children}</KeepingLink>
    </Suspense>
  );
}
