"use client";
import { FeatureGate, useFeature } from "@/components/feature-flags/provider";
import { BOOKING_COPY } from "@/lib/booking-copy";

import { useActionState, useState } from "react";
import { LocationPicker } from "@/app/(app)/events/new/_components/location-picker";
import { ScopeChoice } from "@/app/(partner)/partner/events/_components/scope-choice";
import { RepeatChoice } from "@/app/(partner)/partner/events/new/_components/repeat-choice";
import { FIELD, LABEL } from "@/app/auth/_components/field-styles";
import { ActionDock } from "@/components/ui/action-dock";
import { ActionButton } from "@/components/ui/action-button";
import { ActionToast } from "@/components/ui/toaster";
import { EVENT_FORM_COPY } from "@/lib/event-form-copy";
import { categoryName, EVENT_CATEGORIES, kindName } from "@/lib/events/categories";
import { EVENT_VISIBILITIES, type EventVisibility } from "@/lib/events/visibility";
import { useLocale } from "@/lib/i18n/locale-context";
import type { MapTiles } from "@/lib/maps/tiles";
import { EVENT_PAYMENTS, type EventPayment } from "@/lib/events/payment";
import type { RepeatValues } from "@/lib/series/form";
import type { SeriesScope } from "@/lib/series/rules";
import { SERIES_COPY } from "@/lib/series-copy";
import { etbToSantim, NEW_EVENT_LIMITS, type NewEventField, type NewEventFormState } from "@/lib/events/new-event";

const ERROR = "text-sm font-medium text-clay";

type NewEventFormProps = {
  action: (previous: NewEventFormState, formData: FormData) => Promise<NewEventFormState>;
  /** Where the location map's tiles come from. */
  tiles: MapTiles;
  /** Today's date in Addis Ababa, the earliest the date picker offers. */
  minDate: string;
  /** Starting values, when editing an event that exists (issue #32), copying one (MED-57) or adding a partner's first one at its venue (MED-80). */
  initial?: Partial<Record<NewEventField, string>>;
  /** Button words; "Publish event" by default. */
  submitLabels?: { idle: string; pending: string };
  /** The group this is a game of, when an organizer schedules one from the group's page (issue #34). */
  group?: { id: string; name: string };
  /** Who the event is shown to, for a partner's events only (MED-19): without it, neither this nor how guests pay (MED-35) is offered. */
  visibility?: EventVisibility;
  /** The pitches and rooms a partner can put it on (MED-58). Not asked when there are none. */
  spaces?: readonly { id: string; name: string }[];
  /** False while the public side is off (MED-59), when every event is private whatever they'd pick. */
  canChooseVisibility?: boolean;
  /** Whether it can repeat (MED-53): a partner's new event, while recurring events are on. */
  canRepeat?: boolean;
  /** When editing a date of a series: later dates can change with it (MED-54). `repeat` is missing while recurring events are off, and then their days can't change. */
  series?: { repeat?: RepeatValues };
  /** The form is the whole screen, so on phones its button stays within reach. */
  isDocked?: boolean;
};

/** Props an input needs to show its label, hint and error together. */
function described(field: NewEventField, state: NewEventFormState, hasHint: boolean) {
  const error = state?.errors[field];
  const ids = [hasHint ? `${field}-hint` : null, error ? `${field}-error` : null].filter(Boolean).join(" ");
  return { "aria-invalid": error ? true : undefined, "aria-describedby": ids || undefined };
}

function FieldMessage({ field, state, hint }: { field: NewEventField; state: NewEventFormState; hint?: string }) {
  const error = state?.errors[field];
  return (
    <>
      {hint ? (
        <p id={`${field}-hint`} className="text-sm text-muted">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={`${field}-error`} className={ERROR}>
          {error}
        </p>
      ) : null}
    </>
  );
}

/**
 * Who can see a partner's event. Keyed by `initial` where it's used, so React's form reset after an
 * action lands on the choice just sent; the state keeps radios from slipping back to it on the next pick.
 */
function VisibilityChoice({ initial }: { initial: EventVisibility }) {
  const [chosen, setChosen] = useState(initial);
  const copy = EVENT_FORM_COPY[useLocale()].visibility;
  return (
    <fieldset className="grid gap-1 border-t border-rule pt-6">
      <legend className="float-left text-lg font-semibold">{copy.legend}</legend>
      {EVENT_VISIBILITIES.map((option) => (
        <label key={option} className="flex items-start gap-3 py-2 text-base">
          <input type="radio" name="visibility" value={option} checked={option === chosen} onChange={() => setChosen(option)} aria-describedby={`visibility-${option}-hint`} className="mt-1 size-5 shrink-0 accent-ink" />
          <span className="grid gap-0.5">
            <span className="font-medium">{copy.options[option].label}</span>
            <span id={`visibility-${option}-hint`} className="text-sm text-muted">
              {copy.options[option].hint}
            </span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}

/**
 * How guests pay a partner's event (MED-35). While online payments are off, only an event already sold that way keeps it. */
function PaymentChoice({ chosen, onChoose, state }: { chosen: EventPayment; onChoose: (payment: EventPayment) => void; state: NewEventFormState }) {
  const locale = useLocale();
  const copy = EVENT_FORM_COPY[locale].payment;
  const canSellOnline = useFeature("chapa_payments");
  return (
    <fieldset className="grid gap-1" {...described("payment", state, false)}>
      <legend className={LABEL}>{copy.legend}</legend>
      {EVENT_PAYMENTS.toReversed().map((option) => {
        const isOff = option === "online" && !canSellOnline;
        return (
          <label key={option} className="flex items-start gap-3 py-2 text-base">
            <input
              // React resets the form after an action, which picks each radio's default: keep that at the choice made.
              ref={(radio) => {
                if (radio) radio.defaultChecked = option === chosen;
              }}
              type="radio"
              name="payment"
              value={option}
              checked={option === chosen}
              disabled={isOff}
              onChange={() => onChoose(option)}
              aria-describedby={`payment-${option}-hint`}
              className="mt-1 size-5 shrink-0 accent-ink"
            />
            <span className="grid gap-0.5">
              <span className="font-medium">{copy.options[option].label}</span>
              <span id={`payment-${option}-hint`} className="text-sm text-muted">
                {isOff ? BOOKING_COPY[locale].paymentsUnavailable : copy.options[option].hint}
              </span>
            </span>
          </label>
        );
      })}
      <FieldMessage field="payment" state={state} />
    </fieldset>
  );
}

/**
 * "Host an event": what, where (with a map pin), when, price and spots. Checked again on the
 * server. Also the host's edit form, started from `initial`.
 */
export function NewEventForm({ action, tiles, minDate, initial, submitLabels, group, visibility, canChooseVisibility = true, spaces = [], canRepeat = false, series, isDocked = false }: NewEventFormProps) {
  const locale = useLocale();
  const copy = EVENT_FORM_COPY[locale];
  const [state, formAction, isPending] = useActionState(action, null);
  const value = (field: NewEventField) => state?.values[field] ?? initial?.[field];
  const fields = copy.fields;
  // Lives outside the payments gate, so a price already typed is never swapped for the default (free)
  // when the gate closes; the server refuses new paid events while payments are off.
  const [price, setPrice] = useState(initial?.priceEtb ?? "0");
  const isPartner = visibility !== undefined;
  // A free event has no way to pay, so a partner that puts a price on one starts from paying directly.
  const [payment, setPayment] = useState<EventPayment>(initial?.payment === "online" && initial.priceEtb !== "0" ? "online" : "direct");
  const [scope, setScope] = useState<SeriesScope>("one");
  const isLater = scope === "later";
  const priceField = (
    <>
      <label htmlFor="priceEtb" className={LABEL}>
        {fields.priceEtb.label}
      </label>
      <input id="priceEtb" name="priceEtb" type="text" inputMode="decimal" value={price} onChange={(event) => setPrice(event.target.value)} className={`${FIELD} tabular-nums`} {...described("priceEtb", state, true)} />
      <FieldMessage field="priceEtb" state={state} hint={fields.priceEtb.hint} />
    </>
  );

  const submit = (
    <ActionButton type="submit" disabled={isPending} className={isDocked ? undefined : "justify-self-start"}>
      {isPending ? (submitLabels?.pending ?? copy.submitting) : (submitLabels?.idle ?? copy.submit)}
    </ActionButton>
  );

  return (
    <form action={formAction} className="grid gap-8" noValidate>
      {/* What went wrong overall is a toast; each field's own error stays beside it (issue #102). */}
      <ActionToast state={state} read={(result) => result && { kind: "error", text: result.formError ?? copy.errors.summary }} />

      {series ? <ScopeChoice id="edit" legend={SERIES_COPY[locale].change.editLegend} hints={SERIES_COPY[locale].change.editHints} chosen={scope} onChoose={setScope} /> : null}

      <section className="grid gap-5">
        <div className="grid gap-2">
          <label htmlFor="title" className={LABEL}>
            {fields.title.label}
          </label>
          <input id="title" name="title" type="text" maxLength={NEW_EVENT_LIMITS.titleMax} defaultValue={value("title")} className={FIELD} {...described("title", state, true)} />
          <FieldMessage field="title" state={state} hint={fields.title.hint} />
        </div>
        <div className="grid gap-2">
          <label htmlFor="kind" className={LABEL}>
            {fields.kind.label}
          </label>
          {/* Keyed by the returned value: React's form reset after an action keeps a mounted select's
              first default, so a failed submit would otherwise drop the choice. */}
          <select key={`kind-${value("kind") ?? ""}`} id="kind" name="kind" defaultValue={value("kind") ?? ""} className={FIELD} {...described("kind", state, false)}>
            <option value="" disabled>
              {fields.kind.placeholder}
            </option>
            {EVENT_CATEGORIES.map((category) => (
              <optgroup key={category.id} label={categoryName(category, locale)}>
                {category.kinds.map((kind) => (
                  <option key={kind} value={kind}>
                    {kindName(kind, locale)}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <FieldMessage field="kind" state={state} />
        </div>
      </section>

      <section className="grid gap-5">
        <div className="grid gap-5 md:grid-cols-2">
          <div className="grid content-start gap-2">
            <label htmlFor="venue" className={LABEL}>
              {fields.venue.label}
            </label>
            <input id="venue" name="venue" type="text" maxLength={NEW_EVENT_LIMITS.venueMax} defaultValue={value("venue")} className={FIELD} {...described("venue", state, true)} />
            <FieldMessage field="venue" state={state} hint={fields.venue.hint} />
          </div>
          <div className="grid content-start gap-2">
            <label htmlFor="area" className={LABEL}>
              {fields.area.label}
            </label>
            <input id="area" name="area" type="text" maxLength={NEW_EVENT_LIMITS.areaMax} defaultValue={value("area")} className={FIELD} {...described("area", state, true)} />
            <FieldMessage field="area" state={state} hint={fields.area.hint} />
          </div>
        </div>
        {spaces.length > 0 ? (
          <div className="grid gap-2">
            <label htmlFor="spaceId" className={LABEL}>
              {fields.spaceId.label}
            </label>
            <select key={`space-${value("spaceId") ?? ""}`} id="spaceId" name="spaceId" defaultValue={value("spaceId") ?? ""} className={FIELD} {...described("spaceId", state, true)}>
              <option value="">{fields.spaceId.none}</option>
              {spaces.map(({ id, name }) => (
                <option key={id} value={id}>
                  {name}
                </option>
              ))}
            </select>
            <FieldMessage field="spaceId" state={state} hint={fields.spaceId.hint} />
          </div>
        ) : null}
        <LocationPicker
          tiles={tiles}
          // A failed submit remounts the picker with what was typed.
          key={`${value("latitude") ?? ""},${value("longitude") ?? ""}`}
          defaultValue={{ latitude: value("latitude") ?? "", longitude: value("longitude") ?? "" }}
          error={state?.errors.latitude}
        />
      </section>

      <section className={`grid gap-5 ${isLater ? "md:grid-cols-2" : "md:grid-cols-3"}`}>
        {isLater ? (
          // Each date keeps its own day; which days they fall on is chosen below.
          <input type="hidden" name="date" value={initial?.date} />
        ) : (
          <div className="grid content-start gap-2">
            <label htmlFor="date" className={LABEL}>
              {fields.date.label}
            </label>
            <input id="date" name="date" type="date" min={minDate} defaultValue={value("date")} className={FIELD} {...described("date", state, false)} />
            <FieldMessage field="date" state={state} />
          </div>
        )}
        <div className="grid content-start gap-2">
          <label htmlFor="time" className={LABEL}>
            {fields.time.label}
          </label>
          <input id="time" name="time" type="time" step={900} defaultValue={value("time")} className={FIELD} {...described("time", state, false)} />
          <FieldMessage field="time" state={state} />
        </div>
        <div className="grid content-start gap-2">
          <label htmlFor="durationMinutes" className={LABEL}>
            {fields.durationMinutes.label}
          </label>
          <select key={`duration-${value("durationMinutes") ?? ""}`} id="durationMinutes" name="durationMinutes" defaultValue={value("durationMinutes") ?? "90"} className={FIELD} {...described("durationMinutes", state, false)}>
            {NEW_EVENT_LIMITS.durations.map((minutes) => (
              <option key={minutes} value={minutes}>
                {copy.duration(minutes)}
              </option>
            ))}
          </select>
          <FieldMessage field="durationMinutes" state={state} />
        </div>
      </section>

      {isLater && series?.repeat ? <RepeatChoice key={JSON.stringify(state?.repeat?.values ?? series.repeat)} state={state?.repeat} initial={series.repeat} /> : null}
      {canRepeat ? <RepeatChoice key={JSON.stringify(state?.repeat?.values)} state={state?.repeat} /> : null}

      <section className="grid gap-5 md:grid-cols-2">
        <div className="grid content-start gap-2">
          {isPartner ? (
            priceField
          ) : (
            <FeatureGate feature="chapa_payments" fallback={<><input type="hidden" name="priceEtb" value={price} /><p className="text-base text-muted">{BOOKING_COPY[locale].paymentsUnavailable}</p></>}>
              {priceField}
            </FeatureGate>
          )}
        </div>
        <div className="grid content-start gap-2">
          <label htmlFor="capacity" className={LABEL}>
            {fields.capacity.label}
          </label>
          <input
            id="capacity"
            name="capacity"
            type="number"
            inputMode="numeric"
            min={NEW_EVENT_LIMITS.capacityMin}
            max={NEW_EVENT_LIMITS.capacityMax}
            defaultValue={value("capacity") ?? "10"}
            className={`${FIELD} tabular-nums`}
            {...described("capacity", state, true)}
          />
          <FieldMessage field="capacity" state={state} hint={fields.capacity.hint} />
        </div>
        {isPartner && price.trim() !== "" && etbToSantim(price.trim()) !== 0 ? (
          <div className="md:col-span-2">
            <PaymentChoice chosen={payment} onChoose={setPayment} state={state} />
          </div>
        ) : null}
      </section>

      {group ? (
        <fieldset className="grid gap-3 border-t border-rule pt-6">
          <legend className="text-lg font-semibold">{copy.group.legend(group.name)}</legend>
          <input type="hidden" name="groupId" value={group.id} />
          <label className="flex items-start gap-3 text-base">
            <input
              type="checkbox"
              name="membersOnly"
              value="yes"
              defaultChecked={state?.membersOnly ?? false}
              className="mt-1 size-5 accent-ink"
            />
            <span className="grid gap-0.5">
              <span className="font-medium">{copy.group.membersOnly}</span>
              <span className="text-sm text-muted">{copy.group.membersOnlyHint}</span>
            </span>
          </label>
        </fieldset>
      ) : null}

      {visibility && canChooseVisibility ? <VisibilityChoice key={state?.visibility ?? visibility} initial={state?.visibility ?? visibility} /> : null}

      {isDocked ? <ActionDock>{submit}</ActionDock> : submit}
    </form>
  );
}
