/**
 * Errors about one input, shown under it (AGENTS.md §17: field errors stay inline, never in a
 * toast). Spread `fieldErrorProps(inputId, message, hintId)` on the input and render
 * `<FieldError of={inputId} message={message} />` below it.
 */
export function FieldError({ of, message }: { of: string; message: string | null }) {
  if (!message) return null;
  return (
    <p id={`${of}-error`} className="text-sm font-medium text-clay">
      {message}
    </p>
  );
}

/** Joins the ids an input is described by, leaving out the ones not shown. */
export function describedBy(...ids: (string | false | null | undefined)[]): string | undefined {
  return ids.filter(Boolean).join(" ") || undefined;
}

/** `aria-invalid` and `aria-describedby` for an input whose error `FieldError` shows. */
export function fieldErrorProps(inputId: string, message: string | null, hintId?: string) {
  return { "aria-invalid": message ? true : undefined, "aria-describedby": describedBy(hintId, message && `${inputId}-error`) };
}
