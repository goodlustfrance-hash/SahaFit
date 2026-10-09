import { describe, expect, it } from "vitest";

import {
  applyTranslations,
  draftFromAnnouncement,
  draftIssues,
  draftMissingTranslations,
  draftToInput,
  emptyDraft,
  hasTranslatedText,
  isBlankDraft,
  isDraftDirty,
  isoToParisWallTime,
  parisWallTimeToIso,
  publishBlockers,
} from "./announcement-draft";

import type { AdminAnnouncement } from "../server/announcements.server";
import type { AnnouncementDraft } from "./announcement-draft";

const saved = (overrides: Partial<AdminAnnouncement> = {}): AdminAnnouncement => ({
  id: "ann-1",
  kind: "event",
  status: "draft",
  content: { fr: { title: "Atelier Pilates", body: "Samedi matin.\nVenez nombreux." }, en: { title: "Pilates workshop", body: "Saturday morning." } },
  linkUrl: "/pilates",
  imageUrl: "https://cdn.example.com/pilates.jpg",
  eventAt: "2026-10-20T16:30:00.000Z",
  eventPlace: "Paris 11e",
  publishedAt: null,
  author: "Saha Admin",
  createdAt: "2026-10-01T08:00:00.000Z",
  updatedAt: "2026-10-02T08:00:00.000Z",
  push: { requestedAt: null, sent: 0, sentAt: null },
  email: { requestedAt: null, sent: 0, failed: 0, sentAt: null },
  ...overrides,
});

const filled = (overrides: Partial<AnnouncementDraft> = {}): AnnouncementDraft => {
  const draft = emptyDraft("news");
  draft.texts.fr = { title: "Nouvelle saison", body: "Les programmes d'automne sont là." };
  return { ...draft, ...overrides };
};

describe("Paris wall time", () => {
  it("reads the field at Paris time, winter and summer alike", () => {
    expect(parisWallTimeToIso("2026-01-15T18:30")).toBe("2026-01-15T17:30:00.000Z");
    expect(parisWallTimeToIso("2026-07-14T21:00")).toBe("2026-07-14T19:00:00.000Z");
    expect(parisWallTimeToIso("2026-07-14T21:00:00")).toBe("2026-07-14T19:00:00.000Z");
  });

  it("stays right on the days the clocks change", () => {
    // Spring: 02:00 jumps to 03:00 (03:30 is summer time)
    expect(parisWallTimeToIso("2026-03-29T03:30")).toBe("2026-03-29T01:30:00.000Z");
    expect(parisWallTimeToIso("2026-03-29T01:30")).toBe("2026-03-29T00:30:00.000Z");
    // Autumn: 03:00 goes back to 02:00; just after, winter time
    expect(parisWallTimeToIso("2026-10-25T04:00")).toBe("2026-10-25T03:00:00.000Z");
    expect(parisWallTimeToIso("2026-10-24T23:00")).toBe("2026-10-24T21:00:00.000Z");
  });

  it("refuses what is not a real date", () => {
    expect(parisWallTimeToIso("2026-02-31T10:00")).toBeNull();
    expect(parisWallTimeToIso("2026-13-01T10:00")).toBeNull();
    expect(parisWallTimeToIso("2026-01-01T24:00")).toBeNull();
    expect(parisWallTimeToIso("demain")).toBeNull();
    expect(parisWallTimeToIso("")).toBeNull();
  });

  it("gives back the field's value from the stored instant", () => {
    expect(isoToParisWallTime("2026-10-20T16:30:00.000Z")).toBe("2026-10-20T18:30");
    expect(isoToParisWallTime("2026-12-31T23:15:00.000Z")).toBe("2027-01-01T00:15");
    expect(isoToParisWallTime(null)).toBe("");
    expect(isoToParisWallTime("not a date")).toBe("");
    for (const wall of ["2026-01-15T18:30", "2026-07-14T00:00", "2026-03-29T03:30", "2026-10-25T04:00"]) {
      expect(isoToParisWallTime(parisWallTimeToIso(wall))).toBe(wall);
    }
  });
});

describe("draft ↔ server", () => {
  it("opens a saved announcement with every language present", () => {
    const draft = draftFromAnnouncement(saved());
    expect(draft.id).toBe("ann-1");
    expect(draft.texts.en).toEqual({ title: "Pilates workshop", body: "Saturday morning." });
    expect(draft.texts.ar).toEqual({ title: "", body: "" });
    expect(draft.eventAt).toBe("2026-10-20T18:30");
    expect(draft.linkUrl).toBe("/pilates");
  });

  it("sends only the languages written, and the event date as an instant", () => {
    const input = draftToInput(draftFromAnnouncement(saved()));
    expect(input).toEqual({
      id: "ann-1",
      kind: "event",
      content: { fr: { title: "Atelier Pilates", body: "Samedi matin.\nVenez nombreux." }, en: { title: "Pilates workshop", body: "Saturday morning." } },
      linkUrl: "/pilates",
      imageUrl: "https://cdn.example.com/pilates.jpg",
      eventAt: "2026-10-20T16:30:00.000Z",
      eventPlace: "Paris 11e",
    });
  });

  it("drops the date and the place when it is no longer an event, and has no id before the first save", () => {
    const input = draftToInput({ ...draftFromAnnouncement(saved()), id: null, kind: "news" });
    expect(input.id).toBeUndefined();
    expect(input.eventAt).toBeNull();
    expect(input.eventPlace).toBeNull();
    expect(draftToInput(filled({ linkUrl: "  ", imageUrl: "" }))).toMatchObject({ linkUrl: null, imageUrl: null });
  });
});

describe("checks of the form", () => {
  it("accepts a complete draft", () => {
    expect(draftIssues(filled())).toEqual([]);
  });

  it("names the field and the language with the server's message", () => {
    const draft = filled({ linkUrl: "http://example.com", imageUrl: "/images/a.png" });
    draft.texts = { ...draft.texts, en: { title: "x".repeat(121), body: "Body" } };
    const issues = draftIssues(draft);
    expect(issues).toContainEqual({ field: "linkUrl", message: "Lien invalide : une page du site (ex. /pilates) ou une adresse https://." });
    expect(issues).toContainEqual({ field: "imageUrl", message: "Image invalide : une adresse https://." });
    expect(issues).toContainEqual({ field: "title", locale: "en", message: "Titre trop long (120 caractères au plus)." });
  });

  it("asks for the French title", () => {
    const issues = draftIssues(emptyDraft());
    expect(issues).toEqual([{ field: "title", locale: "fr", message: "Le titre en français est obligatoire." }]);
  });

  it("refuses an event date that is not a real one", () => {
    expect(draftIssues(filled({ kind: "event", eventAt: "2026-02-30T10:00" }))).toContainEqual({
      field: "eventAt",
      message: "Date de l'événement invalide.",
    });
    // Not an event: the field is not sent, so it does not count
    expect(draftIssues(filled({ kind: "news", eventAt: "2026-02-30T10:00" }))).toEqual([]);
  });

  it("lists what still stops the publication", () => {
    expect(publishBlockers(filled())).toEqual([]);
    expect(publishBlockers(filled({ kind: "event" }))).toEqual([
      "Un événement demande une date et une heure.",
      "Un événement demande un lieu ou un lien.",
    ]);
    expect(publishBlockers(filled({ kind: "event", eventAt: "2026-11-02T19:00", linkUrl: "https://meet.example.com/x" }))).toEqual([]);
    const noBody = filled();
    noBody.texts = { ...noBody.texts, fr: { title: "Titre", body: " " } };
    expect(publishBlockers(noBody)).toEqual(["Le texte en français est vide."]);
    expect(publishBlockers(filled({ imageUrl: "ftp://x" }))).toEqual(["Image invalide : une adresse https://."]);
  });
});

describe("changes and translations", () => {
  it("does not count the spaces the server cleans as a change", () => {
    const base = draftFromAnnouncement(saved());
    const spaced = { ...base, texts: { ...base.texts, fr: { title: "  Atelier   Pilates ", body: "Samedi matin.\r\nVenez nombreux.  " } } };
    expect(isDraftDirty(spaced, base)).toBe(false);
    expect(isDraftDirty({ ...base, eventPlace: "Lyon" }, base)).toBe(true);
    expect(isDraftDirty({ ...base, texts: { ...base.texts, ru: { title: "Пилатес", body: "" } } }, base)).toBe(true);
  });

  it("counts anything typed in a new form, nothing in a blank one", () => {
    expect(isBlankDraft(emptyDraft())).toBe(true);
    expect(isDraftDirty(emptyDraft(), null)).toBe(false);
    expect(isDraftDirty(filled(), null)).toBe(true);
    expect(isDraftDirty({ ...emptyDraft(), imageUrl: "https://x" }, null)).toBe(true);
  });

  it("fills the languages the AI gave and keeps the others", () => {
    const draft = filled();
    draft.texts = { ...draft.texts, ru: { title: "Мой перевод", body: "Текст" } };
    const result = applyTranslations(draft, {
      en: { title: "New season", body: "Autumn programs are here." },
      es: { title: "", body: "" },
    });
    expect(result.filled).toEqual(["en"]);
    expect(result.missing).toEqual(["es", "pt", "ru", "zh-CN", "ar"]);
    expect(result.draft.texts.en).toEqual({ title: "New season", body: "Autumn programs are here." });
    expect(result.draft.texts.ru).toEqual({ title: "Мой перевод", body: "Текст" });
    expect(result.draft.texts.fr).toEqual(draft.texts.fr);
    expect(hasTranslatedText(result.draft)).toBe(true);
    expect(hasTranslatedText(filled())).toBe(false);
  });

  it("lists the languages still without a title and a text", () => {
    const draft = filled();
    draft.texts = { ...draft.texts, en: { title: "Title", body: "Body" }, es: { title: "Solo título", body: "  " } };
    expect(draftMissingTranslations(draft)).toEqual(["es", "pt", "ru", "zh-CN", "ar"]);
  });
});
