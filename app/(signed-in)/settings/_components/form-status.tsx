import { ERROR_BOX } from "@/app/auth/_components/field-styles";
import type { SettingsFormState } from "@/app/(signed-in)/settings/actions";

/** The notice or error a settings form shows after a submit. */
export function FormStatus({ state, errorId }: { state: SettingsFormState; errorId: string }) {
  if (state && "error" in state) {
    return (
      <p id={errorId} role="alert" className={ERROR_BOX}>
        {state.error}
      </p>
    );
  }
  return (
    <p aria-live="polite" className="text-base empty:hidden">
      {state?.notice}
    </p>
  );
}
