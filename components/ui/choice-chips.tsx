import type { ReactNode } from "react";

type ChoiceChipsProps = {
  legend: string;
  name: string;
  value: string;
  options: readonly { value: string; text: string }[];
  /** What belongs to one of the choices, such as the date for "Pick a date". */
  children?: ReactNode;
};

/** A few choices of which one applies, all in view at once: a radio group that looks like chips. */
export function ChoiceChips({ legend, name, value, options, children }: ChoiceChipsProps) {
  return (
    <fieldset className="group/chips grid min-w-0 gap-2.5">
      <legend className="mb-2.5 text-base font-semibold">{legend}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <label
            key={option.value}
            className="inline-flex min-h-11 cursor-pointer items-center rounded-full bg-ink/8 px-4 text-base font-medium has-checked:bg-ink has-checked:text-paper has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-ink"
          >
            <input type="radio" name={name} value={option.value} defaultChecked={option.value === value} className="sr-only" />
            {option.text}
          </label>
        ))}
      </div>
      {children}
    </fieldset>
  );
}
