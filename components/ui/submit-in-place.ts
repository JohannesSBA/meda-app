import { startTransition, type FormEvent } from "react";

/**
 * Sends a form to its action and leaves the fields alone. Given to a form as `action`, React resets the
 * form once it has run, and a reset puts a controlled <select> back on its first option without telling
 * React: the next submit would send something other than what was picked. For a form's `onSubmit`.
 */
export function submitInPlace(action: (formData: FormData) => void) {
  return (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => action(formData));
  };
}
