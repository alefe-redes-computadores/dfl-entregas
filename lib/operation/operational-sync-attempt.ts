/** Actual admitted initData attempts, scoped to the current runtime/account.
 * Manual refresh remains independent of automatic admission.
 * No persistence, polling or network.
 */
let last: { owner: string; at: number } | undefined;
export function noteOperationalSyncAttempt(owner: string | undefined, at: number): void {
  if (!owner || !Number.isFinite(at) || at <= 0) return;
  last = { owner, at };
}
export function lastOperationalSyncAttempt(owner: string | null | undefined): number {
  return owner && last?.owner === owner ? last.at : 0;
}
/** A delayed recovery is redundant if an actual attempt has started since
 * that recovery was requested. A new genuine reconnect remains eligible.
 */
export function supersededRecovery(owner: string | undefined, requestedAt: number): boolean {
  const attempt = lastOperationalSyncAttempt(owner);
  return attempt > 0 && attempt >= requestedAt;
}
