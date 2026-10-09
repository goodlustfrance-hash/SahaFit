import { describe, expect, it } from "vitest";
import { locales } from "locales/types";

import {
  ANNOUNCEMENT_KIND_LABELS,
  ANNOUNCEMENT_LOCALES,
  announcementContentSchema,
  announcementInputSchema,
  announcementPushUrl,
  localizeAnnouncement,
  missingTranslations,
  parseAnnouncementContent,
  publishProblems,
  safeImageUrl,
  safeLinkUrl,
} from "./announcement";

const FR = { title: "Le Chef IA arrive", body: "Prends ton frigo en photo.\n\nIl te propose des recettes." };

describe("announcement content", () => {
  it("covers the 7 languages of the site, French first", () => {
    expect([...ANNOUNCEMENT_LOCALES].sort()).toEqual([...locales].sort());
    expect(ANNOUNCEMENT_LOCALES[0]).toBe("fr");
    expect(Object.keys(ANNOUNCEMENT_KIND_LABELS).sort()).toEqual([...locales].sort());
    expect(ANNOUNCEMENT_KIND_LABELS.fr).toEqual({ feature: "Nouveauté", news: "News", event: "Événement" });
  });

  it("needs the French title, cleans the texts and drops the empty languages", () => {
    const parsed = announcementContentSchema.parse({
      fr: { title: "  Le   Chef IA  ", body: "Ligne 1\r\nLigne 2\n\n\n\nFin " },
      en: { title: "", body: "" },
      es: { title: "Llega el Chef IA", body: "Texto" },
    });
    expect(parsed).toEqual({
      fr: { title: "Le Chef IA", body: "Ligne 1\nLigne 2\n\nFin" },
      es: { title: "Llega el Chef IA", body: "Texto" },
    });
    expect(announcementContentSchema.safeParse({ fr: { title: " ", body: "Texte" } }).success).toBe(false);
    expect(announcementContentSchema.safeParse({ fr: { title: "x".repeat(121), body: "" } }).success).toBe(false);
  });

  it("reads a stored content language by language, dropping a damaged one", () => {
    expect(parseAnnouncementContent({ fr: FR, ru: { title: 3 }, ar: { title: "عنوان", body: "نص" } })).toEqual({
      fr: FR,
      ar: { title: "عنوان", body: "نص" },
    });
    expect(parseAnnouncementContent(null)).toEqual({ fr: { title: "", body: "" } });
  });

  it("shows the reader's language when it is complete, else French", () => {
    const content = { fr: FR, en: { title: "Chef AI is here", body: "Take a photo." }, es: { title: "Solo el título", body: "" } };
    expect(localizeAnnouncement(content, "en")).toEqual({ title: "Chef AI is here", body: "Take a photo.", lang: "en" });
    expect(localizeAnnouncement(content, "es")).toEqual({ ...FR, lang: "fr" });
    expect(localizeAnnouncement(content, "ar")).toEqual({ ...FR, lang: "fr" });
    expect(localizeAnnouncement(content, "xx")).toEqual({ ...FR, lang: "fr" });
    expect(missingTranslations(content)).toEqual(["es", "pt", "ru", "zh-CN", "ar"]);
  });
});

describe("announcement links", () => {
  it("takes a page of the site or an https address", () => {
    expect(safeLinkUrl("/fr/pilates")).toBe("/fr/pilates");
    expect(safeLinkUrl(" https://saha-fit.com/fr/hiit ")).toBe("https://saha-fit.com/fr/hiit");
    expect(safeImageUrl("https://cdn.example.com/a.png")).toBe("https://cdn.example.com/a.png");
  });

  it("refuses what could run code or leave the site unsafely", () => {
    for (const url of ["javascript:alert(1)", "http://example.com", "//evil.example", "/\\evil.example", "data:text/html,x", "", null]) {
      expect(safeLinkUrl(url)).toBeNull();
    }
    expect(safeImageUrl("/images/a.png")).toBeNull();
    expect(safeImageUrl("http://cdn.example.com/a.png")).toBeNull();
  });

  it("refuses a site path that a browser would read as another site", () => {
    // Browsers drop tabs and line breaks: "/\t/evil.example" opens https://evil.example/
    for (const url of ["/\t/evil.example", "/\n/evil.example", "/\r/evil.example", "/fr/a b", "/\u0000x"]) {
      expect(safeLinkUrl(url)).toBeNull();
    }
    expect(safeLinkUrl("/pilates?from=news#top")).toBe("/pilates?from=news#top");
  });

  it("opens the bell in the member's language from a push", () => {
    expect(announcementPushUrl("ar")).toBe("/ar?bell=open");
    expect(announcementPushUrl(null)).toBe("/fr?bell=open");
  });
});

describe("announcement form", () => {
  const base = { kind: "news" as const, content: { fr: FR } };

  it("turns empty fields into null and the event date into a Date", () => {
    expect(announcementInputSchema.parse({ ...base, linkUrl: "", imageUrl: "  ", eventAt: null, eventPlace: "" })).toMatchObject({
      linkUrl: null,
      imageUrl: null,
      eventAt: null,
      eventPlace: null,
    });
    const event = announcementInputSchema.parse({
      ...base,
      kind: "event",
      eventAt: "2026-11-02T18:30:00.000Z",
      eventPlace: " Salle  Atlas ",
    });
    expect(event.eventAt?.toISOString()).toBe("2026-11-02T18:30:00.000Z");
    expect(event.eventPlace).toBe("Salle Atlas");
  });

  it("refuses an unsafe link, an image that is not https and a wrong date, with French messages", () => {
    const result = announcementInputSchema.safeParse({
      ...base,
      linkUrl: "javascript:x",
      imageUrl: "http://x.test/a.png",
      eventAt: "demain",
    });
    expect(result.success).toBe(false);
    const messages = result.success ? [] : result.error.issues.map((issue) => issue.message);
    expect(messages).toEqual(
      expect.arrayContaining([
        expect.stringContaining("Lien invalide"),
        expect.stringContaining("Image invalide"),
        "Date de l'événement invalide.",
      ]),
    );
  });
});

describe("publishProblems", () => {
  it("needs the French title and text", () => {
    expect(publishProblems({ kind: "feature", content: { fr: FR }, eventAt: null, eventPlace: null, linkUrl: null })).toEqual([]);
    expect(
      publishProblems({ kind: "feature", content: { fr: { title: "T", body: "" } }, eventAt: null, eventPlace: null, linkUrl: null }),
    ).toEqual(["Le texte en français est vide."]);
  });

  it("needs a date and a place or a link for an event", () => {
    const event = { kind: "event" as const, content: { fr: FR } };
    expect(publishProblems({ ...event, eventAt: null, eventPlace: null, linkUrl: null })).toEqual([
      "Un événement demande une date et une heure.",
      "Un événement demande un lieu ou un lien.",
    ]);
    expect(publishProblems({ ...event, eventAt: new Date(), eventPlace: null, linkUrl: "https://meet.example/x" })).toEqual([]);
    expect(publishProblems({ ...event, eventAt: new Date(), eventPlace: "Salle Atlas", linkUrl: null })).toEqual([]);
  });
});
