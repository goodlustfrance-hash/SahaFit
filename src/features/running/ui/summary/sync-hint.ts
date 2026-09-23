import type { SyncState } from "../../model/types";

/**
 * Sentence under the sync badge of a run:
 * - "attach": a guest run (recorded without an account) seen while signed in: it can be saved in the account right
 *   here (asking to sign in would do nothing, the runner already is);
 * - "sign_in": a guest run seen while signed out: signing in is the way to keep it in an account;
 * - "pending" / "error": a run of the account not sent yet, or refused by the server for now.
 */
export type DetailSyncHint = "attach" | "sign_in" | "pending" | "error" | null;

export function detailSyncHint(run: { ownerId: string | null; syncState: SyncState }, viewerId: string | null): DetailSyncHint {
  if (run.ownerId === null) {
    if (viewerId !== null) return "attach";
    return run.syncState === "local" ? "sign_in" : null;
  }
  if (run.syncState === "pending") return "pending";
  if (run.syncState === "error") return "error";
  return null;
}
