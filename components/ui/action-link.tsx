import type { ComponentProps } from "react";
import { actionClassName, type ActionVariant } from "@/components/ui/action-styles";

type ActionLinkProps = ComponentProps<"a"> & {
  variant?: ActionVariant;
};

/** A link styled as an action. Use for in-page anchors and routes alike. */
export function ActionLink({ variant = "primary", className, ...props }: ActionLinkProps) {
  return <a className={actionClassName(variant, className)} {...props} />;
}
