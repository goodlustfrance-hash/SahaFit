"use client";

import { useCallback, useEffect, useState } from "react";
import { Bell, ChevronDown, LoaderCircle } from "lucide-react";
import { useCurrentLocale, useI18n } from "locales/client";

import { useBellFeed } from "./use-bell-feed";
import { NotificationItem } from "./notification-item";
import { badgeText, bellBadgeCount, hasIds, mergeFeedIds, wantsBellOpen, withoutBellParam } from "./bell-view";
import { NO_PENDING_READS } from "./bell-read.local";
import { AnnouncementCard } from "./announcement-card";

import type { FeedIds } from "./bell-view";

import { cn } from "@/shared/lib/utils";
import { formatDate } from "@/shared/lib/date";
import { ChangelogNotificationBadge } from "@/features/release-notes/ui/changelog-notification-badge";
import { releaseNotes } from "@/features/release-notes/model/notes";
import { useChangelogNotification } from "@/features/release-notes/hooks/use-changelog-notification";
import { PushToggle } from "@/features/push/ui/push-toggle";
import { AlertsBellSection, useAlertsSeen } from "@/features/coach-alerts/ui/alerts-bell-section";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";

const SECTION_TITLE = "text-sm font-bold uppercase tracking-wide text-base-content/60";

/**
 * The header bell of every signed-in account. The red count adds the unread notifications and announcements (and,
 * for coaches and admins, the student alerts still to handle). The panel lists, in the reader's language: the student
 * alerts (coaches and admins, as before), the account's notifications, the SahaFit team's announcements and the app's
 * release notes. Opening it marks what it shows read; the marks of the new items stay until it closes. A push
 * notification about an announcement opens the page with ?bell=open, which opens the panel.
 *
 * `staff`: the session says coach or admin, so the alerts section is there before the first answer of the server.
 */
export function NotificationsBell({ userId, staff }: { userId: string; staff: boolean }) {
  const t = useI18n();
  const locale = useCurrentLocale();
  const { response, failed, refresh, markShownRead } = useBellFeed(userId, locale);
  const { seenAt, markSeen } = useAlertsSeen(userId);
  const releaseNotesBadge = useChangelogNotification();
  const [open, setOpen] = useState(false);
  // The panel's own refresh is done: what it shows is the latest, and can count as read
  const [ready, setReady] = useState(false);
  // Unread when they were shown: they keep their mark while the panel is open
  const [marked, setMarked] = useState<FeedIds>(NO_PENDING_READS);
  const [releaseNotesOpen, setReleaseNotesOpen] = useState(false);

  const handleOpenChange = useCallback(
    (next: boolean) => {
      setOpen(next);
      if (next) {
        setReady(false);
        // New release notes: their part is unfolded this time
        setReleaseNotesOpen(releaseNotesBadge.showBadge);
        releaseNotesBadge.markAsSeen();
        // What came in during the last minute is listed (and marked new) before the rest counts as read
        void refresh().finally(() => setReady(true));
      } else {
        markSeen();
        setMarked(NO_PENDING_READS);
      }
    },
    [markSeen, refresh, releaseNotesBadge],
  );
  const close = useCallback(() => handleOpenChange(false), [handleOpenChange]);

  // While the panel is open, what it shows is read: at the opening, then what the refreshes bring
  useEffect(() => {
    if (!open || !ready || !response) return;
    const ids = markShownRead(response);
    if (hasIds(ids)) setMarked((current) => mergeFeedIds(current, ids));
  }, [markShownRead, open, ready, response]);

  // A push notification about an announcement lands on ?bell=open
  useEffect(() => {
    const { pathname, search, hash } = window.location;
    if (!wantsBellOpen(search)) return;
    window.history.replaceState(window.history.state, "", withoutBellParam(pathname, search, hash));
    handleOpenChange(true);
  }, []);

  const count = bellBadgeCount(response);
  const label = t("notifications.label");
  const alerts = response && response.role !== "member" ? response : null;
  const showAlerts = response ? response.role !== "member" : staff;
  const notifications = response?.notifications ?? [];
  const announcements = response?.announcements ?? [];
  const isMarked = (list: readonly string[], id: string, read: boolean) => !read || list.includes(id);

  return (
    <Dialog onOpenChange={handleOpenChange} open={open}>
      <div className="tooltip tooltip-bottom z-10" data-tip={label}>
        <div className="relative">
          <DialogTrigger asChild>
            <Button
              aria-label={count ? `${label} (${count})` : label}
              className="rounded-full hover:bg-slate-200 dark:hover:bg-gray-800"
              size="small"
              variant="ghost"
            >
              <Bell className="h-6 w-6 text-amber-500 dark:text-amber-400" />
            </Button>
          </DialogTrigger>
          {count > 0 ? (
            <span
              aria-hidden
              className="pointer-events-none absolute -end-0.5 -top-0.5 min-w-5 rounded-full bg-red-600 px-1 text-center text-[11px] font-bold leading-5 text-white ring-2 ring-base-100 dark:ring-black"
            >
              {badgeText(count)}
            </span>
          ) : (
            // Nothing unread but new release notes: the small dot members always had
            <ChangelogNotificationBadge
              ariaLabel={t("notifications.release_notes")}
              className="rtl:left-1 rtl:right-auto"
              show={releaseNotesBadge.showBadge}
              size="small"
              variant="primary"
            />
          )}
        </div>
      </div>

      {/* Its height stays clear of the status bar and the home indicator of the store apps (safe area insets) */}
      <DialogContent className="max-h-[calc(100dvh-env(safe-area-inset-top)-env(safe-area-inset-bottom)-2rem)] max-w-md overflow-y-auto overscroll-contain sm:max-h-[80vh]">
        <DialogHeader>
          <DialogTitle>{t("notifications.title")}</DialogTitle>
        </DialogHeader>

        <PushToggle />

        {showAlerts && <AlertsBellSection alerts={alerts} onNavigate={close} seenAt={seenAt} />}

        {notifications.length > 0 && (
          <section aria-labelledby="bell-activity" className="space-y-2">
            <h3 className={SECTION_TITLE} id="bell-activity">
              {t("notifications.section_activity")}
            </h3>
            <ul className="space-y-2">
              {notifications.map((notification) => (
                <NotificationItem
                  key={notification.id}
                  notification={notification}
                  onNavigate={close}
                  unread={isMarked(marked.notificationIds, notification.id, notification.read)}
                />
              ))}
            </ul>
          </section>
        )}

        {announcements.length > 0 && (
          <section aria-labelledby="bell-announcements" className="space-y-2">
            <h3 className={SECTION_TITLE} id="bell-announcements">
              {t("notifications.section_announcements")}
            </h3>
            <ul className="space-y-3">
              {announcements.map((announcement) => (
                <AnnouncementCard
                  announcement={announcement}
                  key={announcement.id}
                  onNavigate={close}
                  unread={isMarked(marked.announcementIds, announcement.id, announcement.read)}
                />
              ))}
            </ul>
          </section>
        )}

        {/* Before the first answer (a push opens the bell at once): loading, or why nothing came, never "nothing new" */}
        {response === null &&
          (failed ? (
            <p className="rounded-xl bg-base-200/60 p-3 text-sm text-base-content/70" role="alert">
              {t("notifications.load_failed")}
            </p>
          ) : (
            <p className="flex items-center gap-2 rounded-xl bg-base-200/60 p-3 text-sm text-base-content/70" role="status">
              <LoaderCircle aria-hidden className="h-4 w-4 flex-none animate-spin" />
              {t("notifications.loading")}
            </p>
          ))}

        {response !== null && !showAlerts && notifications.length === 0 && announcements.length === 0 && (
          <p className="rounded-xl bg-base-200/60 p-3 text-sm text-base-content/70">{t("notifications.empty")}</p>
        )}

        {/* The app's release notes, folded unless new */}
        <section className="border-t border-base-300 pt-3">
          <button
            aria-controls="bell-release-notes"
            aria-expanded={releaseNotesOpen}
            className={cn(SECTION_TITLE, "flex min-h-8 w-full items-center justify-between gap-2 text-start")}
            onClick={() => setReleaseNotesOpen((value) => !value)}
            type="button"
          >
            {t("notifications.release_notes")}
            <ChevronDown aria-hidden className={cn("h-4 w-4 flex-none transition-transform", releaseNotesOpen && "rotate-180")} />
          </button>
          {releaseNotesOpen && (
            <div className="mt-2 space-y-3" id="bell-release-notes">
              {releaseNotes.map((note) => (
                <div className="border-b border-base-300 pb-2 last:border-b-0" key={note.date}>
                  <div className="text-xs text-base-content/60">{formatDate(note.date, locale)}</div>
                  {/* Trusted translation strings with simple markup, as in the release notes dialog */}
                  <div className="mb-1 font-semibold" dangerouslySetInnerHTML={{ __html: t(note.titleKey as keyof typeof t) }} />
                  <div className="text-sm" dangerouslySetInnerHTML={{ __html: t(note.contentKey as keyof typeof t) }} />
                </div>
              ))}
            </div>
          )}
        </section>
      </DialogContent>
    </Dialog>
  );
}
