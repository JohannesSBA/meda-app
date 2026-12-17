import type { ComponentProps } from "react";
import { actionClassName, type ActionVariant } from "@/components/ui/action-styles";

type ActionButtonProps = ComponentProps<"button"> & {
  variant?: ActionVariant;
};

/** A button that looks like ActionLink. Use for form submits. */
export function ActionButton({ variant = "primary", className, type = "button", ...props }: ActionButtonProps) {
  return (
    <button
      type={type}
      className={actionClassName(variant, ["disabled:cursor-wait disabled:opacity-70", className].filter(Boolean).join(" "))}
      {...props}
    />
  );
}
