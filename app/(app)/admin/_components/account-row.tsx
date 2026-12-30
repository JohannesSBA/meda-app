import { AdminReasonForm } from "@/app/(app)/admin/_components/admin-reason-form";
import { AskFirst } from "@/app/(app)/admin/_components/ask-first";
import { banAccountAction, changeHostSellingAction, deleteAccountAction, unbanAccountAction, viewAsAction } from "@/app/(app)/admin/actions";
import { ActionButton } from "@/components/ui/action-button";
import { ListRow } from "@/components/ui/list-row";
import { ADMIN_COPY } from "@/lib/admin-copy";
import type { AdminAccount } from "@/lib/admin/queries";
import { adminMoment } from "@/lib/admin/when";
import { formatShortDate } from "@/lib/format";
import type { HostSellingChange } from "@/lib/hosts/service";
import type { Locale } from "@/lib/i18n/locales";

type AccountRowProps = { account: AdminAccount; adminId: string; query: string; isOpen: boolean; locale: Locale; now: Date };

/** One button that changes a host's selling (issue #83). */
function SellingForm({ account, query, change, label, children }: { account: AdminAccount; query: string; change: HostSellingChange; label: string; children: string }) {
  return (
    <form action={changeHostSellingAction}>
      <input type="hidden" name="userId" value={account.userId} />
      <input type="hidden" name="q" value={query} />
      <input type="hidden" name="change" value={change} />
      {/* Approval is for the account the admin is looking at; a replaced one isn't approved. */}
      {change === "approve-split" && account.payoutAccount ? <input type="hidden" name="subaccountId" value={account.payoutAccount.subaccountId} /> : null}
      <ActionButton type="submit" variant="quiet" aria-label={label}>
        {children}
      </ActionButton>
    </form>
  );
}

/** One account found by a search. Opened, it shows what Meda knows and what an admin can do about it. */
export function AccountRow({ account, adminId, query, isOpen, locale, now }: AccountRowProps) {
  const c = ADMIN_COPY[locale].accounts;
  const holdUntil = account.payoutAccount?.holdUntil ?? null;
  const onHold = holdUntil !== null && now < holdUntil;
  const protectedAccount = account.userId === adminId || account.isAdmin;
  const tag = account.ban ? c.bannedTag : account.userId === adminId ? c.youTag : account.isAdmin ? c.adminTag : null;
  return (
    <ListRow
      label={account.name}
      isOpen={isOpen}
      onlyOneOf="admin-results"
      title={account.name}
      detail={<span className="break-all">{account.email}</span>}
      value={tag}
      opens={
        <>
        <div className="grid gap-1 text-base break-words text-muted">
          {account.ban ? <p className="text-ink">{c.bannedOn(formatShortDate(account.ban.bannedAt.toISOString(), locale), account.ban.reason)}</p> : null}
          <p>
            {account.payoutAccount
              ? `${c.payoutAccount(account.payoutAccount.accountName, account.payoutAccount.bankName)} · ${account.payoutAccount.splitApproved ? c.paidAtCheckout : c.paidAfterEvents}`
              : c.noPayoutAccount}
            {" · "}
            {onHold ? `${c.newBankAccount(adminMoment(holdUntil, locale))} · ` : null}
            {account.capsLifted || account.payoutAccount?.splitApproved ? c.capsOff : c.capsOn}
          </p>
          <p className="font-mono text-sm break-all">{account.userId}</p>
        </div>
        {protectedAccount ? (
          <p className="text-sm text-muted">{c.adminNote}</p>
        ) : (
          <>
          <div className="flex flex-wrap items-start gap-2">
            {/* A banned account counts as signed out, so there's nothing to view as them. */}
            {account.ban ? null : (
              <form action={viewAsAction}>
                <input type="hidden" name="userId" value={account.userId} />
                <input type="hidden" name="q" value={query} />
                <ActionButton type="submit" variant="quiet" aria-label={c.viewAsLabel(account.name)}>
                  {c.viewAs}
                </ActionButton>
              </form>
            )}
            {account.ban ? (
              <form action={unbanAccountAction}>
                <input type="hidden" name="userId" value={account.userId} />
                <input type="hidden" name="q" value={query} />
                <ActionButton type="submit" variant="quiet" aria-label={c.unbanLabel(account.name)}>
                  {c.unban}
                </ActionButton>
              </form>
            ) : null}
            {account.payoutAccount?.splitApproved ? (
              <SellingForm account={account} query={query} change="revoke-split" label={c.revokeSplitLabel(account.name)}>
                {c.revokeSplit}
              </SellingForm>
            ) : account.payoutAccount && !account.ban && !onHold ? (
              <SellingForm account={account} query={query} change="approve-split" label={c.approveSplitLabel(account.name)}>
                {c.approveSplit}
              </SellingForm>
            ) : null}
            {account.capsLifted ? (
              <SellingForm account={account} query={query} change="restore-caps" label={c.restoreCapsLabel(account.name)}>
                {c.restoreCaps}
              </SellingForm>
            ) : account.ban ? null : (
              <SellingForm account={account} query={query} change="lift-caps" label={c.liftCapsLabel(account.name)}>
                {c.liftCaps}
              </SellingForm>
            )}
          </div>
          <div className="grid w-full justify-items-start">
            {account.ban ? null : (
              <AskFirst summary={c.ban} label={c.banLabel(account.name)} help={c.banHelp}>
                <AdminReasonForm action={banAccountAction} hidden={{ userId: account.userId, q: query }} submit={c.banSubmit} />
              </AskFirst>
            )}
            <AskFirst summary={c.delete} label={c.deleteLabel(account.name)} help={c.deleteHelp}>
              <AdminReasonForm action={deleteAccountAction} hidden={{ userId: account.userId, q: query }} confirmName={account.name} submit={c.deleteSubmit} />
            </AskFirst>
          </div>
          </>
        )}
        </>
      }
    />
  );
}
