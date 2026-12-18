"use client";

import { useState } from "react";
import { isSoldOut, type EventDay } from "@/lib/events/rules";
import { ADDIS_ABABA_ZONE_LABEL, formatEtb, formatTime } from "@/lib/format";
import { LANDING_COPY } from "@/lib/landing-copy";

type DayScheduleProps = {
  days: EventDay[];
};

const ALL = "all";
const copy = LANDING_COPY.schedule;

/** Events grouped by day, with buttons to show one day at a time. */
export function DaySchedule({ days }: DayScheduleProps) {
  const [selected, setSelected] = useState<string>(ALL);
  const visible = selected === ALL ? days : days.filter((day) => day.key === selected);
  const options = [{ key: ALL, label: copy.allDays }, ...days.map((d) => ({ key: d.key, label: d.weekday }))];

  return (
    <div className="grid gap-8">
      <div role="group" aria-label="Show day" className="flex flex-wrap gap-2">
        {options.map((option) => {
          const isActive = option.key === selected;
          return (
            <button
              key={option.key}
              type="button"
              aria-pressed={isActive}
              onClick={() => setSelected(option.key)}
              className={`min-h-11 rounded-lg px-4 text-base font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink ${
                isActive ? "bg-ink text-paper" : "ring-1 ring-rule ring-inset hover:bg-rule/50"
              }`}
            >
              {option.label}
            </button>
          );
        })}
      </div>

      <div className="grid gap-10">
        {visible.map((day) => (
          <section key={day.key} aria-labelledby={`day-${day.key}`} className="grid gap-3">
            <h3 id={`day-${day.key}`} className="font-title text-2xl md:text-3xl">
              {day.weekday}
            </h3>
            <ul className="grid">
              {day.events.map((event) => {
                const full = isSoldOut(event);
                return (
                  <li
                    key={event.id}
                    className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-5 wrap-anywhere gap-y-1 border-t border-rule py-4 md:grid-cols-[7rem_2fr_1.5fr_1fr_7rem] md:items-baseline"
                  >
                    <p className="font-medium tabular-nums">
                      {formatTime(event.startsAt)}
                      <span className="block text-sm text-muted">{ADDIS_ABABA_ZONE_LABEL}</span>
                    </p>
                    <div>
                      <p className="text-lg leading-snug font-medium">{event.title}</p>
                      <p className="text-sm text-muted">{event.kind}</p>
                    </div>
                    <p className="col-start-2 text-muted md:col-start-auto">
                      {event.venue}, {event.area}
                    </p>
                    <p
                      className={`col-start-2 text-sm md:col-start-auto md:text-base ${full ? "font-medium text-clay" : "text-muted"}`}
                    >
                      {full ? copy.soldOut : copy.spotsLeft(event.spotsLeft)}
                    </p>
                    <p className="col-start-2 font-medium tabular-nums md:col-start-auto md:text-right">
                      {formatEtb(event.priceSantim)}
                    </p>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
