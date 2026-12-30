import { FIELD } from "@/app/auth/_components/field-styles";
import { ActionButton } from "@/components/ui/action-button";

/** Finds what an admin wants to act on. The words stay in the address, so the results survive a reload. */
export function AdminSearch({ action, label, hint, submit, query }: { action: string; label: string; hint?: string; submit: string; query: string }) {
  return (
    <form role="search" aria-label={label} action={action} className="grid gap-1.5">
      <label htmlFor="admin-search" className="text-base font-medium">
        {label}
      </label>
      <div className="flex gap-2">
        <input id="admin-search" type="search" name="q" defaultValue={query} maxLength={100} aria-describedby={hint ? "admin-search-hint" : undefined} className={`${FIELD} min-w-0 flex-1`} />
        <ActionButton type="submit" variant="quiet">
          {submit}
        </ActionButton>
      </div>
      {hint ? (
        <p id="admin-search-hint" className="text-sm text-muted">
          {hint}
        </p>
      ) : null}
    </form>
  );
}
