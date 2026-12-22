"use server";

import { notFound, redirect } from "next/navigation";
import { isAdmin } from "@/lib/admin/access";
import { getSignedInUser } from "@/lib/auth/server";
import { withErrorReporting } from "@/lib/errors";
import type { RefundNotice } from "@/lib/payments/rules";
import { checkRefund, recordManualRefund, refundPayment, retryRefund } from "@/lib/payments/service";
import { ADMIN_ROUTES } from "@/lib/routes";

/** The signed-in admin's id; anyone else, signed out too, gets the same 404 as a page that doesn't exist. */
async function requireAdminId(): Promise<string> {
  const user = await getSignedInUser();
  if (!user || !(await isAdmin(user.id))) notFound();
  return user.id;
}

function paymentIdFrom(formData: FormData): string {
  const id = formData.get("paymentId");
  return typeof id === "string" ? id : "";
}

function showNotice(notice: RefundNotice): never {
  redirect(`${ADMIN_ROUTES.refunds}?${new URLSearchParams({ notice })}`);
}

/** Refunds the payment through Chapa's refund API. */
export const refundWithChapaAction = withErrorReporting(
  (formData: FormData) => ({ operation: "admin.refund_chapa", details: { paymentId: formData.get("paymentId") } }),
  async (formData: FormData): Promise<void> => {
    const adminId = await requireAdminId();
    showNotice(await refundPayment({ paymentId: paymentIdFrom(formData), adminId, now: new Date() }));
  },
);

/** Sends a refund Chapa never clearly answered again. */
export const retryRefundAction = withErrorReporting(
  (formData: FormData) => ({ operation: "admin.refund_retry", details: { paymentId: formData.get("paymentId") } }),
  async (formData: FormData): Promise<void> => {
    const adminId = await requireAdminId();
    showNotice(await retryRefund({ paymentId: paymentIdFrom(formData), adminId, now: new Date() }));
  },
);

/** Asks Chapa whether the refund it was sent is done. */
export const checkRefundAction = withErrorReporting(
  (formData: FormData) => ({ operation: "admin.refund_check", details: { paymentId: formData.get("paymentId") } }),
  async (formData: FormData): Promise<void> => {
    await requireAdminId();
    showNotice(await checkRefund({ paymentId: paymentIdFrom(formData), now: new Date() }));
  },
);

/** Records a refund the admin made by hand in Chapa's dashboard. */
export const markRefundedAction = withErrorReporting(
  (formData: FormData) => ({ operation: "admin.refund_manual", details: { paymentId: formData.get("paymentId") } }),
  async (formData: FormData): Promise<void> => {
    const adminId = await requireAdminId();
    showNotice(await recordManualRefund({ paymentId: paymentIdFrom(formData), adminId, now: new Date() }));
  },
);
