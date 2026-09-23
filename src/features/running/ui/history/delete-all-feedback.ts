/**
 * What the history says after "delete all", matching exactly what was deleted: the runs of the account (device and
 * online) when signed in, the runs made without an account on this device when signed out. Nothing at all when the
 * browser session turned out to be another account.
 */
export interface DeleteAllOutcome {
  serverFailed: boolean;
  accountMismatch?: boolean;
  skipped: number;
}

export type DeleteAllMessage = "delete_all_account_mismatch" | "delete_all_server_failed" | "delete_all_done" | "delete_all_done_local";

export function deleteAllFeedback(
  outcome: DeleteAllOutcome,
  localOnly: boolean,
): { tone: "ok" | "warn" | "error"; message: DeleteAllMessage; skipped: number } {
  if (outcome.accountMismatch) return { tone: "error", message: "delete_all_account_mismatch", skipped: 0 };
  const skipped = outcome.skipped > 0 ? outcome.skipped : 0;
  if (outcome.serverFailed) return { tone: "warn", message: "delete_all_server_failed", skipped };
  return { tone: skipped > 0 ? "warn" : "ok", message: localOnly ? "delete_all_done_local" : "delete_all_done", skipped };
}
