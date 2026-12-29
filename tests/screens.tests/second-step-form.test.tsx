import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { SecondStepForm } from "@/app/auth/second-step/_components/second-step-form";
import type { AuthFormState } from "@/lib/auth/forms";
import { SECOND_STEP_COPY } from "@/lib/auth/second-step-copy";
import { findToast, queryToast, renderWithToaster } from "@/tests/support/test-toasts";

const copy = SECOND_STEP_COPY.en.challenge;

it("shows a code it can't read beside the field, and a refused one as a toast (MED-44)", async () => {
  const action = vi
    .fn<(previous: AuthFormState, formData: FormData) => Promise<AuthFormState>>()
    .mockResolvedValueOnce({ error: "Not a code", field: "code", values: {} })
    .mockResolvedValue({ error: "Wrong code", values: {} });
  renderWithToaster(<SecondStepForm action={action} />);
  const submit = screen.getByRole("button", { name: copy.submit });

  await userEvent.click(submit);
  expect(await screen.findByText("Not a code")).toBeInTheDocument();
  expect(screen.getByLabelText(copy.code)).toHaveAccessibleDescription(`${copy.hint} Not a code`);
  expect(queryToast("Not a code")).toBeNull();

  await userEvent.click(submit);
  expect(await findToast("Wrong code")).toBeInTheDocument();
  expect(screen.queryByText("Not a code")).toBeNull();
});
