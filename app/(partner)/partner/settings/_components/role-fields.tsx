"use client";

import { useId } from "react";
import { LABEL } from "@/app/auth/_components/field-styles";
import { FieldError } from "@/components/ui/field-error";
import { useLocale } from "@/lib/i18n/locale-context";
import { STAFF_ROLES, type StaffAccess } from "@/lib/organizations/rules";
import { PARTNER_WORKSPACE_COPY } from "@/lib/partner-workspace-copy";

type RoleFieldsProps = { /** What they have now; nothing is picked for someone new. */ access?: StaffAccess; /** What is wrong with the picked role. */ error?: string | null };

/** The role to give someone, and for a manager whether they see the reports (MED-64). Read by `parseStaffAccess`. */
export function RoleFields({ access, error = null }: RoleFieldsProps) {
  const copy = PARTNER_WORKSPACE_COPY[useLocale()].team;
  const id = useId();
  return (
    <fieldset aria-describedby={error ? `${id}-error` : undefined} className="group/role grid gap-1">
      <legend className={`${LABEL} pb-1`}>{copy.role}</legend>
      {STAFF_ROLES.map((role) => (
        <div key={role}>
          <label className="flex min-h-11 cursor-pointer items-start gap-3 py-2">
            <input type="radio" name="role" value={role} defaultChecked={access?.role === role} aria-describedby={`${id}-${role} ${id}-${role}-limits`} className="mt-1 size-5 shrink-0 accent-clay" />
            <span className="grid">
              <span className="text-base font-semibold">{copy.roles[role]}</span>
              <span id={`${id}-${role}`} className="text-base text-muted">
                {copy.roleHints[role]}
              </span>
              <span id={`${id}-${role}-limits`} className="text-sm text-muted">
                {copy.roleLimits[role]}
              </span>
            </span>
          </label>
          {role === "manager" ? (
            <label className="ml-8 hidden min-h-11 cursor-pointer items-center gap-3 group-has-[[value=manager]:checked]/role:flex">
              <input type="checkbox" name="seesReports" value="yes" defaultChecked={access?.seesReports} className="size-5 shrink-0 accent-clay" />
              <span className="text-base">{copy.seesReports}</span>
            </label>
          ) : null}
        </div>
      ))}
      <FieldError of={id} message={error} />
    </fieldset>
  );
}
