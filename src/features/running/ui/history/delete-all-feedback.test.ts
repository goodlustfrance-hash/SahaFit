import { describe, expect, it } from "vitest";

import { runningHistoryFr } from "../../i18n/running-history.fr";
import { deleteAllFeedback } from "./delete-all-feedback";

describe("deleteAllFeedback", () => {
  it("says what was deleted: the account's runs when signed in, the runs without account when signed out", () => {
    expect(deleteAllFeedback({ serverFailed: false, skipped: 0 }, false)).toEqual({ tone: "ok", message: "delete_all_done", skipped: 0 });
    expect(deleteAllFeedback({ serverFailed: false, skipped: 0 }, true)).toEqual({ tone: "ok", message: "delete_all_done_local", skipped: 0 });
    expect(deleteAllFeedback({ serverFailed: true, skipped: 1 }, false)).toEqual({ tone: "warn", message: "delete_all_server_failed", skipped: 1 });
  });

  it("says that nothing was deleted when the browser session is another account", () => {
    expect(deleteAllFeedback({ serverFailed: false, accountMismatch: true, skipped: 0 }, false)).toMatchObject({
      tone: "error",
      message: "delete_all_account_mismatch",
    });
  });

  it("never promises a device-wide deletion in the confirmation texts", () => {
    // Signed in: the account's runs only, guest runs and other accounts untouched; signed out: guest runs only
    expect(runningHistoryFr.data.delete_all_text).toContain("sans compte");
    expect(runningHistoryFr.data.delete_all_text).toContain("autres comptes");
    expect(runningHistoryFr.data.delete_all_text_local).toContain("faites sans compte");
    expect(runningHistoryFr.data.delete_all_text_local).not.toMatch(/^Toutes les courses/);
  });
});
