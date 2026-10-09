"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { hasIds, mergeFeedIds, NO_LOCAL_READS, unreadFeedIds, withLocalReads } from "./bell-view";
import { browserStorage, loadPendingReads, NO_PENDING_READS, savePendingReads } from "./bell-read.local";

import type { BellFeed, MarkReadRequest, NotificationsResponse } from "../model/bell";
import type { FeedIds, LocalReadMarks } from "./bell-view";

/** New notifications reach the bell within this delay while the app is open (and at once when the page gets the focus back) */
const REFRESH_MS = 60_000;

type Sent = "ok" | "rejected" | "failed";

async function postRead(body: MarkReadRequest): Promise<Sent> {
  try {
    const response = await fetch("/api/notifications/read", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (response.ok) return "ok";
    // A refused body or a session gone: sending it again would not do better
    return response.status === 400 || response.status === 401 ? "rejected" : "failed";
  } catch {
    return "failed";
  }
}

/** The ids of `list` that are not in `sent` */
const without = (list: readonly string[], sent: readonly string[]) => list.filter((id) => !sent.includes(id));

/**
 * The bell's data (GET /api/notifications in the page's language), refreshed every minute, on focus and when the
 * network comes back, with the read marks of this device on top: what the open bell shows is read at once on screen,
 * then on the server ({ all: true }). Without network the marks stay on the device and are sent again (by ids) at the
 * next answer of the server, so the count stays right offline and nothing comes back as new.
 */
export function useBellFeed(userId: string, locale: string) {
  const [initialPending] = useState(() => loadPendingReads(browserStorage(), userId));
  const [response, setResponse] = useState<NotificationsResponse | null>(null);
  // The last request failed (offline, server error): before a first answer the bell says so instead of "nothing new"
  const [failed, setFailed] = useState(false);
  // Read here and not yet in the server's answers: the "all" of the last opening, and what could not be sent
  const [local, setLocal] = useState<LocalReadMarks>({ ...NO_LOCAL_READS, ...initialPending });
  const pending = useRef<FeedIds>(initialPending);
  const fetchSeq = useRef(0);
  const appliedSeq = useRef(0);
  // The server marked everything read once the fetches up to this one were sent: the answers of later ones include it
  const confirmedAfterSeq = useRef<number | null>(null);
  const flushing = useRef(false);

  const setPending = useCallback(
    (next: FeedIds) => {
      pending.current = next;
      savePendingReads(browserStorage(), userId, next);
    },
    [userId],
  );

  /** The marks that could not be sent before: by ids, never "all" (what came in since was not seen). */
  const flushPending = useCallback(async () => {
    if (flushing.current || !hasIds(pending.current)) return;
    flushing.current = true;
    const sending = pending.current;
    const result = await postRead(sending);
    flushing.current = false;
    if (result === "failed") return;
    // What was added while the request was on its way is kept for the next time
    setPending({
      notificationIds: without(pending.current.notificationIds, sending.notificationIds),
      announcementIds: without(pending.current.announcementIds, sending.announcementIds),
    });
  }, [setPending]);

  const refresh = useCallback(async (): Promise<void> => {
    const seq = ++fetchSeq.current;
    try {
      const answer = await fetch(`/api/notifications?locale=${encodeURIComponent(locale)}`, { cache: "no-store" });
      if (!answer.ok) {
        setFailed(true);
        return;
      }
      const data = (await answer.json()) as NotificationsResponse;
      // An older request answering after a newer one changes nothing
      if (seq < appliedSeq.current) return;
      appliedSeq.current = seq;
      setResponse(data);
      setFailed(false);
      if (confirmedAfterSeq.current !== null && seq > confirmedAfterSeq.current) {
        // This answer already has the read marks: only those still to send stay on top
        confirmedAfterSeq.current = null;
        setLocal({ ...NO_LOCAL_READS, ...pending.current });
      }
      void flushPending();
    } catch {
      // Offline: the bell keeps what it had
      setFailed(true);
    }
  }, [flushPending, locale]);

  useEffect(() => {
    void refresh();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, REFRESH_MS);
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    window.addEventListener("online", onFocus);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("online", onFocus);
    };
  }, [refresh]);

  const view = useMemo(() => (response ? withLocalReads(response, local) : null), [local, response]);

  /**
   * The open bell shows `shown` (the view above): its unread items are read at once on screen, then on the server with
   * { all: true }, which also covers the unread notifications beyond the listed ones. Returns the ids that were unread,
   * for their marks while the panel stays open.
   */
  const markShownRead = useCallback(
    (shown: BellFeed | null): FeedIds => {
      const ids = shown ? unreadFeedIds(shown) : NO_PENDING_READS;
      if (!shown || (!hasIds(ids) && shown.unread === 0)) return ids;
      setLocal((current) => ({ ...mergeFeedIds(current, ids), all: true }));
      void postRead({ all: true }).then((result) => {
        if (result === "ok") {
          // Everything up to now is read on the server, the ids kept for later included
          setPending(NO_PENDING_READS);
          confirmedAfterSeq.current = fetchSeq.current;
          void refresh();
        } else if (result === "failed") {
          setPending(mergeFeedIds(pending.current, ids));
        }
      });
      return ids;
    },
    [refresh, setPending],
  );

  return { response: view, failed, refresh, markShownRead };
}
