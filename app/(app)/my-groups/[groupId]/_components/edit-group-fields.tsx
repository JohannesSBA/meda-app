import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { GROUPS_COPY } from "@/lib/groups-copy";
import { GROUP_AREA_MAX_LENGTH, GROUP_KINDS, GROUP_NAME_MAX_LENGTH, type GroupKind } from "@/lib/groups/rules";
import type { Locale } from "@/lib/i18n/locales";


/** The group's name, kind and area, filled in for an organizer to change. */
export function EditGroupFields({ name, kind, area, locale }: { name: string; kind: GroupKind; area: string; locale: Locale }) {
  const groups = GROUPS_COPY[locale];
  const copy = groups.form;
  return (
    <>
      <div className="grid gap-2">
        <label htmlFor="edit-group-name" className={LABEL}>
          {copy.name}
        </label>
        <input id="edit-group-name" name="name" required maxLength={GROUP_NAME_MAX_LENGTH} defaultValue={name} className={FIELD} />
      </div>
      <fieldset className="grid gap-2">
        <legend className={`${LABEL} mb-2`}>{copy.kind}</legend>
        {GROUP_KINDS.map((option) => (
          <label key={option} className="flex items-start gap-3 text-base">
            <input type="radio" name="kind" value={option} defaultChecked={option === kind} className="mt-1 size-5 accent-clay" />
            <span className="grid">
              <span className="font-medium">{groups.kinds[option].label}</span>
              <span className="text-sm text-muted">{groups.kinds[option].hint}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <div className="grid gap-2">
        <label htmlFor="edit-group-area" className={LABEL}>
          {copy.area}
        </label>
        <input id="edit-group-area" name="area" maxLength={GROUP_AREA_MAX_LENGTH} defaultValue={area} className={FIELD} />
      </div>
    </>
  );
}
