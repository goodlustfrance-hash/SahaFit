import { describe, expect, it, vi } from "vitest";

import {
  canResumeDelivery,
  channelStates,
  deliveryOutcome,
  emailAudienceText,
  emailConfigWarning,
  emailSummary,
  followDelivery,
  formatParisDateTime,
  hasUnfinishedDelivery,
  newerAnnouncement,
  plural,
  publishConfirmationLines,
  pushAudienceText,
  pushConfigWarning,
  pushSummary,
  shouldContinueDelivery,
  sortAnnouncementsForAdmin,
} from "./admin-announcement-view";

import type { DeliveryProgress } from "../server/deliver-announcement.server";
import type { AdminAnnouncement } from "../server/announcements.server";
import type { AnnouncementAudience } from "../actions/announcement-audience.server";

const announcement = (overrides: Partial<AdminAnnouncement> = {}): AdminAnnouncement => ({
  id: "ann-1",
  kind: "feature",
  status: "published",
  content: { fr: { title: "Le Pilates arrive", body: "Texte" } },
  linkUrl: null,
  imageUrl: null,
  eventAt: null,
  eventPlace: null,
  publishedAt: "2026-10-09T08:00:00.000Z",
  author: null,
  createdAt: "2026-10-08T08:00:00.000Z",
  updatedAt: "2026-10-09T08:00:00.000Z",
  push: { requestedAt: null, sent: 0, sentAt: null },
  email: { requestedAt: null, sent: 0, failed: 0, sentAt: null },
  ...overrides,
});

const progress = (overrides: Partial<DeliveryProgress> = {}): DeliveryProgress => ({
  id: "ann-1",
  status: "published",
  push: { requested: true, done: false, sent: 0 },
  email: { requested: true, done: false, sent: 0, failed: 0, blocked: null },
  done: false,
  ...overrides,
});

const audience: AnnouncementAudience = {
  members: 1250,
  pushMembers: 310,
  pushDevices: { web: 200, app: 150 },
  emailMembers: 42,
  emailUnverified: 3,
  configured: { webPush: true, appPush: true, email: true },
};

describe("plural", () => {
  it("keeps the singular for 0 and 1, as French does", () => {
    expect(plural(0, "membre")).toBe("0 membre");
    expect(plural(1, "membre")).toBe("1 membre");
    expect(plural(2, "membre")).toBe("2 membres");
    expect(plural(2, "membre inscrit", "membres inscrits")).toBe("2 membres inscrits");
    expect(plural(1250, "compte")).toMatch(/^1\s250 comptes$/u);
  });
});

describe("list order", () => {
  it("puts drafts first, then published, then unpublished, the latest first in each", () => {
    const list = [
      announcement({ id: "old-pub", publishedAt: "2026-09-01T08:00:00.000Z" }),
      announcement({ id: "gone", status: "unpublished", updatedAt: "2026-10-09T09:00:00.000Z" }),
      announcement({ id: "draft-old", status: "draft", publishedAt: null, updatedAt: "2026-10-01T08:00:00.000Z" }),
      announcement({ id: "new-pub", publishedAt: "2026-10-05T08:00:00.000Z" }),
      announcement({ id: "draft-new", status: "draft", publishedAt: null, updatedAt: "2026-10-07T08:00:00.000Z" }),
    ];
    expect(sortAnnouncementsForAdmin(list).map((item) => item.id)).toEqual(["draft-new", "draft-old", "new-pub", "old-pub", "gone"]);
  });

  it("keeps the most recent copy of an announcement", () => {
    const older = announcement({ updatedAt: "2026-10-09T08:00:00.000Z" });
    const newer = announcement({ updatedAt: "2026-10-09T08:05:00.000Z", status: "unpublished" });
    expect(newerAnnouncement(older, newer)).toBe(newer);
    expect(newerAnnouncement(newer, older)).toBe(newer);
    expect(newerAnnouncement(undefined, older)).toBe(older);
    expect(newerAnnouncement(older, null)).toBe(older);
  });
});

describe("sendings", () => {
  it("says nothing was asked", () => {
    const states = channelStates(announcement());
    expect(states).toEqual({ push: { state: "off" }, email: { state: "off" } });
    expect(pushSummary(states.push)).toBe("Pas de notification");
    expect(emailSummary(states.email)).toBe("Pas d'e-mail");
    expect(hasUnfinishedDelivery(announcement())).toBe(false);
    expect(canResumeDelivery(announcement())).toBe(false);
  });

  it("shows a finished sending with its time and counts", () => {
    const done = announcement({
      push: { requestedAt: "2026-10-09T08:00:00.000Z", sent: 340, sentAt: "2026-10-09T08:01:00.000Z" },
      email: { requestedAt: "2026-10-09T08:00:00.000Z", sent: 40, failed: 2, sentAt: "2026-10-09T08:03:00.000Z" },
    });
    const states = channelStates(done);
    expect(states.push).toEqual({ state: "sent", sent: 340, failed: 0, at: "2026-10-09T08:01:00.000Z" });
    expect(pushSummary(states.push)).toBe(`Notification envoyée le ${formatParisDateTime("2026-10-09T08:01:00.000Z")} : 340 appareils atteints`);
    expect(emailSummary(states.email)).toBe(`E-mail envoyé le ${formatParisDateTime("2026-10-09T08:03:00.000Z")} : 40 envoyés, 2 en échec`);
    expect(hasUnfinishedDelivery(done)).toBe(false);
    expect(canResumeDelivery(done)).toBe(false);
  });

  it("takes the higher counts of a live progress, and its blocked e-mail", () => {
    const running = announcement({
      push: { requestedAt: "2026-10-09T08:00:00.000Z", sent: 100, sentAt: null },
      email: { requestedAt: "2026-10-09T08:00:00.000Z", sent: 0, failed: 0, sentAt: null },
    });
    const live = progress({
      push: { requested: true, done: true, sent: 250 },
      email: { requested: true, done: false, sent: 0, failed: 0, blocked: "smtp_not_configured" },
    });
    const states = channelStates(running, live);
    expect(states.push).toEqual({ state: "sent", sent: 250, failed: 0, at: null });
    expect(pushSummary(states.push)).toBe("Notification envoyée : 250 appareils atteints");
    expect(states.email).toEqual({ state: "blocked", reason: "smtp_not_configured", sent: 0, failed: 0 });
    expect(emailSummary(states.email)).toBe("E-mail en attente : aucun serveur d'e-mail n'est configuré (SMTP)");
    expect(hasUnfinishedDelivery(running)).toBe(true);
    expect(canResumeDelivery(running, live)).toBe(true);
    // The progress of another announcement is ignored
    expect(channelStates(running, { ...live, id: "other" }).push.state).toBe("sending");
  });

  it("pauses a sending of an unpublished announcement, and offers no resume then", () => {
    const paused = announcement({
      status: "unpublished",
      push: { requestedAt: "2026-10-09T08:00:00.000Z", sent: 1, sentAt: null },
      email: { requestedAt: "2026-10-09T08:00:00.000Z", sent: 3, failed: 1, sentAt: null },
    });
    const states = channelStates(paused);
    expect(pushSummary(states.push)).toBe("Notification en pause (annonce retirée) : 1 appareil atteint");
    expect(emailSummary(states.email)).toBe("E-mail en pause (annonce retirée) : 3 envoyés, 1 en échec");
    expect(canResumeDelivery(paused)).toBe(false);
  });

  it("explains an e-mail server that does not answer", () => {
    const states = channelStates(
      announcement({ email: { requestedAt: "2026-10-09T08:00:00.000Z", sent: 20, failed: 0, sentAt: null } }),
      progress({ push: { requested: false, done: true, sent: 0 }, email: { requested: true, done: false, sent: 20, failed: 0, blocked: "smtp_failing" } }),
    );
    expect(emailSummary(states.email)).toBe("E-mail en pause : le serveur d'e-mail ne répond pas (20 envoyés)");
  });
});

describe("following a sending", () => {
  it("goes on while something is left, then stops when it is done", async () => {
    const steps = [
      progress({
        push: { requested: true, done: true, sent: 300 },
        email: { requested: true, done: false, sent: 20, failed: 0, blocked: null },
      }),
      progress({
        push: { requested: true, done: true, sent: 300 },
        email: { requested: true, done: true, sent: 41, failed: 1, blocked: null },
        done: true,
      }),
    ];
    const next = vi.fn(async () => steps.shift() ?? null);
    const seen: DeliveryProgress[] = [];
    const last = await followDelivery({ first: progress(), next, onProgress: (item) => seen.push(item) });
    expect(next).toHaveBeenCalledTimes(2);
    expect(seen).toHaveLength(2);
    expect(last?.done).toBe(true);
    expect(deliveryOutcome(last, { justPublished: true })).toEqual({
      tone: "ok",
      text: "Annonce publiée. Envoi terminé (notification : 300 appareils atteints ; e-mail : 41 envoyés, 1 en échec).",
    });
  });

  it("does not call again when the first answer is done, blocked or unpublished", async () => {
    const next = vi.fn(async () => progress());
    for (const first of [
      progress({ done: true }),
      progress({ email: { requested: true, done: false, sent: 0, failed: 0, blocked: "smtp_failing" } }),
      progress({ status: "unpublished" }),
      null,
    ]) {
      await followDelivery({ first, next, onProgress: () => undefined });
    }
    expect(next).not.toHaveBeenCalled();
    expect(shouldContinueDelivery(progress())).toBe(true);
  });

  it("stops when nothing moves, after the last round, or when the page goes away", async () => {
    const stuck = vi.fn(async () => progress());
    await followDelivery({ first: progress(), next: stuck, onProgress: () => undefined, maxStalls: 3 });
    expect(stuck).toHaveBeenCalledTimes(3);

    let sent = 0;
    const moving = vi.fn(async () => progress({ push: { requested: true, done: false, sent: (sent += 10) } }));
    const last = await followDelivery({ first: progress(), next: moving, onProgress: () => undefined, maxRounds: 5 });
    expect(moving).toHaveBeenCalledTimes(5);
    expect(deliveryOutcome(last)).toEqual({ tone: "error", text: "L'envoi n'est pas terminé. Clique sur « Reprendre l'envoi » pour continuer." });

    let calls = 0;
    const cancelled = vi.fn(async () => progress({ push: { requested: true, done: false, sent: ++calls } }));
    await followDelivery({ first: progress(), next: cancelled, onProgress: () => undefined, cancelled: () => calls >= 2 });
    expect(cancelled).toHaveBeenCalledTimes(2);
  });

  it("gives up on an announcement that is gone", async () => {
    expect(await followDelivery({ first: progress(), next: async () => null, onProgress: () => undefined })).toBeNull();
    expect(deliveryOutcome(null).tone).toBe("error");
  });

  it("says why a sending waits", () => {
    expect(deliveryOutcome(progress({ email: { requested: true, done: false, sent: 0, failed: 0, blocked: "smtp_not_configured" } }), { justPublished: true }).text).toMatch(
      /^Annonce publiée\. L'e-mail attend : aucun serveur d'e-mail/,
    );
    expect(deliveryOutcome(progress({ email: { requested: true, done: false, sent: 0, failed: 0, blocked: "smtp_failing" } })).text).toMatch(
      /^Le serveur d'e-mail ne répond pas/,
    );
    expect(deliveryOutcome(progress({ status: "unpublished" })).text).toMatch(/^Envoi en pause/);
    expect(
      deliveryOutcome(
        progress({
          push: { requested: false, done: true, sent: 0 },
          email: { requested: false, done: true, sent: 0, failed: 0, blocked: null },
          done: true,
        }),
        { justPublished: true },
      ),
    ).toEqual({ tone: "ok", text: "Annonce publiée, sans notification ni e-mail." });
  });
});

describe("before publishing", () => {
  it("counts who the push and the e-mail reach", () => {
    expect(pushAudienceText(audience)).toBe(
      "310 membres avec un appareil qui accepte les notifications (200 navigateurs, 150 téléphones Android). Rien dans l'app iPhone de l'App Store pour l'instant (un iPhone qui a mis SahaFit sur l'écran d'accueil compte parmi les navigateurs).",
    );
    expect(pushAudienceText({ ...audience, pushMembers: 0, pushDevices: { web: 0, app: 0 } })).toBe(
      "0 membre avec un appareil qui accepte les notifications. Rien dans l'app iPhone de l'App Store pour l'instant (un iPhone qui a mis SahaFit sur l'écran d'accueil compte parmi les navigateurs).",
    );
    expect(emailAudienceText(audience)).toBe(
      "42 membres abonnés aux nouveautés par e-mail (adresse confirmée). 3 autres, sans adresse confirmée, ne le recevront pas.",
    );
    expect(emailAudienceText({ ...audience, emailMembers: 1, emailUnverified: 0 })).toBe("1 membre abonné aux nouveautés par e-mail (adresse confirmée).");
  });

  it("warns when the keys or the e-mail server are missing", () => {
    expect(pushConfigWarning(audience)).toBeNull();
    expect(pushConfigWarning({ ...audience, configured: { webPush: false, appPush: false, email: true } })).toMatch(/rien ne partira/);
    const onlyApp = { ...audience, configured: { webPush: false, appPush: true, email: true } };
    expect(pushConfigWarning(onlyApp)).toMatch(/seuls les téléphones Android/);
    expect(pushConfigWarning({ ...audience, configured: { webPush: true, appPush: false, email: true } })).toMatch(/seuls les navigateurs/);
    expect(emailConfigWarning(audience)).toBeNull();
    expect(emailConfigWarning({ ...audience, configured: { webPush: true, appPush: true, email: false } })).toMatch(/SMTP/);
  });

  it("sums up the publication before it happens", () => {
    expect(publishConfirmationLines({ status: "draft", audience, push: true, email: true, missingLocales: ["ru", "ar"] })).toEqual([
      expect.stringMatching(/^Elle apparaît tout de suite dans la cloche de tous les membres \(1\s250 comptes\)\.$/u),
      "Notification sur le téléphone : 310 membres (350 appareils).",
      "E-mail : 42 membres abonnés aux nouveautés (adresse confirmée).",
      "Pas de traduction en russe, arabe : ces membres verront le texte en français.",
      "Un envoi part une seule fois : il ne peut être ni annulé ni refait.",
    ]);
    // What cannot leave is said again right where the admin confirms
    const unconfigured = { ...audience, configured: { webPush: false, appPush: false, email: false } };
    expect(publishConfirmationLines({ status: "draft", audience: unconfigured, push: true, email: true, missingLocales: [] })).toEqual([
      expect.stringMatching(/^Elle apparaît tout de suite/),
      "Notification sur le téléphone : 310 membres (350 appareils).",
      "Les notifications ne sont pas configurées (clés VAPID et Firebase) : rien ne partira.",
      "E-mail : 42 membres abonnés aux nouveautés (adresse confirmée).",
      "Aucun serveur d'e-mail n'est configuré (SMTP) : l'e-mail attendra qu'il le soit.",
      "Un envoi part une seule fois : il ne peut être ni annulé ni refait.",
    ]);
    // Published already: only what is sent now
    expect(publishConfirmationLines({ status: "published", audience, push: false, email: true, missingLocales: [] })).toEqual([
      "Pas de notification.",
      "E-mail : 42 membres abonnés aux nouveautés (adresse confirmée).",
      "Un envoi part une seule fois : il ne peut être ni annulé ni refait.",
    ]);
  });
});
