"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";

import { continueAnnouncementDeliveryAction } from "../model/announcement-admin.action";
import { AnnouncementList } from "./announcement-list";
import { AnnouncementEditor, NoticeBox } from "./announcement-editor";
import { deliveryOutcome, followDelivery, newerAnnouncement, plural, sortAnnouncementsForAdmin } from "./admin-announcement-view";

import type { DeliveryProgress } from "../server/deliver-announcement.server";
import type { AdminAnnouncement } from "../server/announcements.server";
import type { AnnouncementAudience } from "../actions/announcement-audience.server";
import type { Notice } from "./admin-announcement-view";

interface AdminAnnouncementsProps {
  announcements: AdminAnnouncement[];
  audience: AnnouncementAudience;
  /** Where the unfinished sendings stand, read by the page */
  progress: Record<string, DeliveryProgress>;
}

/** "form": the result of the form's buttons, shown under them; "page": the others, above the list */
type PlacedNotice = Notice & { place: "form" | "page" };

/** A failed call of the sending, with the server's French message */
class DeliveryCallError extends Error {}

/**
 * Admin → Annonces: the list, the form of the one being written, and the follow-up of the sendings (a sending runs in
 * calls of about 40 s: the page keeps calling while there is something left).
 */
export function AdminAnnouncements({ announcements, audience, progress: pageProgress }: AdminAnnouncementsProps) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  // key: a new form for each opening (a new announcement keeps its form when its first save gives it an id)
  const [open, setOpen] = useState<{ key: number; id: string | null } | null>(null);
  // Copies returned by the actions, newer than the page's until it is refreshed
  const [latest, setLatest] = useState<Record<string, AdminAnnouncement>>({});
  const [deleted, setDeleted] = useState<Set<string>>(() => new Set());
  const [liveProgress, setLiveProgress] = useState<Record<string, DeliveryProgress>>({});
  const [running, setRunning] = useState<string | null>(null);
  const [notice, setNotice] = useState<PlacedNotice | null>(null);
  const runningRef = useRef<string | null>(null);
  const dirtyRef = useRef(false);
  const mountedRef = useRef(true);
  const editorRef = useRef<HTMLDivElement>(null);
  const pageNoticeRef = useRef<HTMLDivElement>(null);
  const openKey = useRef(0);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const refresh = () => startTransition(() => router.refresh());

  const items = useMemo(() => {
    const byId = new Map(announcements.map((announcement) => [announcement.id, announcement]));
    for (const [id, copy] of Object.entries(latest)) byId.set(id, newerAnnouncement(byId.get(id), copy)!);
    return sortAnnouncementsForAdmin([...byId.values()].filter((announcement) => !deleted.has(announcement.id)));
  }, [announcements, latest, deleted]);
  const progress = useMemo(() => ({ ...pageProgress, ...liveProgress }), [pageProgress, liveProgress]);
  const current = open?.id ? (items.find((announcement) => announcement.id === open.id) ?? null) : null;

  useEffect(() => {
    if (notice?.place === "page") pageNoticeRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [notice]);

  // Buttons are not disabled while an action runs (the focused one would lose the keyboard focus): a second click is
  // ignored here instead
  const run = async (key: string, place: PlacedNotice["place"], task: () => Promise<Notice | void>) => {
    if (runningRef.current) return;
    runningRef.current = key;
    setRunning(key);
    setNotice(null);
    try {
      const result = await task();
      if (result && mountedRef.current) setNotice({ ...result, place });
    } catch (error) {
      const text =
        error instanceof DeliveryCallError ? error.message : "L'action n'a pas abouti. Recharge la page pour voir où elle en est.";
      if (mountedRef.current) setNotice({ tone: "error", text, place });
      refresh();
    }
    runningRef.current = null;
    if (mountedRef.current) setRunning(null);
  };

  const keep = (announcement: AdminAnnouncement) => setLatest((copies) => ({ ...copies, [announcement.id]: announcement }));
  const keepProgress = (next: DeliveryProgress) => setLiveProgress((all) => ({ ...all, [next.id]: next }));

  /**
   * Calls the sending again and again until it is done or stops, then says how it went. `first` is what the publication
   * returned; without it ("Reprendre l'envoi") the first call starts it.
   */
  const follow = async (id: string, first?: DeliveryProgress | null, justPublished = false): Promise<Notice> => {
    const step = async () => {
      const result = await continueAnnouncementDeliveryAction({ id });
      if (!result?.data) throw new DeliveryCallError(result?.serverError ?? "L'envoi n'a pas pu continuer. Réessaie avec « Reprendre l'envoi ».");
      return result.data.progress;
    };
    const start = first === undefined ? await step() : first;
    if (start) keepProgress(start);
    refresh();
    const last = await followDelivery({
      first: start,
      next: step,
      onProgress: (next) => {
        keepProgress(next);
        refresh();
      },
      cancelled: () => !mountedRef.current,
    });
    refresh();
    return deliveryOutcome(last, { justPublished });
  };

  const openEditor = (id: string | null) => {
    if (open && open.id === id && id !== null) return;
    if (dirtyRef.current && !window.confirm("Abandonner les modifications non enregistrées ?")) return;
    dirtyRef.current = false;
    openKey.current += 1;
    setOpen({ key: openKey.current, id });
    setNotice(null);
    // The form opens above the list: brought into view on a phone
    requestAnimationFrame(() => editorRef.current?.scrollIntoView({ block: "start", behavior: "smooth" }));
  };

  const closeEditor = () => {
    if (dirtyRef.current && !window.confirm("Abandonner les modifications non enregistrées ?")) return;
    dirtyRef.current = false;
    setOpen(null);
    setNotice(null);
  };

  return (
    <div className="space-y-5">
      {/* Always present, so that screen readers announce each new message */}
      <p aria-live="polite" className="sr-only">
        {notice?.text ?? ""}
      </p>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-base-content/70">
          {plural(audience.members, "compte")} · {plural(audience.emailMembers, "abonné")} aux e-mails ·{" "}
          {plural(audience.pushMembers, "membre")} avec les notifications
        </p>
        <button className="btn btn-primary btn-sm" disabled={running !== null} onClick={() => openEditor(null)} type="button">
          <Plus aria-hidden className="h-4 w-4" />
          Nouvelle annonce
        </button>
      </div>

      {notice?.place === "page" && (
        <div ref={pageNoticeRef}>
          <NoticeBox notice={notice} />
        </div>
      )}

      {open && (
        <div className="scroll-mt-4" ref={editorRef}>
          <AnnouncementEditor
            announcement={current}
            audience={audience}
            key={open.key}
            notice={notice?.place === "form" ? notice : null}
            onClose={closeEditor}
            onDeleted={(id) => {
              setDeleted((ids) => new Set(ids).add(id));
              dirtyRef.current = false;
              setOpen(null);
              refresh();
            }}
            onDirtyChange={(dirty) => {
              dirtyRef.current = dirty;
            }}
            onNotice={(next) => setNotice({ ...next, place: "form" })}
            onPublished={(announcement, first, wasPublished) => {
              keep(announcement);
              return follow(announcement.id, first, !wasPublished);
            }}
            onResume={() => (current ? follow(current.id) : Promise.resolve(deliveryOutcome(null)))}
            onSaved={(announcement) => {
              keep(announcement);
              setOpen((state) => (state ? { ...state, id: announcement.id } : state));
              refresh();
            }}
            progress={current ? (progress[current.id] ?? null) : null}
            run={(key, task) => run(key, "form", task)}
            running={running}
          />
        </div>
      )}

      <AnnouncementList
        items={items}
        onOpen={(id) => openEditor(id)}
        onResume={(id) => void run(`resume-${id}`, "page", () => follow(id))}
        openId={open?.id ?? null}
        progress={progress}
        running={running}
      />
    </div>
  );
}
